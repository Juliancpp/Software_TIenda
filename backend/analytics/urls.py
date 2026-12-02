from django.urls import path
from analytics.views import DashboardAnalyticsView, DemandForecastView

urlpatterns = [
    path("dashboard/", DashboardAnalyticsView.as_view(), name="analytics-dashboard"),
    path("demand/", DemandForecastView.as_view(), name="analytics-demand"),
]
