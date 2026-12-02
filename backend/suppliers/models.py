from django.db import models


class Supplier(models.Model):
    code = models.CharField("Código", max_length=20, unique=True)
    name = models.CharField("Nombre", max_length=150)
    contact_name = models.CharField("Contacto", max_length=120, blank=True, default="")
    phone = models.CharField("Teléfono", max_length=40, blank=True, default="")
    visit_days = models.CharField("Frecuencia de visitas", max_length=120, blank=True, default="")
    delivery_days = models.PositiveIntegerField("Tiempo de entrega (días)", default=1)
    payment_terms = models.CharField("Condición de pago", max_length=80, blank=True, default="")
    is_active = models.BooleanField("Activo", default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["code"]
        verbose_name = "Proveedor"
        verbose_name_plural = "Proveedores"

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        if self.name:
            self.name = self.name.strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.code} - {self.name}"
