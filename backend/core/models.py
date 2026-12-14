
import hashlib
import hmac
import re

from django.conf import settings
from django.db import models


def normalize_mobile(raw):
    """'+91 98765 43210' -> '919876543210'. A country code (leading +) is required."""
    s = (raw or "").strip()
    digits = re.sub(r"\D", "", s)

    if not s.startswith("+") or not 8 <= len(digits) <= 15:
        raise ValueError(
            "Enter mobile number with country code, e.g. +919876543210"
        )

    return digits


def hash_token(token):
    return hmac.new(
        settings.TRACKING_TOKEN_SECRET.encode(),
        token.encode(),
        hashlib.sha256,
    ).hexdigest()


class Shop(models.Model):
    name = models.CharField(max_length=120)
    code = models.CharField(max_length=8, unique=True)
    phone = models.CharField(max_length=20, blank=True)
    address = models.CharField(max_length=255, blank=True)
    order_counter = models.PositiveIntegerField(default=0)

    def __str__(self):
        return self.name


class ShopMember(models.Model):
    class Role(models.TextChoices):
        OWNER = "OWNER", "Owner"
        ADMIN = "ADMIN", "Admin"
        STAFF = "STAFF", "Staff"

    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        SUSPENDED = "SUSPENDED", "Suspended"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="memberships",
    )
    shop = models.ForeignKey(
        Shop,
        on_delete=models.CASCADE,
        related_name="members",
    )
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.STAFF)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)
    created_at = models.DateTimeField(auto_now_add=True, null=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "shop"], name="uniq_shop_member_user_shop"),
        ]

    def __str__(self):
        return f"{self.user} @ {self.shop} ({self.role})"


class ClerkIdentity(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="clerk_identity",
    )
    clerk_user_id = models.CharField(max_length=128, unique=True)
    email = models.EmailField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.clerk_user_id} -> {self.user_id}"


class Invitation(models.Model):
    shop = models.ForeignKey(
        Shop,
        on_delete=models.CASCADE,
        related_name="invitations",
    )
    email = models.EmailField()
    role = models.CharField(
        max_length=16,
        choices=ShopMember.Role.choices,
        default=ShopMember.Role.STAFF,
    )
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    accepted_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sent_invitations",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Invite {self.email} to {self.shop} ({self.role})"


class AuditLog(models.Model):
    shop = models.ForeignKey(
        Shop,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    action = models.CharField(max_length=64)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.action} ({self.created_at})"


class Customer(models.Model):
    shop = models.ForeignKey(
        Shop,
        on_delete=models.CASCADE,
        related_name="customers",
    )
    name = models.CharField(max_length=120)
    mobile = models.CharField(max_length=15)
    address = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["shop", "mobile"],
                name="uniq_customer_mobile_per_shop",
            )
        ]
        ordering = ["-created_at"]


class Order(models.Model):
    RECEIVED = "RECEIVED"
    CUTTING = "CUTTING"
    STITCHING = "STITCHING"
    READY = "READY"
    DELIVERED = "DELIVERED"

    STATUSES = [
        RECEIVED,
        CUTTING,
        STITCHING,
        READY,
        DELIVERED,
    ]

    LABELS = {
        RECEIVED: "Order Received",
        CUTTING: "Cutting",
        STITCHING: "Stitching",
        READY: "Ready for Pickup",
        DELIVERED: "Delivered",
    }

    shop = models.ForeignKey(
        Shop,
        on_delete=models.CASCADE,
        related_name="orders",
    )
    customer = models.ForeignKey(
        Customer,
        on_delete=models.PROTECT,
        related_name="orders",
    )
    number = models.CharField(max_length=30)
    expected_delivery = models.DateField()

    status = models.CharField(
        max_length=12,
        choices=list(LABELS.items()),
        default=RECEIVED,
    )

    # Hashed token is used to verify public tracking requests.
    token_hash = models.CharField(max_length=64, unique=True)

    # Original token is retained so future WhatsApp messages
    # can reuse the same tracking link.
    tracking_token = models.CharField(
        max_length=100,
        blank=True,
        default="",
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        on_delete=models.SET_NULL,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["shop", "number"],
                name="uniq_order_number_per_shop",
            )
        ]
        ordering = ["-created_at"]


class OrderItem(models.Model):
    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="items",
    )
    garment_type = models.CharField(max_length=60)
    quantity = models.PositiveIntegerField(default=1)
    measurements = models.TextField(blank=True)
    colour = models.CharField(max_length=60, blank=True)
    design = models.CharField(max_length=120, blank=True)
    instructions = models.TextField(blank=True)
    photo = models.ImageField(
        upload_to="garments/%Y/%m/",
        blank=True,
    )


class StatusHistory(models.Model):
    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="history",
    )
    status = models.CharField(max_length=12)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        on_delete=models.SET_NULL,
    )
    note = models.CharField(max_length=200, blank=True)
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["at", "id"]


class Notification(models.Model):
    RECEIVED = "RECEIVED"
    CUTTING = "CUTTING"
    STITCHING = "STITCHING"
    READY = "READY"
    DELIVERED = "DELIVERED"

    PENDING = "PENDING"
    SENDING = "SENDING"
    SENT = "SENT"
    FAILED = "FAILED"

    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    kind = models.CharField(max_length=10)
    status = models.CharField(max_length=10, default=PENDING)
    error = models.CharField(max_length=300, blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["order", "kind"],
                name="one_notification_per_kind",
            )
        ]


class Conversation(models.Model):
    AI = "AI"
    HUMAN = "HUMAN"

    shop = models.ForeignKey(
        Shop,
        on_delete=models.CASCADE,
        related_name="conversations",
    )
    phone = models.CharField(max_length=20)
    customer = models.ForeignKey(
        Customer,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    mode = models.CharField(max_length=5, default=AI)
    needs_attention = models.BooleanField(default=False)
    last_message_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["shop", "phone"],
                name="uniq_conversation_per_phone",
            )
        ]
        ordering = ["-last_message_at"]


class Message(models.Model):
    IN = "IN"
    OUT = "OUT"

    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    direction = models.CharField(max_length=3)
    sender = models.CharField(max_length=10)
    body = models.TextField()
    wa_id = models.CharField(max_length=80, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["conversation", "wa_id"],
                name="uniq_wa_id_per_conv",
            )
        ]
