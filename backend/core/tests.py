from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from . import groq_ai
from .models import Conversation, Customer, Message, Notification, Order, Shop, ShopMember

DAY = (timezone.localdate() + timedelta(days=5)).isoformat()


def make_shop(code, user):
    shop = Shop.objects.create(name=f"Shop {code}", code=code, phone="+911111111111")
    u = get_user_model().objects.create_user(user, password="pw")
    ShopMember.objects.create(user=u, shop=shop)
    return shop, u


@override_settings(CONNECTOR_API_KEY="k", WHATSAPP_SHOP_CODE="AVC", GROQ_API_KEY="g")
class FlowTests(TestCase):
    def setUp(self):
        self.shop, self.user = make_shop("AVC", "owner")
        self.other, self.other_user = make_shop("XYZ", "other")
        self.c = APIClient()
        self.c.force_authenticate(self.user)
        p = patch("core.whatsapp.send_text", side_effect=lambda to, text: f"wa{Message.objects.count()}")
        self.send = p.start()
        self.addCleanup(p.stop)

    def new_order(self, mobile="+91 98765 43210", name="Ravi"):
        with self.captureOnCommitCallbacks(execute=True):
            r = self.c.post("/api/orders/", {"customer_name": name, "mobile": mobile, "expected_delivery": DAY,
                                             "items": [{"garment_type": "Shirt", "quantity": 2}, {"garment_type": "Pant", "quantity": 1}]}, format="json")
        assert r.status_code == 201, r.content
        return r.json()

    def test_customer_not_duplicated_and_mobile_needs_country_code(self):
        self.new_order(); self.new_order("+919876543210", "Ravi Again")
        self.assertEqual(Customer.objects.count(), 1)
        r = self.c.post("/api/customers/", {"name": "A", "mobile": "9876543210"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_order_ids_unique_multi_items_and_confirmation_sent_once(self):
        a = self.new_order(); b = self.new_order("+919000000001", "Sita")
        self.assertNotEqual(a["number"], b["number"])
        self.assertEqual(len(a["items"]), 2)
        self.assertEqual(self.send.call_count, 2)
        text = self.send.call_args_list[0].args[1]
        self.assertIn("Namaste Ravi ji", text); self.assertIn(a["number"], text); self.assertIn(a["tracking_url"], text)

    def test_ready_message_once_per_transition(self):
        o = self.new_order(); self.send.reset_mock()
        for st in ["CUTTING", "READY", "STITCHING", "READY"]:
            with self.captureOnCommitCallbacks(execute=True):
                self.assertEqual(self.c.post(f"/api/orders/{o['id']}/set_status/", {"status": st}, format="json").status_code, 200)
        self.assertEqual(self.send.call_count, 1)
        self.assertIn("is ready for pickup", self.send.call_args.args[1])
        self.assertEqual(Order.objects.get(pk=o["id"]).history.count(), 5)

    def test_whatsapp_failure_does_not_break_order_and_can_retry(self):
        from .whatsapp import WhatsAppError
        self.send.side_effect = WhatsAppError("down")
        o = self.new_order()
        n = Notification.objects.get(order_id=o["id"])
        self.assertEqual(n.status, "FAILED")
        self.send.side_effect = lambda to, text: "ok1"
        self.assertEqual(self.c.post(f"/api/orders/{o['id']}/notifications/{n.id}/retry/").json()["status"], "SENT")

    def test_shop_isolation(self):
        o = self.new_order()
        c2 = APIClient(); c2.force_authenticate(self.other_user)
        self.assertEqual(c2.get(f"/api/orders/{o['id']}/").status_code, 404)
        self.assertEqual(len(c2.get("/api/orders/").json()), 0)
        self.assertEqual(c2.get("/api/whatsapp/status/").status_code, 403)
        self.assertEqual(APIClient().get("/api/orders/").status_code, 401)

    def test_tracking_public_minimal_and_revocable(self):
        o = self.new_order(); token = o["tracking_url"].rsplit("/", 1)[1]
        r = APIClient().get(f"/api/track/{token}/").json()
        self.assertEqual(r["order_number"], o["number"]); self.assertNotIn("customer", r); self.assertNotIn("mobile", str(r))
        self.assertEqual(APIClient().get("/api/track/wrong/").status_code, 404)
        new = self.c.post(f"/api/orders/{o['id']}/regenerate_tracking/").json()["tracking_url"]
        self.assertEqual(APIClient().get(f"/api/track/{token}/").status_code, 404)
        self.assertEqual(APIClient().get(f"/api/track/{new.rsplit('/', 1)[1]}/").status_code, 200)

    # ---- AI inbox ----
    def incoming(self, text, phone="919876543210", wa="m1", from_me=False):
        return APIClient().post("/api/whatsapp/incoming/", {"from": phone, "text": text, "id": wa, "from_me": from_me},
                                format="json", headers={"x-api-key": "k"})

    def test_incoming_requires_secret(self):
        r = APIClient().post("/api/whatsapp/incoming/", {"from": "91", "text": "hi"}, format="json")
        self.assertEqual(r.status_code, 403)

    def test_ai_uses_only_own_orders_and_replies(self):
        self.new_order(); self.new_order("+919000000001", "Sita"); self.send.reset_mock()
        with patch("core.groq_ai.requests.post") as post:
            post.return_value.json.return_value = {"choices": [{"message": {"content": '{"reply":"Namaste ji! Order stitching mein hai.","needs_human":false}'}}]}
            self.incoming("Mera order ready hua kya?")
            system = post.call_args.kwargs["json"]["messages"][0]["content"]
        self.assertIn("Ravi", system); self.assertNotIn("Sita", system); self.assertNotIn("919000000001", system)
        self.assertEqual(self.send.call_args.args[1], "Namaste ji! Order stitching mein hai.")
        self.incoming("Mera order ready hua kya?")  # duplicate wa id => ignored
        self.assertEqual(Message.objects.filter(direction="IN").count(), 1)

    def test_unknown_number_asks_for_order_id_and_flags_tailor(self):
        with patch("core.groq_ai.requests.post") as post:
            post.return_value.json.return_value = {"choices": [{"message": {"content": '{"reply":"Please share your order ID.","needs_human":false}'}}]}
            self.incoming("status?", phone="911234567890")
            self.assertIn("No customer record", post.call_args.kwargs["json"]["messages"][0]["content"])
        self.assertTrue(Conversation.objects.get(phone="911234567890").needs_attention)

    def test_groq_failure_sends_nothing_and_flags(self):
        self.new_order(); self.send.reset_mock()
        with patch("core.groq_ai.generate_reply", side_effect=groq_ai.GroqError("x")):
            self.incoming("hello")
        self.send.assert_not_called()
        self.assertTrue(Conversation.objects.get(phone="919876543210").needs_attention)

    def test_manual_reply_pauses_ai_until_resume(self):
        self.new_order(); self.incoming_ai_ok = '{"choices":[{"message":{"content":"{\\"reply\\":\\"ok\\",\\"needs_human\\":false}"}}]}'
        conv = Conversation.objects.get(phone="919876543210")
        self.assertEqual(self.c.post(f"/api/conversations/{conv.id}/reply/", {"text": "Aaj shaam tak ready"}, format="json").status_code, 200)
        conv.refresh_from_db(); self.assertEqual(conv.mode, "HUMAN")
        with patch("core.groq_ai.requests.post") as post:
            self.incoming("thanks", wa="m2")
            post.assert_not_called()
        conv.refresh_from_db(); self.assertTrue(conv.needs_attention)
        self.c.post(f"/api/conversations/{conv.id}/mode/", {"mode": "AI"}, format="json")
        conv.refresh_from_db(); self.assertEqual((conv.mode, conv.needs_attention), ("AI", False))
        with patch("core.groq_ai.requests.post") as post:
            post.return_value.json.return_value = {"choices": [{"message": {"content": '{"reply":"ok","needs_human":false}'}}]}
            self.incoming("another", wa="m3")
            post.assert_called_once()

    def test_tailor_takeover_during_ai_generation_drops_ai_reply(self):
        self.new_order(); self.send.reset_mock()
        conv = Conversation.objects.get(phone="919876543210")
        def slow(*a, **k):
            Conversation.objects.filter(pk=conv.pk).update(mode="HUMAN")
            return {"reply": "late AI", "needs_human": False}
        with patch("core.groq_ai.generate_reply", side_effect=slow):
            self.incoming("hello", wa="m9")
        self.send.assert_not_called()

    def test_typing_on_phone_switches_to_human(self):
        self.new_order()
        self.incoming("Ready hai, aa jao", wa="p1", from_me=True)
        self.assertEqual(Conversation.objects.get(phone="919876543210").mode, "HUMAN")
