from django.core.management.base import BaseCommand
from django.db import transaction

from accounts.models import User
from stores.models import Store


class Command(BaseCommand):
    help = "Crea o actualiza los usuarios de demostración académica (admin@gmail.com y empleado@gmail.com)."

    def handle(self, *args, **options):
        with transaction.atomic():
            active_stores = list(Store.objects.filter(is_active=True).order_by("code"))
            t01 = Store.objects.filter(code="T01").first() or (active_stores[0] if active_stores else None)

            admin_user = (
                User.objects.filter(email__iexact="admin@gmail.com").first()
                or User.objects.filter(username="admin").first()
            )
            if admin_user is None:
                admin_user = User(username="admin")
            admin_user.email = "admin@gmail.com"
            admin_user.first_name = "Administrador"
            admin_user.last_name = ""
            admin_user.role = User.Role.SUPERADMIN
            admin_user.is_staff = True
            admin_user.is_superuser = True
            admin_user.is_active = True
            admin_user.set_password("admin123")
            admin_user.save()
            if active_stores:
                admin_user.assigned_stores.set(active_stores)

            emp_user = (
                User.objects.filter(email__iexact="empleado@gmail.com").first()
                or User.objects.filter(username="empleado").first()
            )
            if emp_user is None:
                emp_user = User(username="empleado")
            emp_user.email = "empleado@gmail.com"
            emp_user.first_name = "Empleado"
            emp_user.last_name = ""
            emp_user.role = User.Role.CASHIER
            emp_user.is_staff = False
            emp_user.is_superuser = False
            emp_user.is_active = True
            emp_user.set_password("empleado123")
            emp_user.save()
            if t01:
                emp_user.assigned_stores.set([t01])

        self.stdout.write(
            self.style.SUCCESS(
                "Usuarios de demostración listos: admin@gmail.com (superadmin) y empleado@gmail.com (cashier)."
            )
        )
