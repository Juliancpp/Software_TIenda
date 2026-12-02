from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from django.db.models import F, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsStoreAdminOrSuperAdmin, resolve_authorized_store_ids
from cash_register.models import CashRegisterSession
from inventory.models import InventoryMovement, StockoutRecord, StoreStock
from products.models import Product
from sales.models import Sale, SaleItem


def _resolve_date_range(
    preset: str,
    date_from_str: str | None,
    date_to_str: str | None,
    store_ids: list[int] | None = None,
):
    today = timezone.localdate()
    if preset == "auto":
        curr_start = today.replace(day=1)
        has_current = Sale.objects.filter(
            store_id__in=store_ids or [],
            status=Sale.Status.COMPLETED,
            sold_at__date__gte=curr_start,
            sold_at__date__lte=today,
        ).exists()
        if has_current:
            return curr_start, today
        latest = (
            Sale.objects.filter(
                store_id__in=store_ids or [],
                status=Sale.Status.COMPLETED,
            )
            .order_by("-sold_at")
            .first()
        )
        if latest:
            latest_d = timezone.localtime(latest.sold_at).date()
            month_start = latest_d.replace(day=1)
            if month_start.month == 12:
                month_end = month_start.replace(year=month_start.year + 1, month=1, day=1) - timedelta(days=1)
            else:
                month_end = month_start.replace(month=month_start.month + 1, day=1) - timedelta(days=1)
            return month_start, month_end
        return curr_start, today
    if preset == "today":
        return today, today
    if preset == "yesterday":
        y = today - timedelta(days=1)
        return y, y
    if preset == "last_7_days":
        return today - timedelta(days=6), today
    if preset == "last_30_days":
        return today - timedelta(days=29), today
    if preset == "current_month":
        return today.replace(day=1), today
    if preset == "previous_month":
        first_curr = today.replace(day=1)
        last_prev = first_curr - timedelta(days=1)
        return last_prev.replace(day=1), last_prev
    if preset == "custom" and date_from_str and date_to_str:
        return date.fromisoformat(date_from_str), date.fromisoformat(date_to_str)
    return today - timedelta(days=29), today


