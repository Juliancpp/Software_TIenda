from rest_framework import generics
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsSuperAdmin
from audit.models import log_audit
from stores.models import Store, SystemSettings
from stores.serializers import StoreSerializer, SystemSettingsSerializer


class StoreListCreateView(generics.ListCreateAPIView):
    serializer_class = StoreSerializer
    pagination_class = None

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsSuperAdmin()]
        return [IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        if user.is_superadmin:
            return Store.objects.all()
        return user.assigned_stores.filter(is_active=True)


class StoreDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = StoreSerializer

    def get_permissions(self):
        if self.request.method in ("PUT", "PATCH"):
            return [IsSuperAdmin()]
        return [IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        if user.is_superadmin:
            return Store.objects.all()
        return user.assigned_stores.filter(is_active=True)


class SystemSettingsView(APIView):
    def get_permissions(self):
        if self.request.method in ("PUT", "PATCH"):
            return [IsSuperAdmin()]
        return [IsAuthenticated()]

    def get(self, request):
        obj = SystemSettings.get_solo()
        return Response(SystemSettingsSerializer(obj).data)

    def patch(self, request):
        obj = SystemSettings.get_solo()
        prev = SystemSettingsSerializer(obj).data
        serializer = SystemSettingsSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save(updated_by=request.user)
        log_audit(
            user=request.user,
            action="settings_change",
            entity_type="SystemSettings",
            entity_id="1",
            description="Actualización de configuración general",
            previous_data=prev,
            new_data=serializer.data,
        )
        return Response(serializer.data)
