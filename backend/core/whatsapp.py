"""Thin client for the Baileys connector. All business logic stays in Django."""
import requests
from django.conf import settings


class WhatsAppError(Exception):
    pass


def _headers():
    return {"x-api-key": settings.CONNECTOR_API_KEY}


def _call(method, path, **kw):
    try:
        r = requests.request(method, settings.WHATSAPP_CONNECTOR_URL + path, headers=_headers(), timeout=15, **kw)
    except requests.RequestException as e:
        raise WhatsAppError(f"WhatsApp connector unreachable: {e.__class__.__name__}")
    if r.status_code >= 400:
        raise WhatsAppError(r.json().get("error", f"Connector error {r.status_code}") if r.content else "Connector error")
    return r.json()


def send_text(phone, text):
    """Send a text; returns the WhatsApp message id."""
    return _call("POST", "/send", json={"to": phone, "text": text}).get("id")


def status():
    try:
        return _call("GET", "/status")
    except WhatsAppError:
        return {"status": "unavailable", "qr": None, "phone": None}


def connect(force=False):
    return _call("POST", "/connect", json={"force": force})


def disconnect():
    return _call("POST", "/disconnect")


def connector_shop():
    from .models import Shop
    return Shop.objects.filter(code=settings.WHATSAPP_SHOP_CODE).first() if settings.WHATSAPP_SHOP_CODE else Shop.objects.order_by("id").first()
