
import hmac
import secrets
from django.core.mail import EmailMessage
from django.core.validators import validate_email

from django.conf import settings
from django.contrib.auth import authenticate
from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import mixins, permissions, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import (
    action,
    api_view,
    authentication_classes,
    permission_classes,
    throttle_classes,
)
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from . import notify, whatsapp
from .permissions import IsShopMember  # noqa
from .inbox import handle_incoming, send_logged
from .permissions import IsWorkspaceAdminOrOwner, resolve_workspace
from .models import (
    Conversation,
    Customer,
    Notification,
    Order,
    OrderItem,
    Shop,
    StatusHistory,
    hash_token,
    normalize_mobile,
)
from .serializers import (
    ConversationSerializer,
    CustomerSerializer,
    MessageSerializer,
    OrderCreateSerializer,
    OrderListSerializer,
    OrderSerializer,
    PhotoSerializer,
)


def shop_of(request):
    return resolve_workspace(request).shop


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
    if not getattr(settings, "LEGACY_TOKEN_AUTH", False):
        return Response({"detail": "Not found."}, status=404)

    user = authenticate(
        username=request.data.get("username", ""),
        password=request.data.get("password", ""),
    )

    membership = (
        user.memberships.select_related("shop")
        .filter(status="ACTIVE")
        .order_by("id")
        .first()
        if user
        else None
    )
    if not user or not membership:
        return err(
            "Wrong username or password.",
            "AUTHENTICATION_REQUIRED",
            401,
        )

    token, _ = Token.objects.get_or_create(user=user)
    shop = membership.shop

    return Response({
        "token": token.key,
        "shop": {
            "id": shop.id,
            "name": shop.name,
        },
    })


@api_view(["POST"])
def logout(request):
    Token.objects.filter(user=request.user).delete()
    return Response({"ok": True})


@api_view(["GET"])
def me(request):
    membership = resolve_workspace(request)
    shop = membership.shop
    memberships = (
        request.user.memberships.select_related("shop")
        .filter(status="ACTIVE")
        .order_by("id")
    )
    email = request.user.email
    if not email and hasattr(request.user, "clerk_identity"):
        email = request.user.clerk_identity.email

    return Response({
        "username": request.user.username,
        "email": email,
        "role": membership.role,
        "whatsapp_enabled": bool(_own_whatsapp(request)),
        "shop": {
            "id": shop.id,
            "name": shop.name,
            "code": shop.code,
            "phone": shop.phone,
        },
        "workspaces": [
            {
                "id": m.shop.id,
                "name": m.shop.name,
                "code": m.shop.code,
                "role": m.role,
            }
            for m in memberships
        ],
    })


@api_view(["GET"])
def dashboard(request):
    shop = shop_of(request)
    qs = Order.objects.filter(shop=shop)

    counts = {
        row["status"]: row["n"]
        for row in qs.values("status").annotate(n=Count("id"))
    }

    return Response({
        "total": qs.count(),
        "new": counts.get(Order.RECEIVED, 0),
        "in_progress": (
            counts.get(Order.CUTTING, 0)
            + counts.get(Order.STITCHING, 0)
        ),
        "ready": counts.get(Order.READY, 0),
        "delivered": counts.get(Order.DELIVERED, 0),
        "needs_attention": Conversation.objects.filter(
            shop=shop,
            needs_attention=True,
        ).count(),
        "recent": OrderListSerializer(
            qs.select_related("customer")[:5],
            many=True,
        ).data,
    })


class CustomerViewSet(viewsets.ModelViewSet):
    serializer_class = CustomerSerializer
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        qs = Customer.objects.filter(
            shop=shop_of(self.request)
        ).annotate(orders_count=Count("orders"))

        query = self.request.query_params.get("q", "").strip()

        if query:
            digits = "".join(ch for ch in query if ch.isdigit())

            qs = qs.filter(
                Q(name__icontains=query)
                | Q(mobile__contains=digits or "\0")
            )

        return qs

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        obj, created = Customer.objects.get_or_create(
            shop=shop_of(request),
            mobile=data["mobile"],
            defaults={
                "name": data["name"],
                "address": data.get("address", ""),
            },
        )

        return Response(
            self.get_serializer(obj).data,
            status=201 if created else 200,
        )

    def perform_update(self, serializer):
        mobile = serializer.validated_data.get("mobile")

        if mobile and Customer.objects.filter(
            shop=shop_of(self.request),
            mobile=mobile,
        ).exclude(pk=serializer.instance.pk).exists():
            from rest_framework.exceptions import ValidationError

            raise ValidationError({
                "mobile": "Another customer already has this number."
            })

        serializer.save()


class OrderViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    def get_queryset(self):
        qs = Order.objects.filter(
            shop=shop_of(self.request)
        ).select_related("customer")

        params = self.request.query_params

        if params.get("status") in Order.STATUSES:
            qs = qs.filter(status=params["status"])

        if params.get("q"):
            query = params["q"]

            qs = qs.filter(
                Q(number__icontains=query)
                | Q(customer__name__icontains=query)
                | Q(customer__mobile__contains=query.lstrip("+"))
            )

        if self.action == "retrieve":
            return qs.prefetch_related(
                "items",
                "history",
                "notifications",
            )

        return qs

    def get_serializer_class(self):
        if self.action == "retrieve":
            return OrderSerializer

        return OrderListSerializer

    def create(self, request):
        serializer = OrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        shop = shop_of(request)

        with transaction.atomic():
            customer, _ = Customer.objects.get_or_create(
                shop=shop,
                mobile=data["mobile"],
                defaults={
                    "name": data["customer_name"],
                    "address": data["address"],
                },
            )

            if data["address"] and not customer.address:
                customer.address = data["address"]
                customer.save(update_fields=["address"])

            locked_shop = Shop.objects.select_for_update().get(
                pk=shop.pk
            )

            locked_shop.order_counter += 1
            locked_shop.save(update_fields=["order_counter"])

            # Generate a secure tracking token.
            token = secrets.token_urlsafe(32)

            order = Order.objects.create(
                shop=shop,
                customer=customer,
                number=(
                    f"{shop.code}-{timezone.localdate().year}-"
                    f"{locked_shop.order_counter:04d}"
                ),
                expected_delivery=data["expected_delivery"],
                token_hash=hash_token(token),

                # Store the original token so future status
                # notifications can reuse the same tracking link.
                tracking_token=token,

                created_by=request.user,
            )

            for item in data["items"]:
                OrderItem.objects.create(
                    order=order,
                    **item,
                )

            StatusHistory.objects.create(
                order=order,
                status=Order.RECEIVED,
                changed_by=request.user,
                note="Order created",
            )

            transaction.on_commit(
                lambda: notify.notify_received(order.id, token)
            )

        response_data = OrderSerializer(order).data
        response_data["tracking_url"] = notify.tracking_url(token)

        return Response(response_data, status=201)

    @action(detail=True, methods=["post"])
    def set_status(self, request, pk=None):
        order = self.get_object()
        new = request.data.get("status")

        if new not in Order.STATUSES:
            return err("Unknown status.")

        with transaction.atomic():
            order = Order.objects.select_for_update().get(
                pk=order.pk
            )

            if order.status == new:
                return err(
                    "Order already has this status.",
                    "RESOURCE_ALREADY_PROCESSED",
                )

            current_index = Order.STATUSES.index(order.status)
            new_index = Order.STATUSES.index(new)

            if new_index <= current_index:
                return err("Order cannot move to an earlier status.")

            order.status = new
            order.save(update_fields=["status"])

            StatusHistory.objects.create(
                order=order,
                status=new,
                changed_by=request.user,
            )

            transaction.on_commit(
                lambda: notify.notify_status(order.id, new)
            )

        return Response(
            OrderSerializer(self.get_object()).data
        )

    @action(detail=True, methods=["post"])
    def regenerate_tracking(self, request, pk=None):
        order = self.get_object()

        # Generate a new token and invalidate the previous link.
        token = secrets.token_urlsafe(32)

        Order.objects.filter(pk=order.pk).update(
            token_hash=hash_token(token),
            tracking_token=token,
        )

        return Response({
            "tracking_url": notify.tracking_url(token)
        })

    @action(
        detail=True,
        methods=["post"],
        url_path=r"items/(?P<item_id>\d+)/photo",
        parser_classes=[MultiPartParser],
    )
    def item_photo(self, request, pk=None, item_id=None):
        item = get_object_or_404(
            OrderItem,
            pk=item_id,
            order=self.get_object(),
        )

        serializer = PhotoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        item.photo = serializer.validated_data["photo"]
        item.save()

        return Response({
            "photo": request.build_absolute_uri(item.photo.url)
        })

    @action(
        detail=True,
        methods=["post"],
        url_path=r"notifications/(?P<nid>\d+)/retry",
    )
    def retry_notification(self, request, pk=None, nid=None):
        notification = get_object_or_404(
            Notification,
            pk=nid,
            order=self.get_object(),
        )

        if notification.status != Notification.FAILED:
            return err(
                "Only failed messages can be retried.",
                "RESOURCE_ALREADY_PROCESSED",
            )

        return Response({
            "status": notify.retry(notification).status
        })


