from decimal import Decimal
from django.test import TestCase
from rest_framework.test import APIClient
from accounts.models import User
from products.models import Category, Product
from stores.models import Store


class AuthPermissionsAndIsolationTests(TestCase):
    def setUp(self):
        self.store1 = Store.objects.create(code="T01", name="Tienda 1")
        self.store2 = Store.objects.create(code="T02", name="Tienda 2")
        self.cat = Category.objects.create(name="Bebidas")
        self.product = Product.objects.create(
            sku="P001",
            name="Cola 1.35L",
            category=self.cat,
            cost_price=Decimal("1.4000"),
            sale_price=Decimal("1.6000"),
        )

        self.superadmin = User.objects.create_user(
            username="admin", password="Password123!", role=User.Role.SUPERADMIN
        )
        self.cashier1 = User.objects.create_user(
            username="cajero1",
            email="cajero1@gmail.com",
            password="Password123!",
            role=User.Role.CASHIER,
        )
        self.cashier1.assigned_stores.add(self.store1)

        self.admin1 = User.objects.create_user(
            username="admin1", password="Password123!", role=User.Role.STORE_ADMIN
        )
        self.admin1.assigned_stores.add(self.store1)

    def test_login_with_email_and_me(self):
        client = APIClient()
        res = client.post(
            "/api/auth/login/",
            {"email": "cajero1@gmail.com", "password": "Password123!"},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        me = client.get("/api/auth/me/")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.data["role"], "cashier")

    def test_cashier_cannot_see_costs_or_dashboard(self):
        client = APIClient()
        client.force_authenticate(user=self.cashier1)

        prod_res = client.get("/api/products/")
        self.assertEqual(prod_res.status_code, 200)
        self.assertNotIn("cost_price", prod_res.data[0])
        self.assertNotIn("gross_margin_pct", prod_res.data[0])

        dash_res = client.get("/api/analytics/dashboard/")
        self.assertEqual(dash_res.status_code, 403)

        stock_res = client.get(f"/api/inventory/stock/?store_id={self.store1.id}")
        self.assertEqual(stock_res.status_code, 403)

    def test_store_admin_cannot_escalate_to_superadmin_or_assign_other_store(self):
        client = APIClient()
        client.force_authenticate(user=self.admin1)

        esc_res = client.patch(
            f"/api/auth/users/{self.cashier1.id}/",
            {"role": "superadmin"},
            format="json",
        )
        self.assertEqual(esc_res.status_code, 403)

        cross_store = client.patch(
            f"/api/auth/users/{self.cashier1.id}/",
            {"assigned_store_ids": [self.store2.id]},
            format="json",
        )
        self.assertEqual(cross_store.status_code, 403)

    def test_store_isolation_blocks_unassigned_store(self):
        client = APIClient()
        client.force_authenticate(user=self.admin1)

        # Permitida T01
        ok_res = client.get(f"/api/inventory/stock/?store_id={self.store1.id}")
        self.assertEqual(ok_res.status_code, 200)

        # Bloqueada T02
        denied_res = client.get(f"/api/inventory/stock/?store_id={self.store2.id}")
        self.assertEqual(denied_res.status_code, 403)
