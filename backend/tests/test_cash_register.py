from decimal import Decimal
from django.test import TestCase
from rest_framework.test import APIClient
from accounts.models import User
from cash_register.models import CashMovement, CashRegisterSession
from inventory.models import StoreStock
from products.models import Category, Product
from stores.models import Store


class CashRegisterTests(TestCase):
    def setUp(self):
        self.store = Store.objects.create(code="T01", name="Tienda 1")
        self.user = User.objects.create_user(
            username="cajero", password="Password123!", role=User.Role.CASHIER
        )
        self.user.assigned_stores.add(self.store)
        self.cat = Category.objects.create(name="Bebidas")
        self.product = Product.objects.create(
            sku="P001", name="Cola", category=self.cat, sale_price=Decimal("2.00")
        )
        StoreStock.objects.create(store=self.store, product=self.product, quantity=Decimal("20.00"))
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_cash_register_open_movements_card_excluded_and_close_difference(self):
        open_res = self.client.post(
            "/api/cash-register/open/",
            {"store_id": self.store.id, "opening_amount": "50.00"},
            format="json",
        )
        self.assertEqual(open_res.status_code, 201)
        session_id = open_res.data["id"]

        # Venta en efectivo ($4.00)
        self.client.post(
            "/api/sales/pos/",
            {
                "store_id": self.store.id,
                "payment_method": "cash",
                "amount_received": "5.00",
                "items": [{"product_id": self.product.id, "quantity": 2}],
            },
            format="json",
        )
        # Venta con tarjeta ($2.00) -> NO debe sumarse al efectivo físico esperado
        self.client.post(
            "/api/sales/pos/",
            {
                "store_id": self.store.id,
                "payment_method": "card",
                "items": [{"product_id": self.product.id, "quantity": 1}],
            },
            format="json",
        )
        # Ingreso (+10) y retiro (-5)
        self.client.post(
            f"/api/cash-register/sessions/{session_id}/movements/",
            {"movement_type": "cash_in", "amount": "10.00", "reason": "Cambio"},
            format="json",
        )
        self.client.post(
            f"/api/cash-register/sessions/{session_id}/movements/",
            {"movement_type": "cash_out", "amount": "5.00", "reason": "Flete"},
            format="json",
        )

        # Esperado = 50 + 4 + 10 - 5 = 59.00. Contado = 57.50 -> Diferencia = -1.50
        close_res = self.client.post(
            f"/api/cash-register/sessions/{session_id}/close/",
            {"counted_cash": "57.50", "closing_notes": "Faltante menor"},
            format="json",
        )
        self.assertEqual(close_res.status_code, 200)
        self.assertEqual(Decimal(str(close_res.data["expected_cash"])), Decimal("59.00"))
        self.assertEqual(Decimal(str(close_res.data["difference"])), Decimal("-1.50"))

        # No se puede volver a cerrar
        reclose = self.client.post(
            f"/api/cash-register/sessions/{session_id}/close/",
            {"counted_cash": "59.00"},
            format="json",
        )
        self.assertEqual(reclose.status_code, 400)