class TrackView(APIView):
    """Public tracking endpoint. Does not require login."""

    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "track"

    def get(self, request, token):
        order = (
            Order.objects.select_related("shop")
            .prefetch_related("items", "history")
            .filter(token_hash=hash_token(token))
            .first()
        )

        if not order:
            return err(
                "Tracking link not found.",
                "RESOURCE_NOT_FOUND",
                404,
            )

        last = order.history.last()

        return Response({
            "order_number": order.number,
            "shop_name": order.shop.name,
            "shop_phone": order.shop.phone,
            "expected_delivery": order.expected_delivery,
            "status": order.status,
            "status_label": Order.LABELS[order.status],
            "latest_update": {
                "text": Order.LABELS[last.status],
                "at": last.at,
            } if last else None,
            "items": [
                {
                    "garment_type": item.garment_type,
                    "quantity": item.quantity,
                    "colour": item.colour,
                    "design": item.design,
                }
                for item in order.items.all()
            ],
        })


class ConversationViewSet(
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = ConversationSerializer

    def get_queryset(self):
        return Conversation.objects.filter(
            shop=shop_of(self.request)
        ).select_related("customer")

    @action(detail=True, methods=["get"])
    def messages(self, request, pk=None):
        conversation = self.get_object()

        return Response(
            MessageSerializer(
                conversation.messages.all(),
                many=True,
            ).data
        )

    @action(detail=True, methods=["post"])
    def reply(self, request, pk=None):
        """Manual reply switches the chat to HUMAN mode."""

        text = (request.data.get("text") or "").strip()

        if not text:
            return err("Message is empty.")

        with transaction.atomic():
            conversation = Conversation.objects.select_for_update().get(
                pk=self.get_object().pk
            )

            conversation.mode = Conversation.HUMAN
            conversation.needs_attention = False

            conversation.save(
                update_fields=["mode", "needs_attention"]
            )

            try:
                send_logged(conversation, text, "TAILOR")
            except whatsapp.WhatsAppError as exc:
                return err(
                    str(exc),
                    "PROVIDER_UNAVAILABLE",
                    502,
                )

        return Response(
            ConversationSerializer(conversation).data
        )

    @action(detail=True, methods=["post"])
    def mode(self, request, pk=None):
        mode = request.data.get("mode")

        if mode not in (Conversation.AI, Conversation.HUMAN):
            return err("Mode must be AI or HUMAN.")

        conversation = self.get_object()
        conversation.mode = mode

        if mode == Conversation.AI:
            conversation.needs_attention = False

        conversation.save(
            update_fields=["mode", "needs_attention"]
        )

        return Response(
            ConversationSerializer(conversation).data
        )


def _own_whatsapp(request):
    shop = shop_of(request)
    owner = whatsapp.connector_shop()

    return shop if owner and owner.pk == shop.pk else None


@api_view(["GET"])
def wa_status(request):
    if not _own_whatsapp(request):
        return err(
            "WhatsApp is not set up for this shop.",
            "PERMISSION_DENIED",
            403,
        )

    return Response(whatsapp.status())


@api_view(["POST"])
@permission_classes([IsWorkspaceAdminOrOwner])
def wa_connect(request):
    if not _own_whatsapp(request):
        return err(
            "WhatsApp is not set up for this shop.",
            "PERMISSION_DENIED",
            403,
        )

    try:
        return Response(
            whatsapp.connect(
                force=bool(request.data.get("force"))
            )
        )
    except whatsapp.WhatsAppError as exc:
        return err(
            str(exc),
            "PROVIDER_UNAVAILABLE",
            502,
        )


@api_view(["POST"])
@permission_classes([IsWorkspaceAdminOrOwner])
def wa_disconnect(request):
    if not _own_whatsapp(request):
        return err(
            "WhatsApp is not set up for this shop.",
            "PERMISSION_DENIED",
            403,
        )

    try:
        return Response(whatsapp.disconnect())
    except whatsapp.WhatsAppError as exc:
        return err(
            str(exc),
            "PROVIDER_UNAVAILABLE",
            502,
        )


@api_view(["POST"])
@authentication_classes([])
@permission_classes([permissions.AllowAny])
def wa_incoming(request):
    """Called by the Baileys connector using a shared secret."""

    key = request.headers.get("x-api-key", "")

    if (
        not settings.CONNECTOR_API_KEY
        or not hmac.compare_digest(
            key,
            settings.CONNECTOR_API_KEY,
        )
    ):
        return err(
            "Forbidden.",
            "PERMISSION_DENIED",
            403,
        )

    shop = whatsapp.connector_shop()
    text = (request.data.get("text") or "").strip()

    try:
        phone = normalize_mobile(
            "+" + str(request.data.get("from", ""))
        )
    except ValueError:
        return Response({"ok": False})

    if shop and text:
        handle_incoming(
            shop,
            phone,
            text[:2000],
            request.data.get("id"),
            bool(request.data.get("from_me")),
        )

    return Response({"ok": True})

class ContactThrottle(ScopedRateThrottle):
    scope_attr = "throttle_scope"

    def allow_request(self, request, view):
        view.throttle_scope = "contact"
        return super().allow_request(request, view)


@api_view(["POST"])
@authentication_classes([])
@permission_classes([permissions.AllowAny])
@throttle_classes([ContactThrottle])
def contact(request):
    name = str(request.data.get("name", "")).strip()
    email = str(request.data.get("email", "")).strip()
    phone = str(request.data.get("phone", "")).strip()
    subject = str(request.data.get("subject", "")).strip()
    message = str(request.data.get("message", "")).strip()

    if not all([name, email, subject, message]):
        return err("Please fill all required fields.")

    if len(name) > 100 or len(subject) > 150:
        return err("Name or subject is too long.")

    if len(message) > 5000:
        return err("Message must be under 5000 characters.")

    if len(phone) > 25:
        return err("Invalid phone number.")

    try:
        validate_email(email)
    except Exception:
        return err("Please enter a valid email address.")

    if not settings.EMAIL_HOST_USER or not settings.EMAIL_HOST_PASSWORD:
        return err(
            "Email service is not configured.",
            "EMAIL_NOT_CONFIGURED",
            503,
        )

    receiver = settings.CONTACT_RECEIVER_EMAIL

    if not receiver:
        return err("Contact receiver email is not configured.", http=503)

    email_body = f"""
New Contact Form Submission - AV StitchFlow

Name: {name}
Email: {email}
Phone: {phone or "Not provided"}
Subject: {subject}

Message:
{message}
"""

    try:
        mail = EmailMessage(
            subject=f"AV StitchFlow Contact: {subject}",
            body=email_body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            to=[receiver],
            reply_to=[email],
        )

        mail.send(fail_silently=False)

        return Response({
            "success": True,
            "message": "Your message has been sent successfully.",
        })

    except Exception:
        return err(
            "Unable to send your message right now. Please try again later.",
            "EMAIL_SEND_FAILED",
            503,
        )

