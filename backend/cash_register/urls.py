from django.urls import path
from cash_register.views import (
    CashMovementCreateView,
    CashSessionListView,
    CloseCashSessionView,
    CurrentCashSessionView,
    OpenCashSessionView,
)

urlpatterns = [
    path("current/", CurrentCashSessionView.as_view(), name="cash-current"),
    path("sessions/", CashSessionListView.as_view(), name="cash-sessions"),
    path("open/", OpenCashSessionView.as_view(), name="cash-open"),
    path("sessions/<int:pk>/movements/", CashMovementCreateView.as_view(), name="cash-movement"),
    path("sessions/<int:pk>/close/", CloseCashSessionView.as_view(), name="cash-close"),
]