class DashboardAnalyticsView(APIView):
    permission_classes = [IsStoreAdminOrSuperAdmin]

    def get(self, request):
        store_ids = resolve_authorized_store_ids(
            request.user, request.query_params.get("store_id")
        )
        preset = request.query_params.get("preset", "auto")
        date_from, date_to = _resolve_date_range(
            preset,
            request.query_params.get("date_from"),
            request.query_params.get("date_to"),
            store_ids=store_ids,
        )

        sales_qs = Sale.objects.filter(
            store_id__in=store_ids,
            status=Sale.Status.COMPLETED,
            sold_at__date__gte=date_from,
            sold_at__date__lte=date_to,
        )
        items_qs = SaleItem.objects.filter(sale__in=sales_qs)

        revenue = Decimal("0.00")
        cogs = Decimal("0.00")
        units_sold = Decimal("0.00")
        pos_revenue = Decimal("0.00")
        pos_count = 0
        hist_count = 0

        for s in sales_qs:
            revenue += s.total
            if s.source == Sale.Source.POS:
                pos_revenue += s.total
                pos_count += 1
            else:
                hist_count += 1

        for it in items_qs.select_related("product", "product__category"):
            cogs += (it.quantity * it.unit_cost).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            units_sold += it.quantity

        gross_profit = revenue - cogs
        gross_margin_pct = (
            ((gross_profit / revenue) * Decimal("100")).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            if revenue > 0
            else None
        )
        average_ticket = (
            (pos_revenue / Decimal(pos_count)).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            if pos_count > 0
            else None
        )

        stocks = StoreStock.objects.select_related("product").filter(store_id__in=store_ids)
        out_of_stock_count = stocks.filter(quantity__lte=0).count()
        low_stock_count = stocks.filter(
            quantity__gt=0, min_stock__isnull=False, quantity__lte=F("min_stock")
        ).count()
        available_products_count = stocks.filter(quantity__gt=0).values("product_id").distinct().count()
        inventory_value = sum(
            (
                (st.quantity * st.product.cost_price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                for st in stocks
                if st.quantity > 0
            ),
            Decimal("0.00"),
        )
        active_products_count = Product.objects.filter(is_active=True).count()

        cash_diff = (
            CashRegisterSession.objects.filter(
                store_id__in=store_ids,
                status=CashRegisterSession.Status.CLOSED,
                closed_at__date__gte=date_from,
                closed_at__date__lte=date_to,
            ).aggregate(total=Sum("difference"))["total"]
            or Decimal("0.00")
        )

        # Series diarias (ingresos, costos, ganancia bruta, compras)
        daily_map: dict[str, dict] = {}
        for s in sales_qs:
            d_str = timezone.localtime(s.sold_at).date().isoformat()
            entry = daily_map.setdefault(
                d_str,
                {
                    "date": d_str,
                    "revenue": Decimal("0.00"),
                    "cogs": Decimal("0.00"),
                    "gross_profit": Decimal("0.00"),
                    "purchases": Decimal("0.00"),
                },
            )
            entry["revenue"] += s.total

        for it in items_qs.select_related("sale"):
            d_str = timezone.localtime(it.sale.sold_at).date().isoformat()
            entry = daily_map.get(d_str)
            if entry:
                entry["cogs"] += (it.quantity * it.unit_cost).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )

        purchases_qs = InventoryMovement.objects.filter(
            store_id__in=store_ids,
            movement_type=InventoryMovement.MovementType.PURCHASE,
            movement_date__gte=date_from,
            movement_date__lte=date_to,
        )
        for p_mov in purchases_qs:
            d_str = p_mov.movement_date.isoformat()
            entry = daily_map.setdefault(
                d_str,
                {
                    "date": d_str,
                    "revenue": Decimal("0.00"),
                    "cogs": Decimal("0.00"),
                    "gross_profit": Decimal("0.00"),
                    "purchases": Decimal("0.00"),
                },
            )
            entry["purchases"] += p_mov.total_amount

        daily_series = []
        weekly_map: dict[str, Decimal] = {}
        for d_str in sorted(daily_map.keys()):
            e = daily_map[d_str]
            gp = e["revenue"] - e["cogs"]
            d_obj = date.fromisoformat(d_str)
            week_start = (d_obj - timedelta(days=d_obj.weekday())).isoformat()
            weekly_map[week_start] = weekly_map.get(week_start, Decimal("0.00")) + e["revenue"]
            daily_series.append(
                {
                    "date": d_str,
                    "revenue": float(e["revenue"]),
                    "cogs": float(e["cogs"]),
                    "gross_profit": float(gp),
                    "purchases": float(e["purchases"]),
                }
            )
        weekly_series = [
            {"week": f"Sem {w}", "revenue": float(val)}
            for w, val in sorted(weekly_map.items())
        ]

        # Ventas por categoría y por producto
        cat_map: dict[str, dict] = {}
        prod_map: dict[int, dict] = {}
        for it in items_qs.select_related("product", "product__category"):
            cname = it.product.category.name
            c_entry = cat_map.setdefault(
                cname, {"category": cname, "revenue": Decimal("0.00"), "units": Decimal("0.00")}
            )
            c_entry["revenue"] += it.line_total
            c_entry["units"] += it.quantity

            p_entry = prod_map.setdefault(
                it.product_id,
                {
                    "product_id": it.product_id,
                    "sku": it.product.sku,
                    "name": it.product.name,
                    "units": Decimal("0.00"),
                    "revenue": Decimal("0.00"),
                    "cogs": Decimal("0.00"),
                },
            )
            p_entry["units"] += it.quantity
            p_entry["revenue"] += it.line_total
            p_entry["cogs"] += (it.quantity * it.unit_cost).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )

        sales_by_category = [
            {
                "category": v["category"],
                "revenue": float(v["revenue"]),
                "units": float(v["units"]),
            }
            for v in sorted(cat_map.values(), key=lambda x: x["revenue"], reverse=True)
        ]

        prod_list = []
        for v in prod_map.values():
            gp = v["revenue"] - v["cogs"]
            prod_list.append(
                {
                    "product_id": v["product_id"],
                    "sku": v["sku"],
                    "name": v["name"],
                    "units": float(v["units"]),
                    "revenue": float(v["revenue"]),
                    "gross_profit": float(gp),
                }
            )

        top_products = sorted(prod_list, key=lambda x: x["units"], reverse=True)[:5]
        bottom_products = sorted(prod_list, key=lambda x: x["units"])[:5]
        most_profitable_products = sorted(
            prod_list, key=lambda x: x["gross_profit"], reverse=True
        )[:5]

        # Comparación entre tiendas
        store_map: dict[int, dict] = {}
        for s in sales_qs.select_related("store"):
            st_e = store_map.setdefault(
                s.store_id,
                {
                    "store_id": s.store_id,
                    "store_code": s.store.code,
                    "store_name": s.store.name,
                    "revenue": Decimal("0.00"),
                    "transactions": 0,
                },
            )
            st_e["revenue"] += s.total
            st_e["transactions"] += 1
        store_comparison = [
            {
                "store_code": v["store_code"],
                "store_name": v["store_name"],
                "revenue": float(v["revenue"]),
                "transactions": v["transactions"],
            }
            for v in sorted(store_map.values(), key=lambda x: x["revenue"], reverse=True)
        ]

        # Métodos de pago
        pm_map: dict[str, dict] = {}
        for s in sales_qs:
            pm = s.payment_method
            e = pm_map.setdefault(
                pm,
                {
                    "method": pm,
                    "label": s.get_payment_method_display(),
                    "total": Decimal("0.00"),
                    "count": 0,
                },
            )
            e["total"] += s.total
            e["count"] += 1
        payment_methods = [
            {
                "method": v["method"],
                "label": v["label"],
                "total": float(v["total"]),
                "count": v["count"],
            }
            for v in pm_map.values()
        ]

        # Frecuencia de agotamientos
        from django.db.models import Count

        stockout_counts = (
            StockoutRecord.objects.filter(
                store_id__in=store_ids,
                date__gte=date_from,
                date__lte=date_to,
            )
            .values("product__sku", "product__name")
            .annotate(days=Count("id"))
            .order_by("-days")[:10]
        )

        return Response(
            {
                "date_from": date_from.isoformat(),
                "date_to": date_to.isoformat(),
                "kpis": {
                    "revenue": str(revenue),
                    "cogs": str(cogs),
                    "gross_profit": str(gross_profit),
                    "gross_margin_pct": str(gross_margin_pct)
                    if gross_margin_pct is not None
                    else None,
                    "units_sold": str(units_sold),
                    "real_transactions_count": pos_count,
                    "historical_records_count": hist_count,
                    "average_ticket": str(average_ticket)
                    if average_ticket is not None
                    else None,
                    "active_products_count": active_products_count,
                    "available_products_count": available_products_count,
                    "out_of_stock_count": out_of_stock_count,
                    "low_stock_count": low_stock_count,
                    "inventory_value": str(inventory_value),
                    "cash_differences_total": str(cash_diff),
                },
                "charts": {
                    "daily_series": daily_series,
                    "weekly_series": weekly_series,
                    "sales_by_category": sales_by_category,
                    "top_products": top_products,
                    "bottom_products": bottom_products,
                    "most_profitable_products": most_profitable_products,
                    "store_comparison": store_comparison,
                    "payment_methods": payment_methods,
                    "stockouts": list(stockout_counts),
                },
            }
        )


