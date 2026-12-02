from decimal import Decimal
from django.test import TestCase
from rest_framework.test import APIClient
from accounts.models import User
from cash_register.models import CashRegisterSession
from inventory.models import StoreStock
from products.models import Category, Product
from sales.models import Sale
from stores.models import Store


class SalesAndInventoryTests(TestCase):
    def setUp(self):
        self.store = Store.objects.create(code="T01", name="Tienda 1")
        self.admin = User.objects.create_user(
            username="admin", password="Password123!", role=User.Role.STORE_ADMIN
        )
        self.admin.assigned_stores.add(self.store)
        self.cat = Category.objects.create(name="Snacks")
        self.product = Product.objects.create(
            sku="P002",
            name="Papas 150g",
            category=self.cat,
            cost_price=Decimal("0.7900"),
            sale_price=Decimal("1.0000"),
        )
        self.stock = StoreStock.objects.create(
            store=self.store, product=self.product, quantity=Decimal("5.00")
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def test_sale_requires_open_cash_session(self):
        res = self.client.post(
            "/api/sales/pos/",
            {
                "store_id": self.store.id,
                "payment_method": "cash",
                "amount_received": "5.00",
                "items": [{"product_id": self.product.id, "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(res.status_code, 400)

    def test_prevent_negative_stock_and_duplicate_idempotency_and_void_restores_stock(self):
        CashRegisterSession.objects.create(
            store=self.store, opened_by=self.admin, opening_amount=Decimal("10.00")
        )

        # Intentar vender 6 cuando hay 5 -> bloqueado
        over_res = self.client.post(
            "/api/sales/pos/",
            {
                "store_id": self.store.id,
                "payment_method": "cash",
                "amount_received": "10.00",
                "items": [{"product_id": self.product.id, "quantity": 6}],
            },
            format="json",
        )
        self.assertEqual(over_res.status_code, 400)

        # Intentar vender 6 en dos líneas duplicadas (3 + 3) cuando hay 5 -> bloqueado
        dup_line_res = self.client.post(
            "/api/sales/pos/",
            {
                "store_id": self.store.id,
                "payment_method": "cash",
                "amount_received": "10.00",
                "items": [
                    {"product_id": self.product.id, "quantity": 3},
                    {"product_id": self.product.id, "quantity": 3},
                ],
            },
            format="json",
        )
        self.assertEqual(dup_line_res.status_code, 400)

        # Venta válida con idempotency_key (reintento no duplica)
        payload = {
            "store_id": self.store.id,
            "payment_method": "cash",
            "amount_received": "5.00",
            "idempotency_key": "idem-key-123",
            "items": [{"product_id": self.product.id, "quantity": 3}],
        }
        r1 = self.client.post("/api/sales/pos/", payload, format="json")
        r2 = self.client.post("/api/sales/pos/", payload, format="json")
        self.assertEqual(r1.status_code, 201)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r1.data["id"], r2.data["id"])
        self.stock.refresh_from_db()
        self.assertEqual(self.stock.quantity, Decimal("2.00"))

        # Anulación restaura stock
        void_res = self.client.post(
            f"/api/sales/{r1.data['id']}/void/",
            {"reason": "Error de digitación"},
            format="json",
        )
        self.assertEqual(void_res.status_code, 200)
        self.stock.refresh_from_db()
        self.assertEqual(self.stock.quantity, Decimal("5.00"))
        self.assertEqual(Sale.objects.get(id=r1.data["id"]).status, Sale.Status.VOIDED)
