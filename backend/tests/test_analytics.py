from datetime import timedelta
from decimal import Decimal
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from accounts.models import User
from products.models import Category, Product
from sales.models import Sale, SaleItem
from stores.models import Store


class AnalyticsTests(TestCase):
    def setUp(self):
        self.store1 = Store.objects.create(code="T01", name="Tienda 1")
        self.store2 = Store.objects.create(code="T02", name="Tienda 2")
        self.admin = User.objects.create_user(
            username="super", password="Password123!", role=User.Role.SUPERADMIN
        )
        self.cat = Category.objects.create(name="Bebidas")
        self.prod = Product.objects.create(
            sku="P001",
            name="Agua",
            category=self.cat,
            cost_price=Decimal("0.35"),
            sale_price=Decimal("0.50"),
        )
        now = timezone.now()
        s1 = Sale.objects.create(
            ticket_number="POS-T01-1",
            store=self.store1,
            source=Sale.Source.POS,
            status=Sale.Status.COMPLETED,
            payment_method=Sale.PaymentMethod.CASH,
            subtotal=Decimal("5.00"),
            total=Decimal("5.00"),
            sold_at=now,
        )
        SaleItem.objects.create(
            sale=s1,
            product=self.prod,
            quantity=Decimal("10.00"),
            unit_price=Decimal("0.5000"),
            unit_cost=Decimal("0.3500"),
            line_total=Decimal("5.00"),
        )
        s2 = Sale.objects.create(
            ticket_number="HIST-T02-1",
            store=self.store2,
            source=Sale.Source.EXCEL_IMPORT,
            status=Sale.Status.COMPLETED,
            payment_method=Sale.PaymentMethod.HISTORICAL,
            subtotal=Decimal("2.00"),
            total=Decimal("2.00"),
            sold_at=now - timedelta(days=2),
        )
        SaleItem.objects.create(
            sale=s2,
            product=self.prod,
            quantity=Decimal("4.00"),
            unit_price=Decimal("0.5000"),
            unit_cost=Decimal("0.3500"),
            line_total=Decimal("2.00"),
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def test_dashboard_kpis_and_store_filter(self):
        res_all = self.client.get("/api/analytics/dashboard/?store_id=all&preset=last_7_days")
        self.assertEqual(res_all.status_code, 200)
        # Ingresos: 5.00 + 2.00 = 7.00; Costo: 14 * 0.35 = 4.90; Ganancia: 2.10
        self.assertEqual(Decimal(res_all.data["kpis"]["revenue"]), Decimal("7.00"))
        self.assertEqual(Decimal(res_all.data["kpis"]["cogs"]), Decimal("4.90"))
        self.assertEqual(Decimal(res_all.data["kpis"]["gross_profit"]), Decimal("2.10"))

        res_t1 = self.client.get(f"/api/analytics/dashboard/?store_id={self.store1.id}&preset=today")
        self.assertEqual(res_t1.status_code, 200)
        self.assertEqual(Decimal(res_t1.data["kpis"]["revenue"]), Decimal("5.00"))
        self.assertEqual(res_t1.data["kpis"]["real_transactions_count"], 1)
