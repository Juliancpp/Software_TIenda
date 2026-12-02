from datetime import date, datetime, time, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from zoneinfo import ZoneInfo

import openpyxl
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from audit.models import log_audit
from inventory.models import InventoryMovement, StockoutRecord, StoreStock
from products.models import Category, Product
from sales.models import Sale, SaleItem
from stores.models import Store
from suppliers.models import Supplier

TZ = ZoneInfo("America/Guayaquil")


def norm_str(val) -> str:
    if val is None:
        return ""
    return " ".join(str(val).strip().split())


def norm_code(val) -> str:
    return norm_str(val).upper()


def to_decimal(val, default: Decimal | None = None) -> Decimal | None:
    if val is None or str(val).strip() == "":
        return default
    try:
        return Decimal(str(val).strip())
    except (InvalidOperation, ValueError):
        return default


def to_date(val) -> date | None:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    if isinstance(val, (int, float)):
        return (datetime(1899, 12, 30) + timedelta(days=float(val))).date()
    s = norm_str(val)
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return None


class Command(BaseCommand):
    help = "Importa de forma idempotente el archivo Excel piloto de inventario y movimientos."

    def add_arguments(self, parser):
        parser.add_argument("excel_path", type=str, help="Ruta al archivo .xlsx")
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Simula la importación sin guardar cambios en la base de datos.",
        )

    def handle(self, *args, **options):
        path = Path(options["excel_path"])
        dry_run = options["dry_run"]

        if not path.exists():
            raise CommandError(f"No se encontró el archivo: {path}")

        wb = openpyxl.load_workbook(path, data_only=True)
        required_sheets = ["Tiendas", "Proveedores", "Productos", "Stock", "Movimientos", "Agotados"]
        for sheet in required_sheets:
            if sheet not in wb.sheetnames:
                raise CommandError(f"Falta la hoja requerida '{sheet}' en el archivo Excel.")

        stats = {
            "stores": {"imported": 0, "skipped": 0, "rejected": 0},
            "suppliers": {"imported": 0, "skipped": 0, "rejected": 0},
            "products": {"imported": 0, "skipped": 0, "rejected": 0},
            "stock": {"imported": 0, "skipped": 0, "rejected": 0},
            "movements": {"imported": 0, "skipped": 0, "rejected": 0},
            "stockouts": {"imported": 0, "skipped": 0, "rejected": 0},
        }
        inconsistencies: list[str] = []

        with transaction.atomic():
            stores_map = self._import_stores(wb["Tiendas"], stats, inconsistencies)
            suppliers_map = self._import_suppliers(wb["Proveedores"], stats, inconsistencies)
            products_map = self._import_products(
                wb["Productos"], suppliers_map, stats, inconsistencies
            )
            self._import_stock(
                wb["Stock"], stores_map, products_map, stats, inconsistencies
            )
            self._import_movements(
                wb["Movimientos"], stores_map, products_map, stats, inconsistencies
            )
            self._import_stockouts(
                wb["Agotados"], stores_map, products_map, stats, inconsistencies
            )

            if not dry_run:
                log_audit(
                    action="excel_import",
                    entity_type="ExcelPilot",
                    entity_id=path.name,
                    description=f"Importación ejecutada desde {path.name}",
                    new_data={"stats": stats, "inconsistencies_count": len(inconsistencies)},
                )
            else:
                transaction.set_rollback(True)

        mode = "SIMULACIÓN (--dry-run)" if dry_run else "IMPORTACIÓN REAL"
        self.stdout.write(self.style.SUCCESS(f"\n=== RESUMEN DE {mode} ==="))
        for entity, s in stats.items():
            self.stdout.write(
                f"  {entity:12s}: importados={s['imported']}, omitidos={s['skipped']}, rechazados={s['rejected']}"
            )
        self.stdout.write(f"\nInconsistencias detectadas: {len(inconsistencies)}")
        for msg in inconsistencies[:30]:
            self.stdout.write(self.style.WARNING(f"  - {msg}"))
        if len(inconsistencies) > 30:
            self.stdout.write(
                self.style.WARNING(f"  ... y {len(inconsistencies) - 30} más.")
            )

    def _import_stores(self, ws, stats, inconsistencies) -> dict[str, Store]:
        stores_map: dict[str, Store] = {}
        for row_idx, row in enumerate(ws.iter_rows(min_row=5, values_only=True), start=5):
            raw_code = row[0] if len(row) > 0 else None
            if raw_code is None and (len(row) < 2 or row[1] is None):
                continue
            code = norm_code(raw_code)
            name = norm_str(row[1] if len(row) > 1 else "")
            if not code or not name:
                stats["stores"]["rejected"] += 1
                inconsistencies.append(f"Tiendas fila {row_idx}: código o nombre vacío.")
                continue
            if str(raw_code) != code:
                inconsistencies.append(
                    f"Tiendas fila {row_idx}: código '{raw_code}' normalizado a '{code}'."
                )
            neighborhood = norm_str(row[2] if len(row) > 2 else "")
            schedule = norm_str(row[3] if len(row) > 3 else "")
            closed_days = norm_str(row[4] if len(row) > 4 else "")
            store, created = Store.objects.get_or_create(
                code=code,
                defaults={
                    "name": name,
                    "neighborhood": neighborhood,
                    "schedule": schedule,
                    "closed_days": closed_days,
                },
            )
            if created:
                stats["stores"]["imported"] += 1
            else:
                stats["stores"]["skipped"] += 1
            stores_map[code] = store
        return stores_map

    def _import_suppliers(self, ws, stats, inconsistencies) -> dict[str, Supplier]:
        suppliers_map: dict[str, Supplier] = {}
        for row_idx, row in enumerate(ws.iter_rows(min_row=5, values_only=True), start=5):
            raw_code = row[0] if len(row) > 0 else None
            if raw_code is None and (len(row) < 2 or row[1] is None):
                continue
            code = norm_code(raw_code)
            name = norm_str(row[1] if len(row) > 1 else "")
            if not code or not name:
                stats["suppliers"]["rejected"] += 1
                inconsistencies.append(f"Proveedores fila {row_idx}: código o nombre vacío.")
                continue
            visit_days = norm_str(row[2] if len(row) > 2 else "")
            delivery_raw = row[3] if len(row) > 3 else 1
            try:
                delivery_days = max(1, int(delivery_raw)) if delivery_raw is not None else 1
            except (TypeError, ValueError):
                delivery_days = 1
            payment_terms = norm_str(row[4] if len(row) > 4 else "")
            supplier, created = Supplier.objects.get_or_create(
                code=code,
                defaults={
                    "name": name,
                    "visit_days": visit_days,
                    "delivery_days": delivery_days,
                    "payment_terms": payment_terms,
                },
            )
            if created:
                stats["suppliers"]["imported"] += 1
            else:
                stats["suppliers"]["skipped"] += 1
            suppliers_map[code] = supplier
        return suppliers_map

    def _import_products(
        self, ws, suppliers_map, stats, inconsistencies
    ) -> dict[str, Product]:
        products_map: dict[str, Product] = {}
        for row_idx, row in enumerate(ws.iter_rows(min_row=5, values_only=True), start=5):
            raw_sku = row[0] if len(row) > 0 else None
            if raw_sku is None and (len(row) < 2 or row[1] is None):
                continue
            sku = norm_code(raw_sku)
            name = norm_str(row[1] if len(row) > 1 else "")
            if not sku or not name:
                stats["products"]["rejected"] += 1
                inconsistencies.append(f"Productos fila {row_idx}: SKU o nombre vacío.")
                continue
            cat_name = norm_str(row[2] if len(row) > 2 else "") or "General"
            category, _ = Category.objects.get_or_create(name=cat_name)
            unit = norm_str(row[3] if len(row) > 3 else "") or "unidad"
            try:
                units_per_box = max(1, int(row[4])) if len(row) > 4 and row[4] else 1
            except (TypeError, ValueError):
                units_per_box = 1
            sup_code = norm_code(row[5] if len(row) > 5 else "")
            supplier = suppliers_map.get(sup_code)
            sale_price = to_decimal(row[6] if len(row) > 6 else None, Decimal("0.0000"))
            cost_price = to_decimal(row[7] if len(row) > 7 else None, Decimal("0.0000"))
            perishable_raw = norm_str(row[8] if len(row) > 8 else "").lower()
            is_perishable = perishable_raw in ("si", "sí", "yes", "true", "1")

            if sale_price <= cost_price:
                inconsistencies.append(
                    f"Productos {sku} ({name}): precio de venta ({sale_price}) <= costo ({cost_price})."
                )
            if units_per_box > 1:
                inconsistencies.append(
                    f"Productos {sku} ({name}): unidades_por_caja={units_per_box}; precio/costo de catálogo corresponden a caja."
                )

            product, created = Product.objects.get_or_create(
                sku=sku,
                defaults={
                    "name": name,
                    "category": category,
                    "unit": unit,
                    "units_per_box": units_per_box,
                    "supplier": supplier,
                    "sale_price": sale_price.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP),
                    "cost_price": cost_price.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP),
                    "is_perishable": is_perishable,
                },
            )
            if created:
                stats["products"]["imported"] += 1
            else:
                stats["products"]["skipped"] += 1
            products_map[sku] = product
        return products_map

    def _import_stock(self, ws, stores_map, products_map, stats, inconsistencies):
        for row_idx, row in enumerate(ws.iter_rows(min_row=5, values_only=True), start=5):
            store_code = norm_code(row[0] if len(row) > 0 else "")
            sku = norm_code(row[1] if len(row) > 1 else "")
            if not store_code and not sku:
                continue
            store = stores_map.get(store_code)
            product = products_map.get(sku)
            if not store or not product:
                stats["stock"]["rejected"] += 1
                inconsistencies.append(
                    f"Stock fila {row_idx}: tienda '{store_code}' o producto '{sku}' no encontrado."
                )
                continue
            initial_stock = to_decimal(row[3] if len(row) > 3 else None, Decimal("0.00"))
            count_date = to_date(row[4] if len(row) > 4 else None)
            actual_stock = to_decimal(row[9] if len(row) > 9 else None, initial_stock)
            min_stock = to_decimal(row[10] if len(row) > 10 else None, None)

            _, created = StoreStock.objects.get_or_create(
                store=store,
                product=product,
                defaults={
                    "initial_stock": initial_stock,
                    "initial_count_date": count_date,
                    "quantity": actual_stock,
                    "min_stock": min_stock,
                },
            )
            if created:
                stats["stock"]["imported"] += 1
            else:
                stats["stock"]["skipped"] += 1

    def _import_movements(self, ws, stores_map, products_map, stats, inconsistencies):
        type_map = {
            "venta": InventoryMovement.MovementType.SALE,
            "compra": InventoryMovement.MovementType.PURCHASE,
            "baja": InventoryMovement.MovementType.LOSS,
            "ajuste": InventoryMovement.MovementType.ADJUSTMENT_IN,
        }
        for row_idx, row in enumerate(ws.iter_rows(min_row=5, values_only=True), start=5):
            mov_date = to_date(row[0] if len(row) > 0 else None)
            store_code = norm_code(row[1] if len(row) > 1 else "")
            sku = norm_code(row[2] if len(row) > 2 else "")
            raw_type = norm_str(row[3] if len(row) > 3 else "").lower()
            qty = to_decimal(row[4] if len(row) > 4 else None)
            unit_val = to_decimal(row[5] if len(row) > 5 else None, Decimal("0.0000"))
            reason = norm_str(row[6] if len(row) > 6 else "")

            if not mov_date and not store_code and not sku:
                continue

            store = stores_map.get(store_code)
            product = products_map.get(sku)
            mov_type = type_map.get(raw_type)

            if not mov_date or not store or not product or not mov_type or qty is None or qty <= 0:
                stats["movements"]["rejected"] += 1
                inconsistencies.append(
                    f"Movimientos fila {row_idx}: datos inválidos ({mov_date}, {store_code}, {sku}, {raw_type}, {qty})."
                )
                continue

            ext_key = f"EXCEL:MOV:{row_idx}"
            if InventoryMovement.objects.filter(external_key=ext_key).exists():
                stats["movements"]["skipped"] += 1
                continue

            total_val = (qty * unit_val).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            sale_obj = None

            if mov_type == InventoryMovement.MovementType.SALE:
                # Costo unitario histórico: si el producto se compra por caja (ej. Huevos x24)
                # pero se vende por unidad, se divide el costo de caja entre unidades_por_caja.
                unit_cost = product.cost_price
                if product.units_per_box > 1 and unit_val < product.cost_price:
                    unit_cost = (
                        product.cost_price / Decimal(product.units_per_box)
                    ).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)

                sold_dt = datetime.combine(mov_date, time(12, 0), tzinfo=TZ)
                sale_obj = Sale.objects.create(
                    ticket_number=f"HIST-{store.code}-{mov_date.strftime('%Y%m%d')}-{row_idx}",
                    store=store,
                    source=Sale.Source.EXCEL_IMPORT,
                    status=Sale.Status.COMPLETED,
                    payment_method=Sale.PaymentMethod.HISTORICAL,
                    subtotal=total_val,
                    discount_amount=Decimal("0.00"),
                    total=total_val,
                    sold_at=sold_dt,
                    external_key=f"EXCEL:SALE:{row_idx}",
                )
                SaleItem.objects.create(
                    sale=sale_obj,
                    product=product,
                    quantity=qty,
                    unit_price=unit_val.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP),
                    unit_cost=unit_cost,
                    line_total=total_val,
                )

            InventoryMovement.objects.create(
                store=store,
                product=product,
                movement_type=mov_type,
                quantity=qty,
                unit_amount=unit_val.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP),
                total_amount=total_val,
                source=InventoryMovement.Source.EXCEL_IMPORT,
                external_key=ext_key,
                movement_date=mov_date,
                reason=reason or "Importado desde plantilla piloto",
                sale=sale_obj,
            )
            stats["movements"]["imported"] += 1

    def _import_stockouts(self, ws, stores_map, products_map, stats, inconsistencies):
        for row_idx, row in enumerate(ws.iter_rows(min_row=5, values_only=True), start=5):
            ago_date = to_date(row[0] if len(row) > 0 else None)
            store_code = norm_code(row[1] if len(row) > 1 else "")
            sku = norm_code(row[2] if len(row) > 2 else "")
            note = norm_str(row[4] if len(row) > 4 else "")
            if not ago_date and not store_code and not sku:
                continue
            store = stores_map.get(store_code)
            product = products_map.get(sku)
            if not ago_date or not store or not product:
                stats["stockouts"]["rejected"] += 1
                continue
            ext_key = f"EXCEL:AGO:{row_idx}"
            _, created = StockoutRecord.objects.get_or_create(
                external_key=ext_key,
                defaults={
                    "store": store,
                    "product": product,
                    "date": ago_date,
                    "note": note,
                    "source": StockoutRecord.Source.EXCEL_IMPORT,
                },
            )
            if created:
                stats["stockouts"]["imported"] += 1
            else:
                stats["stockouts"]["skipped"] += 1
