from rest_framework import serializers
from stores.models import Store, SystemSettings


class StoreSerializer(serializers.ModelSerializer):
    class Meta:
        model = Store
        fields = [
            "id",
            "code",
            "name",
            "neighborhood",
            "address",
            "schedule",
            "closed_days",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]


class SystemSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = SystemSettings
        fields = [
            "app_name",
            "tagline",
            "primary_color",
            "logo_url",
            "allow_negative_stock",
            "max_cashier_discount_pct",
            "receipt_footer_note",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]
