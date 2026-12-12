"""Automatic order messages, sent at most once per order per kind. A failure never rolls back the order."""
from django.conf import settings
from django.utils import timezone
from . import inbox, whatsapp
from .models import Conversation, Notification, Order, StatusHistory, hash_token


def tracking_url(token):
    return f"{settings.FRONTEND_URL}/track/{token}"


def _text(order, kind, token):
    name, shop = order.customer.name, order.shop.name
    if kind == Notification.RECEIVED:
        return (f"Namaste {name} ji,\nYour order {order.number} has been received successfully at {shop}.\n"
                f"Expected delivery: {order.expected_delivery.strftime('%d %B %Y')}\nTrack your order: {tracking_url(token)}")
    return f"Namaste {name} ji,\nYour order {order.number} is ready for pickup. Thank you for choosing {shop}."


def send_once(order_id, kind, token=None):
    order = Order.objects.select_related("customer", "shop").get(pk=order_id)
    n, _ = Notification.objects.get_or_create(order=order, kind=kind)
    # atomic claim: only one caller can move PENDING/FAILED -> SENDING
    if not Notification.objects.filter(pk=n.pk, status__in=[Notification.PENDING, Notification.FAILED]).update(status=Notification.SENDING):
        return n
    try:
        conv = inbox.get_conversation(order.shop, order.customer.mobile)
        inbox.send_logged(conv, _text(order, kind, token), "SYSTEM")
        n.status, n.error, n.sent_at = Notification.SENT, "", timezone.now()
    except Exception as e:  # noqa - log any failure, never raise into the order flow
        n.status, n.error = Notification.FAILED, str(e)[:300]
    n.save()
    return n


def notify_received(order_id, token):
    return send_once(order_id, Notification.RECEIVED, token)


def notify_ready(order_id):
    return send_once(order_id, Notification.READY)


def retry(notification):
    """Manual retry of a FAILED message. Tracking links are stored hashed, so a received-message retry issues a fresh link."""
    token = None
    if notification.kind == Notification.RECEIVED:
        import secrets
        token = secrets.token_urlsafe(32)
        Order.objects.filter(pk=notification.order_id).update(token_hash=hash_token(token))
    return send_once(notification.order_id, notification.kind, token)
