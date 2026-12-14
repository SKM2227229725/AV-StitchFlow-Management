
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()

router.register("customers", views.CustomerViewSet, basename="customer")
router.register("orders", views.OrderViewSet, basename="order")
router.register("conversations", views.ConversationViewSet, basename="conversation")

urlpatterns = [
    path("auth/login/", views.login),
    path("auth/logout/", views.logout),
    path("me/", views.me),
    path("dashboard/", views.dashboard),

    path("track/<str:token>/", views.TrackView.as_view()),

    path("whatsapp/status/", views.wa_status),
    path("whatsapp/connect/", views.wa_connect),
    path("whatsapp/disconnect/", views.wa_disconnect),
    path("whatsapp/incoming/", views.wa_incoming),

    # Contact Form API
    path("contact/", views.contact),

    path("", include(router.urls)),
]
