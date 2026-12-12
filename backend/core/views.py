import hmac, secrets
from django.conf import settings
from django.contrib.auth import authenticate
from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import mixins, permissions, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action, api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from . import notify, whatsapp
from .permissions import IsShopMember  # noqa
from .inbox import handle_incoming, send_logged
from .models import (Conversation, Customer, Notification, Order, OrderItem, StatusHistory, hash_token, normalize_mobile)
from .serializers import (ConversationSerializer, CustomerSerializer, MessageSerializer, OrderCreateSerializer,
                          OrderListSerializer, OrderSerializer, PhotoSerializer)


def shop_of(request):
    return request.user.membership.shop


class LoginThrottle(ScopedRateThrottle):
    scope_attr = "throttle_scope"

    def allow_request(self, request, view):
        view.throttle_scope = "login"
        return super().allow_request(request, view)


def err(msg, code="INVALID_INPUT", http=400):
    return Response({"detail": msg, "code": code}, status=http)


@api_view(["POST"])
@authentication_classes([])
@permission_classes([permissions.AllowAny])
@throttle_classes([LoginThrottle])
def login(request):
    user = authenticate(username=request.data.get("username", ""), password=request.data.get("password", ""))
    if not user or not hasattr(user, "membership"):
        return err("Wrong username or password.", "AUTHENTICATION_REQUIRED", 401)
    token, _ = Token.objects.get_or_create(user=user)
    shop = user.membership.shop
    return Response({"token": token.key, "shop": {"id": shop.id, "name": shop.name}})


@api_view(["POST"])
def logout(request):
    Token.objects.filter(user=request.user).delete()
    return Response({"ok": True})


@api_view(["GET"])
def me(request):
    s = shop_of(request)
    return Response({"username": request.user.username, "shop": {"id": s.id, "name": s.name, "phone": s.phone}})


@api_view(["GET"])
def dashboard(request):
    shop = shop_of(request)
    qs = Order.objects.filter(shop=shop)
    c = {r["status"]: r["n"] for r in qs.values("status").annotate(n=Count("id"))}
    return Response({
        "total": qs.count(), "new": c.get(Order.RECEIVED, 0),
        "in_progress": c.get(Order.CUTTING, 0) + c.get(Order.STITCHING, 0),
        "ready": c.get(Order.READY, 0), "delivered": c.get(Order.DELIVERED, 0),
        "needs_attention": Conversation.objects.filter(shop=shop, needs_attention=True).count(),
        "recent": OrderListSerializer(qs.select_related("customer")[:5], many=True).data,
    })


class CustomerViewSet(viewsets.ModelViewSet):
    serializer_class = CustomerSerializer
    http_method_names = ["get", "post", "patch", "head", "options"]  # history is never hard-deleted

    def get_queryset(self):
        qs = Customer.objects.filter(shop=shop_of(self.request)).annotate(orders_count=Count("orders"))
        q = self.request.query_params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(mobile__contains="".join(ch for ch in q if ch.isdigit()) or "\0"))
        return qs

    def create(self, request, *a, **kw):
        s = self.get_serializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        obj, created = Customer.objects.get_or_create(
            shop=shop_of(request), mobile=d["mobile"], defaults={"name": d["name"], "address": d.get("address", "")})
        return Response(self.get_serializer(obj).data, status=201 if created else 200)

    def perform_update(self, s):
        m = s.validated_data.get("mobile")
        if m and Customer.objects.filter(shop=shop_of(self.request), mobile=m).exclude(pk=s.instance.pk).exists():
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"mobile": "Another customer already has this number."})
        s.save()


class OrderViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    def get_queryset(self):
        qs = Order.objects.filter(shop=shop_of(self.request)).select_related("customer")
        p = self.request.query_params
        if p.get("status") in Order.STATUSES:
            qs = qs.filter(status=p["status"])
        if p.get("q"):
            qs = qs.filter(Q(number__icontains=p["q"]) | Q(customer__name__icontains=p["q"]) | Q(customer__mobile__contains=p["q"].lstrip("+")))
        return qs.prefetch_related("items", "history", "notifications") if self.action == "retrieve" else qs

    def get_serializer_class(self):
        return OrderSerializer if self.action == "retrieve" else OrderListSerializer

    def create(self, request):
        s = OrderCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d, shop = s.validated_data, shop_of(request)
        from .models import Shop
        with transaction.atomic():
            customer, _ = Customer.objects.get_or_create(
                shop=shop, mobile=d["mobile"], defaults={"name": d["customer_name"], "address": d["address"]})
            if d["address"] and not customer.address:
                customer.address = d["address"]
                customer.save(update_fields=["address"])
            locked = Shop.objects.select_for_update().get(pk=shop.pk)
            locked.order_counter += 1
            locked.save(update_fields=["order_counter"])
            token = secrets.token_urlsafe(32)
            from django.utils import timezone
            order = Order.objects.create(
                shop=shop, customer=customer, number=f"{shop.code}-{timezone.localdate().year}-{locked.order_counter:04d}",
                expected_delivery=d["expected_delivery"], token_hash=hash_token(token), created_by=request.user)
            for it in d["items"]:
                OrderItem.objects.create(order=order, **it)
            StatusHistory.objects.create(order=order, status=Order.RECEIVED, changed_by=request.user, note="Order created")
            transaction.on_commit(lambda: notify.notify_received(order.id, token))
        data = OrderSerializer(order).data
        data["tracking_url"] = notify.tracking_url(token)
        return Response(data, status=201)

    @action(detail=True, methods=["post"])
    def set_status(self, request, pk=None):
        order = self.get_object()
        new = request.data.get("status")
        if new not in Order.STATUSES:
            return err("Unknown status.")
        with transaction.atomic():
            order = Order.objects.select_for_update().get(pk=order.pk)
            if order.status == new:
                return err("Order already has this status.", "RESOURCE_ALREADY_PROCESSED")
            order.status = new
            order.save(update_fields=["status"])
            StatusHistory.objects.create(order=order, status=new, changed_by=request.user)
            if new == Order.READY:
                transaction.on_commit(lambda: notify.notify_ready(order.id))
        return Response(OrderSerializer(self.get_object()).data)

    @action(detail=True, methods=["post"])
    def regenerate_tracking(self, request, pk=None):
        order = self.get_object()
        token = secrets.token_urlsafe(32)
        Order.objects.filter(pk=order.pk).update(token_hash=hash_token(token))  # old link stops working
        return Response({"tracking_url": notify.tracking_url(token)})

    @action(detail=True, methods=["post"], url_path=r"items/(?P<item_id>\d+)/photo", parser_classes=[MultiPartParser])
    def item_photo(self, request, pk=None, item_id=None):
        item = get_object_or_404(OrderItem, pk=item_id, order=self.get_object())
        s = PhotoSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        item.photo = s.validated_data["photo"]
        item.save()
        return Response({"photo": request.build_absolute_uri(item.photo.url)})

    @action(detail=True, methods=["post"], url_path=r"notifications/(?P<nid>\d+)/retry")
    def retry_notification(self, request, pk=None, nid=None):
        n = get_object_or_404(Notification, pk=nid, order=self.get_object())
        if n.status != Notification.FAILED:
            return err("Only failed messages can be retried.", "RESOURCE_ALREADY_PROCESSED")
        return Response({"status": notify.retry(n).status})


class TrackView(APIView):
    """Public: no login. Exposes only customer-visible fields of the one order the token belongs to."""
    authentication_classes, permission_classes = [], [permissions.AllowAny]
    throttle_classes, throttle_scope = [ScopedRateThrottle], "track"

    def get(self, request, token):
        order = Order.objects.select_related("shop").prefetch_related("items", "history").filter(token_hash=hash_token(token)).first()
        if not order:
            return err("Tracking link not found.", "RESOURCE_NOT_FOUND", 404)
        last = order.history.last()
        return Response({
            "order_number": order.number, "shop_name": order.shop.name, "shop_phone": order.shop.phone,
            "expected_delivery": order.expected_delivery, "status": order.status, "status_label": Order.LABELS[order.status],
            "latest_update": {"text": Order.LABELS[last.status], "at": last.at} if last else None,
            "items": [{"garment_type": i.garment_type, "quantity": i.quantity, "colour": i.colour, "design": i.design}
                      for i in order.items.all()],
        })


class ConversationViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = ConversationSerializer

    def get_queryset(self):
        return Conversation.objects.filter(shop=shop_of(self.request)).select_related("customer")

    @action(detail=True, methods=["get"])
    def messages(self, request, pk=None):
        conv = self.get_object()
        return Response(MessageSerializer(conv.messages.all(), many=True).data)

    @action(detail=True, methods=["post"])
    def reply(self, request, pk=None):
        """Manual reply: switches the chat to HUMAN so AI cannot answer in parallel."""
        text = (request.data.get("text") or "").strip()
        if not text:
            return err("Message is empty.")
        with transaction.atomic():
            conv = Conversation.objects.select_for_update().get(pk=self.get_object().pk)
            conv.mode, conv.needs_attention = Conversation.HUMAN, False
            conv.save(update_fields=["mode", "needs_attention"])
            try:
                send_logged(conv, text, "TAILOR")
            except whatsapp.WhatsAppError as e:
                return err(str(e), "PROVIDER_UNAVAILABLE", 502)
        return Response(ConversationSerializer(conv).data)

    @action(detail=True, methods=["post"])
    def mode(self, request, pk=None):
        mode = request.data.get("mode")
        if mode not in (Conversation.AI, Conversation.HUMAN):
            return err("Mode must be AI or HUMAN.")
        conv = self.get_object()
        conv.mode = mode
        if mode == Conversation.AI:
            conv.needs_attention = False  # AI resumes only on this explicit action
        conv.save(update_fields=["mode", "needs_attention"])
        return Response(ConversationSerializer(conv).data)


def _own_whatsapp(request):
    s = shop_of(request)
    owner = whatsapp.connector_shop()
    return s if owner and owner.pk == s.pk else None


@api_view(["GET"])
def wa_status(request):
    if not _own_whatsapp(request):
        return err("WhatsApp is not set up for this shop.", "PERMISSION_DENIED", 403)
    return Response(whatsapp.status())


@api_view(["POST"])
def wa_connect(request):
    if not _own_whatsapp(request):
        return err("WhatsApp is not set up for this shop.", "PERMISSION_DENIED", 403)
    try:
        return Response(whatsapp.connect(force=bool(request.data.get("force"))))
    except whatsapp.WhatsAppError as e:
        return err(str(e), "PROVIDER_UNAVAILABLE", 502)


@api_view(["POST"])
def wa_disconnect(request):
    if not _own_whatsapp(request):
        return err("WhatsApp is not set up for this shop.", "PERMISSION_DENIED", 403)
    try:
        return Response(whatsapp.disconnect())
    except whatsapp.WhatsAppError as e:
        return err(str(e), "PROVIDER_UNAVAILABLE", 502)


@api_view(["POST"])
@authentication_classes([])
@permission_classes([permissions.AllowAny])
def wa_incoming(request):
    """Called by the Baileys connector only (shared secret)."""
    key = request.headers.get("x-api-key", "")
    if not settings.CONNECTOR_API_KEY or not hmac.compare_digest(key, settings.CONNECTOR_API_KEY):
        return err("Forbidden.", "PERMISSION_DENIED", 403)
    shop = whatsapp.connector_shop()
    text = (request.data.get("text") or "").strip()
    try:
        phone = normalize_mobile("+" + str(request.data.get("from", "")))
    except ValueError:
        return Response({"ok": False})
    if shop and text:
        handle_incoming(shop, phone, text[:2000], request.data.get("id"), bool(request.data.get("from_me")))
    return Response({"ok": True})
