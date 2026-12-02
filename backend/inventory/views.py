from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from io import BytesIO

import openpyxl
from django.db import transaction
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import generics, serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsStoreAdminOrSuperAdmin, resolve_authorized_store_ids
from audit.models import log_audit
from inventory.models import InventoryMovement, StoreStock
from products.models import Product
from stores.models import Store, SystemSettings


class StoreStockSerializer(serializers.ModelSerializer):
    store_code = serializers.CharField(source="store.code", read_only=True)
    store_name = serializers.CharField(source="store.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    category_name = serializers.CharField(source="product.category.name", read_only=True)
    unit = serializers.CharField(source="product.unit", read_only=True)
    cost_price = serializers.DecimalField(
        source="product.cost_price", max_digits=12, decimal_places=4, read_only=True
    )
    sale_price = serializers.SerializerMethodField()
    inventory_value = serializers.SerializerMethodField()
    status = serializers.CharField(read_only=True)

    class Meta:
        model = StoreStock
        fields = [
            "id",
            "store",
            "store_code",
            "store_name",
            "product",
            "product_sku",
            "product_name",
            "category_name",
            "unit",
            "quantity",
            "min_stock",
            "max_stock",
            "initial_stock",
            "initial_count_date",
            "cost_price",
            "sale_price",
            "inventory_value",
            "status",
            "updated_at",
        ]

    def get_sale_price(self, obj):
        return obj.product.get_effective_sale_price(obj.store_id)

    def get_inventory_value(self, obj):
        return (obj.quantity * obj.product.cost_price).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )


