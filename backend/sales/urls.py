from django.urls import path
from sales.views import (
    CreatePosSaleView,
    ExportSalesExcelView,
    SaleDetailView,
    SaleListView,
    SaleVoidOrReturnView,
)

urlpatterns = [
    path("pos/", CreatePosSaleView.as_view(), name="sales-pos-create"),
    path("export/", ExportSalesExcelView.as_view(), name="sales-export"),
    path("", SaleListView.as_view(), name="sales-list"),
    path("<int:pk>/", SaleDetailView.as_view(), name="sales-detail"),
    path(
        "<int:pk>/void/",
        SaleVoidOrReturnView.as_view(),
        {"action_type": "void"},
        name="sales-void",
    ),
    path(
        "<int:pk>/return/",
        SaleVoidOrReturnView.as_view(),
        {"action_type": "return"},
        name="sales-return",
    ),
]
