from rest_framework import generics, serializers
from accounts.permissions import IsStoreAdminOrSuperAdmin, resolve_authorized_store_ids
from audit.models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", default="Sistema", read_only=True)
    store_code = serializers.CharField(source="store.code", default="", read_only=True)
    action_display = serializers.CharField(source="get_action_display", read_only=True)

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "username",
            "store_code",
            "action",
            "action_display",
            "entity_type",
            "entity_id",
            "description",
            "previous_data",
            "new_data",
            "created_at",
        ]


class AuditLogListView(generics.ListAPIView):
    serializer_class = AuditLogSerializer
    permission_classes = [IsStoreAdminOrSuperAdmin]

    def get_queryset(self):
        qs = AuditLog.objects.select_related("user", "store").all()
        store_id = self.request.query_params.get("store_id")
        if store_id and store_id != "all":
            ids = resolve_authorized_store_ids(self.request.user, store_id)
            qs = qs.filter(store_id__in=ids)
        elif not self.request.user.is_superadmin:
            ids = resolve_authorized_store_ids(self.request.user, None)
            qs = qs.filter(store_id__in=ids)
        action = self.request.query_params.get("action")
        if action:
            qs = qs.filter(action=action)
        return qs
