from django.urls import path
from inventory.views import (
    ExportInventoryExcelView,
    InventoryMovementListView,
    RegisterAdjustmentView,
    RegisterPurchaseView,
    StoreStockListView,
    StoreStockThresholdView,
)

urlpatterns = [
    path("stock/", StoreStockListView.as_view(), name="inventory-stock"),
    path("stock/<int:pk>/thresholds/", StoreStockThresholdView.as_view(), name="inventory-thresholds"),
    path("purchases/", RegisterPurchaseView.as_view(), name="inventory-purchase"),
    path("adjustments/", RegisterAdjustmentView.as_view(), name="inventory-adjustment"),
    path("movements/", InventoryMovementListView.as_view(), name="inventory-movements"),
    path("export/", ExportInventoryExcelView.as_view(), name="inventory-export"),
]
