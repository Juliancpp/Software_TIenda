from decimal import Decimal, InvalidOperation
from django.db import transaction
from django.utils import timezone
from rest_framework import generics, serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import resolve_authorized_store_ids
from audit.models import log_audit
from cash_register.models import CashMovement, CashRegisterSession
from stores.models import Store


class CashMovementSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.username", read_only=True)
    movement_type_display = serializers.CharField(
        source="get_movement_type_display", read_only=True
    )

    class Meta:
        model = CashMovement
        fields = [
            "id",
            "movement_type",
            "movement_type_display",
            "amount",
            "reason",
            "created_by_name",
            "created_at",
        ]


class CashRegisterSessionSerializer(serializers.ModelSerializer):
    store_code = serializers.CharField(source="store.code", read_only=True)
    store_name = serializers.CharField(source="store.name", read_only=True)
    opened_by_name = serializers.CharField(source="opened_by.username", read_only=True)
    closed_by_name = serializers.CharField(
        source="closed_by.username", default="", read_only=True
    )
    movements = CashMovementSerializer(many=True, read_only=True)
    summary = serializers.SerializerMethodField()

    class Meta:
        model = CashRegisterSession
        fields = [
            "id",
            "store",
            "store_code",
            "store_name",
            "opened_by",
            "opened_by_name",
            "closed_by",
            "closed_by_name",
            "opened_at",
            "closed_at",
            "status",
            "opening_amount",
            "expected_cash",
            "counted_cash",
            "difference",
            "opening_notes",
            "closing_notes",
            "movements",
            "summary",
        ]

    def get_summary(self, obj):
        return obj.compute_summary()


class CurrentCashSessionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        store_ids = resolve_authorized_store_ids(
            request.user, request.query_params.get("store_id")
        )
        session = (
            CashRegisterSession.objects.select_related("store", "opened_by", "closed_by")
            .prefetch_related("movements__created_by")
            .filter(store_id=store_ids[0], status=CashRegisterSession.Status.OPEN)
            .first()
        )
        if not session:
            return Response({"open_session": None})
        return Response({"open_session": CashRegisterSessionSerializer(session).data})


class CashSessionListView(generics.ListAPIView):
    serializer_class = CashRegisterSessionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        store_ids = resolve_authorized_store_ids(
            self.request.user, self.request.query_params.get("store_id")
        )
        qs = (
            CashRegisterSession.objects.select_related("store", "opened_by", "closed_by")
            .prefetch_related("movements__created_by")
            .filter(store_id__in=store_ids)
        )
        if self.request.user.is_cashier:
            qs = qs.filter(opened_by=self.request.user)
        return qs


class OpenCashSessionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        store_ids = resolve_authorized_store_ids(
            request.user, request.data.get("store_id")
        )
        store = generics.get_object_or_404(Store, pk=store_ids[0])
        try:
            opening_amount = Decimal(str(request.data.get("opening_amount", "0.00")))
        except (InvalidOperation, ValueError):
            return Response(
                {"detail": "Monto inicial inválido."}, status=status.HTTP_400_BAD_REQUEST
            )
        if opening_amount < 0:
            return Response(
                {"detail": "El monto inicial no puede ser negativo."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        notes = str(request.data.get("opening_notes", "")).strip()

        with transaction.atomic():
            existing = CashRegisterSession.objects.select_for_update().filter(
                store=store, status=CashRegisterSession.Status.OPEN
            ).first()
            if existing:
                return Response(
                    {"detail": f"Ya existe una caja abierta en {store.code} (#{existing.id})."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            session = CashRegisterSession.objects.create(
                store=store,
                opened_by=request.user,
                opening_amount=opening_amount,
                opening_notes=notes,
            )
            log_audit(
                user=request.user,
                store=store,
                action="cash_open",
                entity_type="CashRegisterSession",
                entity_id=str(session.id),
                description=f"Apertura de caja #{session.id} en {store.code} con ${opening_amount}",
            )
        return Response(
            CashRegisterSessionSerializer(session).data,
            status=status.HTTP_201_CREATED,
        )


class CashMovementCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        session = generics.get_object_or_404(CashRegisterSession, pk=pk)
        resolve_authorized_store_ids(request.user, session.store_id)
        if session.status != CashRegisterSession.Status.OPEN:
            return Response(
                {"detail": "La caja ya está cerrada."}, status=status.HTTP_400_BAD_REQUEST
            )
        mov_type = request.data.get("movement_type")
        if mov_type not in (
            CashMovement.MovementType.CASH_IN,
            CashMovement.MovementType.CASH_OUT,
        ):
            return Response({"detail": "Tipo inválido."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            amount = Decimal(str(request.data.get("amount", "0")))
        except (InvalidOperation, ValueError):
            return Response({"detail": "Monto inválido."}, status=status.HTTP_400_BAD_REQUEST)
        reason = str(request.data.get("reason", "")).strip()
        if amount <= 0 or not reason:
            return Response(
                {"detail": "Monto (>0) y motivo son obligatorios."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        mov = CashMovement.objects.create(
            session=session,
            movement_type=mov_type,
            amount=amount,
            reason=reason,
            created_by=request.user,
        )
        return Response(CashMovementSerializer(mov).data, status=status.HTTP_201_CREATED)


class CloseCashSessionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        with transaction.atomic():
            session = generics.get_object_or_404(
                CashRegisterSession.objects.select_for_update(), pk=pk
            )
            resolve_authorized_store_ids(request.user, session.store_id)
            if session.status != CashRegisterSession.Status.OPEN:
                return Response(
                    {"detail": "Esta sesión de caja ya fue cerrada y no puede modificarse."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                counted_cash = Decimal(str(request.data.get("counted_cash", "")))
            except (InvalidOperation, ValueError):
                return Response(
                    {"detail": "El efectivo contado es obligatorio y debe ser numérico."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if counted_cash < 0:
                return Response(
                    {"detail": "El efectivo contado no puede ser negativo."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            summary = session.compute_summary()
            expected = summary["expected_cash"]
            difference = counted_cash - expected

            session.status = CashRegisterSession.Status.CLOSED
            session.closed_by = request.user
            session.closed_at = timezone.now()
            session.expected_cash = expected
            session.counted_cash = counted_cash
            session.difference = difference
            session.closing_notes = str(request.data.get("closing_notes", "")).strip()
            session.save()

            log_audit(
                user=request.user,
                store=session.store,
                action="cash_close",
                entity_type="CashRegisterSession",
                entity_id=str(session.id),
                description=(
                    f"Cierre de caja #{session.id} en {session.store.code}: "
                    f"esperado=${expected}, contado=${counted_cash}, diferencia=${difference}"
                ),
                new_data={
                    "expected_cash": str(expected),
                    "counted_cash": str(counted_cash),
                    "difference": str(difference),
                },
            )
        return Response(CashRegisterSessionSerializer(session).data)
