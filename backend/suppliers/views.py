from rest_framework import generics
from accounts.permissions import IsStoreAdminOrSuperAdmin
from suppliers.models import Supplier
from suppliers.serializers import SupplierSerializer


class SupplierListCreateView(generics.ListCreateAPIView):
    serializer_class = SupplierSerializer
    permission_classes = [IsStoreAdminOrSuperAdmin]
    pagination_class = None

    def get_queryset(self):
        qs = Supplier.objects.prefetch_related("products").all()
        active = self.request.query_params.get("active")
        if active == "true":
            qs = qs.filter(is_active=True)
        return qs


class SupplierDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = SupplierSerializer
    permission_classes = [IsStoreAdminOrSuperAdmin]
    queryset = Supplier.objects.prefetch_related("products").all()
