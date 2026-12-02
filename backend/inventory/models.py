from decimal import Decimal
from django.conf import settings
from django.db import models


class StoreStock(models.Model):
    store = models.ForeignKey(
        "stores.Store", on_delete=models.CASCADE, related_name="stock_items"
    )
    product = models.ForeignKey(
        "products.Product", on_delete=models.CASCADE, related_name="stock_items"
    )
    quantity = models.DecimalField(
        "Stock actual", max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    min_stock = models.DecimalField(
        "Stock mínimo", max_digits=12, decimal_places=2, null=True, blank=True
    )
    max_stock = models.DecimalField(
        "Stock máximo", max_digits=12, decimal_places=2, null=True, blank=True
    )
    initial_stock = models.DecimalField(
        "Stock inicial", max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    initial_count_date = models.DateField(
        "Fecha conteo inicial", null=True, blank=True
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("store", "product")
        ordering = ["store__code", "product__sku"]
        verbose_name = "Existencia en tienda"
        verbose_name_plural = "Existencias en tienda"

    @property
    def status(self) -> str:
        if self.quantity <= 0:
            return "out_of_stock"
        if self.min_stock is not None and self.quantity <= self.min_stock:
            return "low_stock"
        return "ok"

    def __str__(self):
        return f"{self.store.code} - {self.product.sku}: {self.quantity}"


class InventoryMovement(models.Model):
    class MovementType(models.TextChoices):
        PURCHASE = "purchase", "Compra"
        SALE = "sale", "Venta"
        LOSS = "loss", "Baja"
        ADJUSTMENT_IN = "adjustment_in", "Ajuste positivo"
        ADJUSTMENT_OUT = "adjustment_out", "Ajuste negativo"
        RETURN_IN = "return_in", "Devolución"

    class Source(models.TextChoices):
        EXCEL_IMPORT = "excel_import", "Importación Excel"
        POS = "pos", "POS"
        MANUAL = "manual", "Manual"

    store = models.ForeignKey(
        "stores.Store", on_delete=models.PROTECT, related_name="inventory_movements"
    )
    product = models.ForeignKey(
        "products.Product", on_delete=models.PROTECT, related_name="inventory_movements"
    )
    movement_type = models.CharField(max_length=20, choices=MovementType.choices)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit_amount = models.DecimalField(
        "Precio o costo unitario (USD)",
        max_digits=12,
        decimal_places=4,
        default=Decimal("0.0000"),
    )
    total_amount = models.DecimalField(
        "Valor total (USD)",
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    source = models.CharField(
        max_length=20, choices=Source.choices, default=Source.MANUAL
    )
    external_key = models.CharField(
        max_length=128, unique=True, null=True, blank=True
    )
    movement_date = models.DateField(db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="inventory_movements",
    )
    reason = models.CharField(max_length=255, blank=True, default="")
    reference_code = models.CharField(max_length=100, blank=True, default="")
    sale = models.ForeignKey(
        "sales.Sale",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="inventory_movements",
    )

    class Meta:
        ordering = ["-movement_date", "-id"]
        verbose_name = "Movimiento de inventario"
        verbose_name_plural = "Movimientos de inventario"

    @property
    def signed_quantity(self) -> Decimal:
        if self.movement_type in (
            self.MovementType.PURCHASE,
            self.MovementType.ADJUSTMENT_IN,
            self.MovementType.RETURN_IN,
        ):
            return self.quantity
        return -self.quantity


class StockoutRecord(models.Model):
    class Source(models.TextChoices):
        EXCEL_IMPORT = "excel_import", "Importación Excel"
        MANUAL = "manual", "Manual"
        POS = "pos", "POS"

    store = models.ForeignKey(
        "stores.Store", on_delete=models.CASCADE, related_name="stockout_records"
    )
    product = models.ForeignKey(
        "products.Product", on_delete=models.CASCADE, related_name="stockout_records"
    )
    date = models.DateField(db_index=True)
    note = models.CharField(max_length=255, blank=True, default="")
    source = models.CharField(
        max_length=20, choices=Source.choices, default=Source.MANUAL
    )
    external_key = models.CharField(
        max_length=128, unique=True, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]
        verbose_name = "Registro de agotamiento"
        verbose_name_plural = "Registros de agotamiento"