class InventoryMovementSerializer(serializers.ModelSerializer):
    store_code = serializers.CharField(source="store.code", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    movement_type_display = serializers.CharField(
        source="get_movement_type_display", read_only=True
    )
    source_display = serializers.CharField(source="get_source_display", read_only=True)
    username = serializers.CharField(
        source="user.username", default="Sistema", read_only=True
    )

    class Meta:
        model = InventoryMovement
        fields = [
            "id",
            "store",
            "store_code",
            "product",
            "product_sku",
            "product_name",
            "movement_type",
            "movement_type_display",
            "quantity",
            "unit_amount",
            "total_amount",
            "source",
            "source_display",
            "movement_date",
            "username",
            "reason",
            "reference_code",
            "created_at",
        ]


class StoreStockListView(generics.ListAPIView):
    serializer_class = StoreStockSerializer
    permission_classes = [IsStoreAdminOrSuperAdmin]
    pagination_class = None

    def get_queryset(self):
        store_ids = resolve_authorized_store_ids(
            self.request.user, self.request.query_params.get("store_id")
        )
        qs = StoreStock.objects.select_related(
            "store", "product", "product__category"
        ).filter(store_id__in=store_ids)
        status_filter = self.request.query_params.get("status")
        if status_filter == "out_of_stock":
            qs = qs.filter(quantity__lte=0)
        return qs


class StoreStockThresholdView(APIView):
    permission_classes = [IsStoreAdminOrSuperAdmin]

    def patch(self, request, pk):
        stock = generics.get_object_or_404(StoreStock, pk=pk)
        resolve_authorized_store_ids(request.user, stock.store_id)
        min_stock = request.data.get("min_stock")
        max_stock = request.data.get("max_stock")
        if min_stock is not None:
            stock.min_stock = Decimal(str(min_stock)) if min_stock != "" else None
        if max_stock is not None:
            stock.max_stock = Decimal(str(max_stock)) if max_stock != "" else None
        stock.save(update_fields=["min_stock", "max_stock", "updated_at"])
        return Response(StoreStockSerializer(stock).data)


class RegisterPurchaseView(APIView):
    permission_classes = [IsStoreAdminOrSuperAdmin]

    def post(self, request):
        store_ids = resolve_authorized_store_ids(
            request.user, request.data.get("store_id")
        )
        store = generics.get_object_or_404(Store, pk=store_ids[0])
        product = generics.get_object_or_404(Product, pk=request.data.get("product_id"))
        try:
            qty = Decimal(str(request.data.get("quantity", "0")))
            raw_cost = request.data.get("unit_cost")
            unit_cost = (
                Decimal(str(raw_cost))
                if raw_cost not in (None, "")
                else product.cost_price
            )
        except (InvalidOperation, ValueError):
            return Response(
                {"detail": "Cantidad o costo inválido."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if qty <= 0 or unit_cost < 0:
            return Response(
                {"detail": "La cantidad debe ser mayor a 0 y el costo no puede ser negativo."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reference_code = str(request.data.get("reference_code", "")).strip()
        reason = str(request.data.get("reason", "Compra a proveedor")).strip()

        with transaction.atomic():
            stock, _ = StoreStock.objects.select_for_update().get_or_create(
                store=store, product=product, defaults={"quantity": Decimal("0.00")}
            )
            stock.quantity += qty
            stock.save(update_fields=["quantity", "updated_at"])

            total = (qty * unit_cost).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            mov = InventoryMovement.objects.create(
                store=store,
                product=product,
                movement_type=InventoryMovement.MovementType.PURCHASE,
                quantity=qty,
                unit_amount=unit_cost,
                total_amount=total,
                source=InventoryMovement.Source.MANUAL,
                movement_date=timezone.localdate(),
                user=request.user,
                reason=reason,
                reference_code=reference_code,
            )
            log_audit(
                user=request.user,
                store=store,
                action="inventory_adjustment",
                entity_type="InventoryMovement",
                entity_id=str(mov.id),
                description=f"Compra registrada: +{qty} {product.sku} en {store.code} (${total})",
            )
        return Response(InventoryMovementSerializer(mov).data, status=status.HTTP_201_CREATED)


class RegisterAdjustmentView(APIView):
    permission_classes = [IsStoreAdminOrSuperAdmin]

    def post(self, request):
        store_ids = resolve_authorized_store_ids(
            request.user, request.data.get("store_id")
        )
        store = generics.get_object_or_404(Store, pk=store_ids[0])
        product = generics.get_object_or_404(Product, pk=request.data.get("product_id"))
        mov_type = request.data.get("movement_type")
        if mov_type not in (
            InventoryMovement.MovementType.ADJUSTMENT_IN,
            InventoryMovement.MovementType.ADJUSTMENT_OUT,
            InventoryMovement.MovementType.LOSS,
        ):
            return Response(
                {"detail": "Tipo de ajuste inválido."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            qty = Decimal(str(request.data.get("quantity", "0")))
        except (InvalidOperation, ValueError):
            return Response({"detail": "Cantidad inválida."}, status=status.HTTP_400_BAD_REQUEST)

        reason = str(request.data.get("reason", "")).strip()
        if qty <= 0 or not reason:
            return Response(
                {"detail": "La cantidad (>0) y el motivo son obligatorios."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        settings_obj = SystemSettings.get_solo()
        with transaction.atomic():
            stock, _ = StoreStock.objects.select_for_update().get_or_create(
                store=store, product=product, defaults={"quantity": Decimal("0.00")}
            )
            if mov_type == InventoryMovement.MovementType.ADJUSTMENT_IN:
                stock.quantity += qty
            else:
                if not settings_obj.allow_negative_stock and stock.quantity - qty < 0:
                    return Response(
                        {"detail": f"Stock insuficiente en {store.code} (actual: {stock.quantity})."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                stock.quantity -= qty
            stock.save(update_fields=["quantity", "updated_at"])

            total = (qty * product.cost_price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            mov = InventoryMovement.objects.create(
                store=store,
                product=product,
                movement_type=mov_type,
                quantity=qty,
                unit_amount=product.cost_price,
                total_amount=total,
                source=InventoryMovement.Source.MANUAL,
                movement_date=timezone.localdate(),
                user=request.user,
                reason=reason,
            )
            log_audit(
                user=request.user,
                store=store,
                action="inventory_adjustment",
                entity_type="InventoryMovement",
                entity_id=str(mov.id),
                description=f"{mov.get_movement_type_display()}: {qty} {product.sku} en {store.code}. Motivo: {reason}",
            )
        return Response(InventoryMovementSerializer(mov).data, status=status.HTTP_201_CREATED)


class InventoryMovementListView(generics.ListAPIView):
    serializer_class = InventoryMovementSerializer
    permission_classes = [IsStoreAdminOrSuperAdmin]

    def get_queryset(self):
        store_ids = resolve_authorized_store_ids(
            self.request.user, self.request.query_params.get("store_id")
        )
        qs = InventoryMovement.objects.select_related(
            "store", "product", "user"
        ).filter(store_id__in=store_ids)
        product_id = self.request.query_params.get("product_id")
        if product_id:
            qs = qs.filter(product_id=product_id)
        mov_type = self.request.query_params.get("movement_type")
        if mov_type:
            qs = qs.filter(movement_type=mov_type)
        return qs


class ExportInventoryExcelView(APIView):
    permission_classes = [IsStoreAdminOrSuperAdmin]

    def get(self, request):
        store_ids = resolve_authorized_store_ids(
            request.user, request.query_params.get("store_id")
        )
        stocks = StoreStock.objects.select_related(
            "store", "product", "product__category"
        ).filter(store_id__in=store_ids)

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Inventario"
        ws.append(
            [
                "Tienda",
                "SKU",
                "Producto",
                "Categoría",
                "Unidad",
                "Stock Actual",
                "Stock Mínimo",
                "Costo Unitario (USD)",
                "Valor Inventario (USD)",
                "Estado",
            ]
        )
        for s in stocks:
            val = (s.quantity * s.product.cost_price).quantize(Decimal("0.01"))
            ws.append(
                [
                    s.store.code,
                    s.product.sku,
                    s.product.name,
                    s.product.category.name,
                    s.product.unit,
                    float(s.quantity),
                    float(s.min_stock) if s.min_stock is not None else None,
                    float(s.product.cost_price),
                    float(val),
                    s.status,
                ]
            )
        buf = BytesIO()
        wb.save(buf)
        buf.seek(0)
        resp = HttpResponse(
            buf.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        resp["Content-Disposition"] = 'attachment; filename="inventario_pos_manager.xlsx"'
        return resp
