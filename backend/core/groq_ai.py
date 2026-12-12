"""Groq replies grounded ONLY in the sender's real orders. The AI can read, never write, records."""
import json
import requests
from django.conf import settings
from .models import Customer, Order, normalize_mobile


class GroqError(Exception):
    pass


SYSTEM = """You are the WhatsApp assistant of "{shop}", a tailor shop in India.
Rules:
- Use ONLY the facts in CONTEXT below. Never invent order details, delivery dates, prices or payment status.
- Payment/price info is NOT available to you. If asked, say the tailor will confirm, and set needs_human true.
- You cannot change or cancel orders. If asked, say the tailor will help, and set needs_human true.
- If CONTEXT has no orders for this customer, politely ask for their order ID (like AVC-2026-0001) and set needs_human true.
- If the question is unclear or needs a person, set needs_human true.
- Reply in the customer's own language and script (Hindi, Hinglish or English). Be short, polite and helpful (1-3 sentences).
- Output ONLY JSON: {{"reply": "<text>", "needs_human": true|false}}

CONTEXT:
{context}"""


def build_context(shop, phone):
    customer = Customer.objects.filter(shop=shop, mobile=phone).first()
    if not customer:
        return "No customer record or orders match this phone number.", False
    orders = customer.orders.prefetch_related("items").order_by("-created_at")[:5]
    lines = [f"Customer name: {customer.name}"]
    for o in orders:
        items = ", ".join(f"{i.quantity} x {i.garment_type}" for i in o.items.all())
        lines.append(f"- Order {o.number}: status = {Order.LABELS[o.status]}; expected delivery = "
                     f"{o.expected_delivery.strftime('%d %B %Y')}; garments = {items}")
    return "\n".join(lines), bool(orders)


def generate_reply(shop, phone, history):
    """history: list of (role, text) with role in {'user','assistant'}. Returns dict(reply, needs_human)."""
    if not settings.GROQ_API_KEY:
        raise GroqError("GROQ_API_KEY is not configured")
    context, has_orders = build_context(shop, phone)
    msgs = [{"role": "system", "content": SYSTEM.format(shop=shop.name, context=context)}]
    msgs += [{"role": r, "content": t} for r, t in history[-8:]]
    try:
        r = requests.post("https://api.groq.com/openai/v1/chat/completions",
                          headers={"Authorization": f"Bearer {settings.GROQ_API_KEY}"},
                          json={"model": settings.GROQ_MODEL, "messages": msgs, "temperature": 0.2,
                                "max_tokens": 300, "response_format": {"type": "json_object"}}, timeout=30)
        r.raise_for_status()
        data = json.loads(r.json()["choices"][0]["message"]["content"])
        reply = str(data["reply"]).strip()
    except (requests.RequestException, KeyError, ValueError, IndexError) as e:
        raise GroqError(f"Groq failed: {e.__class__.__name__}")
    if not reply:
        raise GroqError("Empty reply")
    return {"reply": reply, "needs_human": bool(data.get("needs_human")) or not has_orders}
