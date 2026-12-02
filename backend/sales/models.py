from decimal import Decimal
from django.conf import settings
from django.db import models


class Sale(models.Model):
    class Source(models.TextChoices):
        POS = "pos", "Ticket POS"
        EXCEL_IMPORT = "excel_import", "Histórico Excel"

    class Status(models.TextChoices):
        COMPLETED = "completed", "Completada"
        VOIDED = "voided", "Anulada"
        RETURNED = "returned", "Devuelta"

    class PaymentMethod(models.TextChoices):
        CASH = "cash", "Efectivo"
        CARD = "card", "Tarjeta"
        TRANSFER = "transfer", "Transferencia bancaria"
        HISTORICAL = "historical", "Histórico (no especificado)"

    ticket_number = models.CharField(max_length=40, unique=True)
    idempotency_key = models.CharField(
        max_length=64, unique=True, null=True, blank=True
    )
    store = models.ForeignKey(
        "stores.Store", on_delete=models.PROTECT, related_name="sales"
    )
    cash_session = models.ForeignKey(
        "cash_register.CashRegisterSession",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="sales",
    )
    cashier = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="sales",
    )
    source = models.CharField(
        max_length=20, choices=Source.choices, default=Source.POS, db_index=True
    )
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.COMPLETED, db_index=True
    )
    payment_method = models.CharField(
        max_length=20, choices=PaymentMethod.choices, default=PaymentMethod.CASH
    )
    subtotal = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    discount_amount = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    total = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    amount_received = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    change_given = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    void_reason = models.CharField(max_length=255, blank=True, default="")
    voided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="voided_sales",
    )
    voided_at = models.DateTimeField(null=True, blank=True)
    sold_at = models.DateTimeField(db_index=True)
    external_key = models.CharField(
        max_length=128, unique=True, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-sold_at", "-id"]
        verbose_name = "Venta"
        verbose_name_plural = "Ventas"

    def __str__(self):
        return f"{self.ticket_number} - ${self.total}"


class SaleItem(models.Model):
    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(
        "products.Product", on_delete=models.PROTECT, related_name="sale_items"
    )
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit_price = models.DecimalField(max_digits=12, decimal_places=4)
    unit_cost = models.DecimalField(max_digits=12, decimal_places=4)
    line_total = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        verbose_name = "Detalle de venta"
        verbose_name_plural = "Detalles de venta"

    @property
    def line_cost(self) -> Decimal:
        return (self.quantity * self.unit_cost).quantize(Decimal("0.01"))
