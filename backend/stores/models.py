from decimal import Decimal
from django.conf import settings
from django.db import models


class Store(models.Model):
    code = models.CharField("Código", max_length=20, unique=True)
    name = models.CharField("Nombre comercial", max_length=150)
    neighborhood = models.CharField("Barrio / Sector", max_length=150, blank=True, default="")
    address = models.CharField("Dirección", max_length=255, blank=True, default="")
    schedule = models.CharField("Horario", max_length=100, blank=True, default="")
    closed_days = models.CharField("Días cerrados", max_length=100, blank=True, default="")
    is_active = models.BooleanField("Activa", default=True)
    created_at = models.DateTimeField("Fecha de creación", auto_now_add=True)
    updated_at = models.DateTimeField("Fecha de actualización", auto_now=True)

    class Meta:
        ordering = ["code"]
        verbose_name = "Tienda"
        verbose_name_plural = "Tiendas"

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        if self.name:
            self.name = self.name.strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.code} - {self.name}"


class SystemSettings(models.Model):
    """Configuración centralizada de marca y reglas operativas globales."""

    app_name = models.CharField("Nombre de marca", max_length=100, default="POS Manager")
    tagline = models.CharField(
        "Subtítulo", max_length=150, default="Gestión comercial y punto de venta"
    )
    primary_color = models.CharField("Color primario (HEX)", max_length=20, default="#10b981")
    logo_url = models.CharField("URL del logotipo", max_length=255, blank=True, default="")
    allow_negative_stock = models.BooleanField("Permitir stock negativo", default=False)
    max_cashier_discount_pct = models.DecimalField(
        "Descuento máximo de cajero (%)",
        max_digits=5,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    receipt_footer_note = models.CharField(
        "Nota en comprobante no fiscal",
        max_length=255,
        default="Comprobante interno no válido como factura electrónica SRI.",
    )
    updated_at = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="settings_updates",
    )

    class Meta:
        verbose_name = "Configuración del sistema"
        verbose_name_plural = "Configuración del sistema"

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return self.app_name
