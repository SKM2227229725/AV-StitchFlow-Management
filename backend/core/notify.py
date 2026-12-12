
"""Automatic order messages, sent at most once per order per kind.
A failure never rolls back the order.
"""
from django.conf import settings
from django.utils import timezone

from . import inbox
from .models import Notification, Order, hash_token


def tracking_url(token):
    return f"{settings.FRONTEND_URL}/track/{token}"


def _text(order, kind, token=None):
    name = order.customer.name
    shop = order.shop.name

    messages = {
        Notification.RECEIVED: (
            f"Namaste {name} ji,\n"
            f"Your order {order.number} has been received successfully at {shop}.\n"
            f"Expected delivery: {order.expected_delivery.strftime('%d %B %Y')}\n"
            f"Track your order: {tracking_url(token)}"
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
        raise ValueError(f"Unsupported notification kind: {kind}")

    return messages[kind]


def send_once(order_id, kind, token=None):
    order = Order.objects.select_related("customer", "shop").get(
        pk=order_id
    )

    notification, _ = Notification.objects.get_or_create(
        order=order,
        kind=kind,
    )

    # Only one caller can claim a PENDING or FAILED notification.
    claimed = Notification.objects.filter(
        pk=notification.pk,
        status__in=[
            Notification.PENDING,
            Notification.FAILED,
        ],
    ).update(status=Notification.SENDING)

    if not claimed:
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

    notification.save()
    return notification


def notify_received(order_id, token):
    return send_once(
        order_id,
        Notification.RECEIVED,
        token,
    )


def notify_ready(order_id):
    return send_once(
        order_id,
        Notification.READY,
    )


def notify_status(order_id, status):
    """Send a notification for any supported order status."""
    return send_once(order_id, status)


def retry(notification):
    """Retry a failed notification.

    Received-message retry generates a fresh tracking link
    because only the token hash is stored.
    """
    token = None

    if notification.kind == Notification.RECEIVED:
        import secrets

        token = secrets.token_urlsafe(32)

        Order.objects.filter(
            pk=notification.order_id
        ).update(
            token_hash=hash_token(token)
        )

    return send_once(
        notification.order_id,
        notification.kind,
        token,
    )
