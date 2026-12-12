"""Human + AI inbox. One writer at a time: AI only replies while mode == AI, re-checked right before sending."""
from django.db import IntegrityError, transaction
from django.utils import timezone
from . import groq_ai, whatsapp
from .models import Conversation, Customer, Message


def get_conversation(shop, phone):
    conv, _ = Conversation.objects.get_or_create(
        shop=shop, phone=phone, defaults={"customer": Customer.objects.filter(shop=shop, mobile=phone).first()})
    if not conv.customer_id:
        c = Customer.objects.filter(shop=shop, mobile=phone).first()
        if c:
            conv.customer = c
            conv.save(update_fields=["customer"])
    return conv


def log(conv, direction, sender, body, wa_id=None):
    try:
        with transaction.atomic():
            m = Message.objects.create(conversation=conv, direction=direction, sender=sender, body=body, wa_id=wa_id or None)
    except IntegrityError:
        return None  # duplicate wa_id
    Conversation.objects.filter(pk=conv.pk).update(last_message_at=timezone.now())
    return m


def send_logged(conv, text, sender):
    wa_id = whatsapp.send_text(conv.phone, text)
    return log(conv, Message.OUT, sender, text, wa_id)


def handle_incoming(shop, phone, text, wa_id=None, from_me=False):
    conv = get_conversation(shop, phone)
    if from_me:  # tailor typed on the phone itself -> human takes over
        if log(conv, Message.OUT, "TAILOR", text, wa_id):
            Conversation.objects.filter(pk=conv.pk).update(mode=Conversation.HUMAN)
        return
    if not log(conv, Message.IN, "CUSTOMER", text, wa_id):
        return  # duplicate delivery
    conv.refresh_from_db()
    if conv.mode == Conversation.HUMAN:
        Conversation.objects.filter(pk=conv.pk).update(needs_attention=True)
        return
    history = [("user" if m.direction == Message.IN else "assistant", m.body)
               for m in conv.messages.order_by("-id")[:8][::-1]]
    try:
        result = groq_ai.generate_reply(shop, phone, history)
    except groq_ai.GroqError:
        Conversation.objects.filter(pk=conv.pk).update(needs_attention=True)
        return
    with transaction.atomic():
        conv = Conversation.objects.select_for_update().get(pk=conv.pk)
        if conv.mode != Conversation.AI:  # tailor took over while AI was thinking: drop AI reply
            conv.needs_attention = True
            conv.save(update_fields=["needs_attention"])
            return
        try:
            send_logged(conv, result["reply"], "AI")
        except whatsapp.WhatsAppError:
            result["needs_human"] = True
        if result["needs_human"]:
            conv.needs_attention = True
            conv.save(update_fields=["needs_attention"])
