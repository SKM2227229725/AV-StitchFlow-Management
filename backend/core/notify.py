
"""
Automatic order messages, sent at most once per order per kind.

Every order notification includes the same tracking URL.
A notification failure never rolls back the order.
"""

import secrets

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from . import inbox
from .models import Notification, Order, hash_token


def tracking_url(token):
    """Build the public tracking URL."""
    return f"{settings.FRONTEND_URL.rstrip('/')}/track/{token}"


def get_or_create_tracking_token(order_id):
    """
    Return the existing tracking token.

    For older orders that do not have a stored token,
    generate a new token and update both token fields.
    """
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_id)

        if not order.tracking_token:
            token = secrets.token_urlsafe(32)

            order.tracking_token = token
            order.token_hash = hash_token(token)

            order.save(
                update_fields=[
                    "tracking_token",
                    "token_hash",
                ]
            )

        return order.tracking_token


def _text(order, kind, token):
    """Build the WhatsApp message for an order status."""

    name = order.customer.name
    shop = order.shop.name

    messages = {
        Notification.RECEIVED: (
            f"Namaste {name} ji,\n"
            f"Your order {order.number} has been received successfully at {shop}.\n"
            f"Expected delivery: "
            f"{order.expected_delivery.strftime('%d %B %Y')}"
        ),

        Notification.CUTTING: (
            f"Namaste {name} ji,\n"
            f"Cutting has started for your order {order.number} at {shop}."
        ),

        Notification.STITCHING: (
            f"Namaste {name} ji,\n"
            f"Stitching is now in progress for your order {order.number} at {shop}."
        ),

        Notification.READY: (
            f"Namaste {name} ji,\n"
            f"Your order {order.number} is ready for pickup. "
            f"Thank you for choosing {shop}."
        ),

        Notification.DELIVERED: (
            f"Namaste {name} ji,\n"
            f"Your order {order.number} has been successfully delivered. "
            f"Thank you for choosing {shop}!"
        ),
    }

    if kind not in messages:
        raise ValueError(
            f"Unsupported notification kind: {kind}"
        )

    return (
        f"{messages[kind]}\n"
        f"Track your order: {tracking_url(token)}"
    )


def send_once(order_id, kind, token=None):
    """
    Send at most one successful notification per order and kind.

    Failed notifications can be retried.
    """

    if token is None:
        token = get_or_create_tracking_token(order_id)

    order = Order.objects.select_related(
        "customer",
        "shop",
    ).get(pk=order_id)

    notification, _ = Notification.objects.get_or_create(
        order=order,
        kind=kind,
    )

    claimed = Notification.objects.filter(
        pk=notification.pk,
        status__in=[
            Notification.PENDING,
            Notification.FAILED,
        ],
    ).update(
        status=Notification.SENDING,
    )

    if not claimed:
        notification.refresh_from_db()
        return notification

    try:
        conversation = inbox.get_conversation(
            order.shop,
            order.customer.mobile,
        )

        inbox.send_logged(
            conversation,
            _text(order, kind, token),
            "SYSTEM",
        )

        notification.status = Notification.SENT
        notification.error = ""
        notification.sent_at = timezone.now()

    except Exception as exc:
        notification.status = Notification.FAILED
        notification.error = str(exc)[:300]

    notification.save(
        update_fields=[
            "status",
            "error",
            "sent_at",
        ]
    )

    return notification


def notify_received(order_id, token):
    """Send the initial order-received message."""
    return send_once(
        order_id,
        Notification.RECEIVED,
        token,
    )


def notify_ready(order_id):
    """Send the ready-for-pickup message."""
    return notify_status(
        order_id,
        Notification.READY,
    )


def notify_status(order_id, status):
    """Send a status message with the same tracking link."""
    token = get_or_create_tracking_token(order_id)

    return send_once(
        order_id,
        status,
        token,
    )


def retry(notification):
    """
    Retry a failed notification using the same stored tracking token.
    """

    token = get_or_create_tracking_token(
        notification.order_id
    )

    return send_once(
        notification.order_id,
        notification.kind,
        token,
    )
