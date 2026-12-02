from pathlib import Path
from django.core.management import call_command
from django.test import TestCase
from inventory.models import InventoryMovement, StoreStock
from products.models import Product
from sales.models import Sale
from stores.models import Store
from suppliers.models import Supplier


class ExcelImportIdempotencyTests(TestCase):
    def test_dry_run_and_idempotent_import(self):
        excel_path = Path(__file__).resolve().parents[2] / "Plantilla_Inventario_Piloto 2.xlsx"
        if not excel_path.exists():
            self.skipTest("Plantilla_Inventario_Piloto 2.xlsx no está presente en el entorno de pruebas.")

        # Dry run no debe persistir registros
        call_command("import_excel_pilot", str(excel_path), "--dry-run")
        self.assertEqual(Store.objects.count(), 0)

        # Primera importación real
        call_command("import_excel_pilot", str(excel_path))
        self.assertEqual(Store.objects.count(), 4)
        self.assertEqual(Supplier.objects.count(), 11)
        self.assertEqual(Product.objects.count(), 9)
        self.assertEqual(StoreStock.objects.count(), 36)
        mov_count = InventoryMovement.objects.count()
        sale_count = Sale.objects.count()
        self.assertEqual(mov_count, 1315)
        self.assertEqual(sale_count, 1080)

        # Segunda importación real debe ser idempotente (sin duplicados)
        call_command("import_excel_pilot", str(excel_path))
        self.assertEqual(Store.objects.count(), 4)
        self.assertEqual(Product.objects.count(), 9)
        self.assertEqual(InventoryMovement.objects.count(), mov_count)
        self.assertEqual(Sale.objects.count(), sale_count)
