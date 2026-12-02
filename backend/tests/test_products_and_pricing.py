from decimal import Decimal
from django.test import TestCase
from rest_framework.test import APIClient
from accounts.models import User
from cash_register.models import CashRegisterSession
from inventory.models import StoreStock
from products.models import Category, PriceHistory, Product
from sales.models import Sale
from stores.models import Store


class ProductsAndPricingTests(TestCase):
    def setUp(self):
        self.store = Store.objects.create(code="T01", name="Tienda 1")
        self.admin = User.objects.create_user(
            username="admin", password="Password123!", role=User.Role.SUPERADMIN
        )
        self.cat = Category.objects.create(name="Lácteos")
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def test_margin_vs_markup_and_historical_cost_preservation(self):
        res = self.client.post(
            "/api/products/",
            {
                "sku": "P010",
                "name": "Leche 1L",
                "category": self.cat.id,
                "unit": "litro",
                "cost_price": "0.8000",
                "sale_price": "1.0000",
            },
            format="json",
        )
        self.assertEqual(res.status_code, 201)
        product = Product.objects.get(sku="P010")
        # Margen = (1.00 - 0.80) / 1.00 * 100 = 20.00%
        self.assertEqual(product.gross_margin_pct, Decimal("20.00"))
        # Markup = (1.00 - 0.80) / 0.80 * 100 = 25.00%
        self.assertEqual(product.markup_pct, Decimal("25.00"))

        StoreStock.objects.create(store=self.store, product=product, quantity=Decimal("10.00"))
        CashRegisterSession.objects.create(
            store=self.store, opened_by=self.admin, opening_amount=Decimal("20.00")
        )

        sale_res = self.client.post(
            "/api/sales/pos/",
            {
                "store_id": self.store.id,
                "payment_method": "cash",
                "amount_received": "5.00",
                "items": [{"product_id": product.id, "quantity": 2}],
            },
            format="json",
        )
        self.assertEqual(sale_res.status_code, 201)
        sale = Sale.objects.get(id=sale_res.data["id"])
        item = sale.items.first()
        self.assertEqual(item.unit_cost, Decimal("0.8000"))
        self.assertEqual(item.unit_price, Decimal("1.0000"))

        # Actualizar costo y precio del producto no altera la venta anterior
        patch_res = self.client.patch(
            f"/api/products/{product.id}/",
            {"cost_price": "1.1000", "sale_price": "1.5000", "reason": "Alza de proveedor"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, 200)
        item.refresh_from_db()
        self.assertEqual(item.unit_cost, Decimal("0.8000"))
        self.assertEqual(item.unit_price, Decimal("1.0000"))
        self.assertEqual(PriceHistory.objects.filter(product=product).count(), 2)