class DemandForecastView(APIView):
    """Análisis estadístico simple (medias móviles) para reposición."""

    permission_classes = [IsStoreAdminOrSuperAdmin]

    def get(self, request):
        store_ids = resolve_authorized_store_ids(
            request.user, request.query_params.get("store_id")
        )
        stocks = StoreStock.objects.select_related(
            "store", "product", "product__supplier"
        ).filter(store_id__in=store_ids, product__is_active=True)

        today = timezone.localdate()
        window_start = today - timedelta(days=30)

        movs = InventoryMovement.objects.filter(
            store_id__in=store_ids,
            movement_type=InventoryMovement.MovementType.SALE,
            movement_date__gte=window_start,
        )

        # Group by (store_id, product_id)
        sales_by_pair: dict[tuple[int, int], list[tuple[date, Decimal]]] = {}
        for m in movs:
            sales_by_pair.setdefault((m.store_id, m.product_id), []).append(
                (m.movement_date, m.quantity)
            )

        items = []
        for st in stocks:
            pair_sales = sales_by_pair.get((st.store_id, st.product_id), [])
            distinct_days = len({d for d, _ in pair_sales})
            total_qty = sum((q for _, q in pair_sales), Decimal("0.00"))
            lead_time = st.product.supplier.delivery_days if st.product.supplier else 1

            if distinct_days < 3:
                items.append(
                    {
                        "store_code": st.store.code,
                        "store_id": st.store_id,
                        "product_id": st.product_id,
                        "sku": st.product.sku,
                        "name": st.product.name,
                        "current_stock": str(st.quantity),
                        "lead_time_days": lead_time,
                        "avg_daily_demand": None,
                        "weekly_trend_pct": None,
                        "days_of_coverage": None,
                        "lead_time_demand": None,
                        "recommended_reorder_qty": None,
                        "stockout_risk": "insufficient_data",
                        "data_sufficient": False,
                        "active_days": distinct_days,
                    }
                )
                continue

            avg_daily = (total_qty / Decimal(distinct_days)).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            recent_7_start = today - timedelta(days=6)
            prev_7_start = today - timedelta(days=13)
            recent_7_qty = sum(
                (q for d, q in pair_sales if d >= recent_7_start), Decimal("0.00")
            )
            prev_7_qty = sum(
                (q for d, q in pair_sales if prev_7_start <= d < recent_7_start),
                Decimal("0.00"),
            )
            weekly_trend_pct = None
            if prev_7_qty > 0:
                weekly_trend_pct = str(
                    (((recent_7_qty - prev_7_qty) / prev_7_qty) * Decimal("100")).quantize(
                        Decimal("0.1"), rounding=ROUND_HALF_UP
                    )
                )

            days_cov = (
                (st.quantity / avg_daily).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
                if avg_daily > 0
                else None
            )
            lead_demand = (avg_daily * Decimal(lead_time)).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            target_stock = avg_daily * Decimal(lead_time + 7)
            reorder_qty = max(Decimal("0.00"), target_stock - st.quantity).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )

            if days_cov is None:
                risk = "low"
            elif days_cov <= Decimal(lead_time):
                risk = "high"
            elif days_cov <= Decimal(lead_time + 3):
                risk = "medium"
            else:
                risk = "low"

            items.append(
                {
                    "store_code": st.store.code,
                    "store_id": st.store_id,
                    "product_id": st.product_id,
                    "sku": st.product.sku,
                    "name": st.product.name,
                    "current_stock": str(st.quantity),
                    "lead_time_days": lead_time,
                    "avg_daily_demand": str(avg_daily),
                    "weekly_trend_pct": weekly_trend_pct,
                    "days_of_coverage": str(days_cov) if days_cov is not None else None,
                    "lead_time_demand": str(lead_demand),
                    "recommended_reorder_qty": str(reorder_qty),
                    "stockout_risk": risk,
                    "data_sufficient": True,
                    "active_days": distinct_days,
                }
            )

        return Response(
            {
                "methodology": {
                    "avg_daily_demand": "Total vendido en los últimos 30 días / días con registros de venta.",
                    "days_of_coverage": "Stock actual / Promedio diario de ventas.",
                    "lead_time_demand": "Promedio diario × Tiempo de entrega del proveedor (días).",
                    "recommended_reorder_qty": "max(0, Promedio diario × (Tiempo de entrega + 7 días de respaldo) - Stock actual).",
                },
                "items": items,
            }
        )
