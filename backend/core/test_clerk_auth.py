import time
from types import SimpleNamespace
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework.test import APITestCase

from core.models import AuditLog, ClerkIdentity, Customer, Order, Shop, ShopMember

User = get_user_model()

PRIVATE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
PUBLIC_KEY = PRIVATE_KEY.public_key()
OTHER_PRIVATE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)

ISSUER = "https://clerk.example.test"
AZP = "http://localhost:3000"


def make_token(
    sub="user_clerk_1",
    iss=ISSUER,
    azp=AZP,
    exp_offset=300,
    alg="RS256",
    key=PRIVATE_KEY,
):
    now = int(time.time())
    payload = {"iss": iss, "azp": azp, "exp": now + exp_offset, "nbf": now - 5, "iat": now}
    if sub is not None:
        payload["sub"] = sub
    if alg == "none":
        return jwt.encode(payload, None, algorithm="none")
    if alg == "HS256":
        return jwt.encode(payload, "shared-secret", algorithm="HS256")
    return jwt.encode(payload, key, algorithm=alg, headers={"kid": "test-kid"})


def _mock_jwk_client(*_args, **_kwargs):
    return SimpleNamespace(get_signing_key_from_jwt=lambda _t: SimpleNamespace(key=PUBLIC_KEY))


def _mock_clerk_email(email="user@example.com", verified=True):
    def _get(url, **_kwargs):
        status_str = "verified" if verified else "unverified"
        return SimpleNamespace(
            status_code=200,
            json=lambda: {
                "primary_email_address_id": "idn_1",
                "email_addresses": [
                    {
                        "id": "idn_1",
                        "email_address": email,
                        "verification": {"status": status_str},
                    }
                ],
            },
        )
    return _get


@override_settings(
    CLERK_ISSUER=ISSUER,
    CLERK_JWKS_URL="https://clerk.example.test/.well-known/jwks.json",
    CLERK_SECRET_KEY="sk_test_dummy",
    CLERK_AUTHORIZED_PARTIES=[AZP],
    LEGACY_TOKEN_AUTH=False,
    WHATSAPP_SHOP_CODE="MAIN",
)
class ClerkAuthAndTenantTests(APITestCase):
    def setUp(self):
        self.jwk_patch = patch("core.authentication._get_jwk_client", side_effect=_mock_jwk_client)
        self.req_patch = patch("core.authentication.requests.get", side_effect=_mock_clerk_email())
        self.jwk_patch.start()
        self.req_patch.start()
        self.addCleanup(self.jwk_patch.stop)
        self.addCleanup(self.req_patch.stop)

    def _auth(self, token, workspace_id=None):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        if workspace_id is not None:
            self.client.defaults["HTTP_X_WORKSPACE_ID"] = str(workspace_id)
        else:
            self.client.defaults.pop("HTTP_X_WORKSPACE_ID", None)

    def test_valid_token_and_no_workspace_returns_403(self):
        token = make_token(sub="user_no_ws")
        self._auth(token)
        res = self.client.get("/api/me/")
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.data.get("code"), "NO_WORKSPACE")

    def test_invalid_tokens_return_401(self):
        cases = [
            make_token(exp_offset=-60),
            make_token(iss="https://wrong-issuer.test"),
            make_token(azp="https://evil.example.com"),
            make_token(key=OTHER_PRIVATE_KEY),
            make_token(alg="none"),
            make_token(alg="HS256"),
            make_token(sub=None),
        ]
        for bad in cases:
            self._auth(bad)
            res = self.client.get("/api/me/")
            self.assertEqual(res.status_code, 401, f"Expected 401, got {res.status_code}")

    def test_legacy_login_disabled_when_flag_off(self):
        res = self.client.post("/api/auth/login/", {"username": "x", "password": "y"})
        self.assertEqual(res.status_code, 404)

    def test_workspace_creation_limit_and_isolation(self):
        token_a = make_token(sub="user_a")
        self._auth(token_a)
        res = self.client.post("/api/workspaces/", {"name": "Shop 0"}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["role"], "OWNER")

        res2 = self.client.post("/api/workspaces/", {"name": "Shop 2"}, format="json")
        self.assertEqual(res2.status_code, 400)
        self.assertEqual(res2.data.get("code"), "WORKSPACE_EXISTS")

        # User B creates their own workspace and customer
        token_b = make_token(sub="user_b")
        self._auth(token_b)
        ws_b = self.client.post("/api/workspaces/", {"name": "Beta Tailor"}, format="json").data["id"]
        self._auth(token_b, workspace_id=ws_b)
        cust_b = self.client.post(
            "/api/customers/",
            {"name": "Bob", "mobile": "+919876543210"},
            format="json",
        )
        self.assertEqual(cust_b.status_code, 201)
        cust_b_id = cust_b.data["id"]

        # User A cannot list, read, update, or delete User B's customer
        self._auth(token_a)
        self.assertEqual(len(self.client.get("/api/customers/").data), 0)
        self.assertEqual(self.client.get(f"/api/customers/{cust_b_id}/").status_code, 404)
        self.assertEqual(self.client.patch(f"/api/customers/{cust_b_id}/", {"name": "X"}).status_code, 404)
        self.assertIn(self.client.delete(f"/api/customers/{cust_b_id}/").status_code, (404, 405))

        # User A cannot spoof X-Workspace-Id to User B's workspace
        self._auth(token_a, workspace_id=ws_b)
        self.assertEqual(self.client.get("/api/customers/").status_code, 403)

    def test_role_safety_rules_and_whatsapp_scoping(self):
        shop = Shop.objects.create(name="Main", code="MAIN")
        other_shop = Shop.objects.create(name="Other", code="OTHER")

        owner_u = User.objects.create_user(username="owner_u")
        admin_u = User.objects.create_user(username="admin_u")
        staff_u = User.objects.create_user(username="staff_u")
        ClerkIdentity.objects.create(user=owner_u, clerk_user_id="sub_owner")
        ClerkIdentity.objects.create(user=admin_u, clerk_user_id="sub_admin")
        ClerkIdentity.objects.create(user=staff_u, clerk_user_id="sub_staff")

        m_owner = ShopMember.objects.create(user=owner_u, shop=shop, role="OWNER", status="ACTIVE")
        m_admin = ShopMember.objects.create(user=admin_u, shop=shop, role="ADMIN", status="ACTIVE")
        ShopMember.objects.create(user=staff_u, shop=shop, role="STAFF", status="ACTIVE")
        ShopMember.objects.create(user=owner_u, shop=other_shop, role="OWNER", status="ACTIVE")

        # STAFF cannot list members or connect WhatsApp
        self._auth(make_token(sub="sub_staff"), workspace_id=shop.id)
        self.assertEqual(self.client.get("/api/workspaces/members/").status_code, 403)
        self.assertEqual(self.client.post("/api/whatsapp/connect/").status_code, 403)

        # ADMIN cannot modify/remove OWNER or promote to OWNER
        self._auth(make_token(sub="sub_admin"), workspace_id=shop.id)
        self.assertEqual(
            self.client.patch(f"/api/workspaces/members/{m_owner.id}/", {"role": "STAFF"}, format="json").status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(f"/api/workspaces/members/{m_admin.id}/", {"role": "OWNER"}, format="json").status_code,
            403,
        )
        self.assertEqual(self.client.delete(f"/api/workspaces/members/{m_owner.id}/").status_code, 403)

        # Last OWNER cannot be demoted or removed
        self._auth(make_token(sub="sub_owner"), workspace_id=shop.id)
        self.assertEqual(
            self.client.patch(f"/api/workspaces/members/{m_owner.id}/", {"role": "ADMIN"}, format="json").status_code,
            400,
        )
        self.assertEqual(self.client.delete(f"/api/workspaces/members/{m_owner.id}/").status_code, 400)

        # Other workspace gets 403 on WhatsApp status
        self._auth(make_token(sub="sub_owner"), workspace_id=other_shop.id)
        self.assertEqual(self.client.get("/api/whatsapp/status/").status_code, 403)

    @override_settings(LEGACY_OWNER_EMAIL="legacy@stitchflow.test")
    def test_legacy_owner_claim_requires_verified_email_and_runs_once(self):
        legacy = User.objects.create_user(username="legacy_admin", email="legacy@stitchflow.test", is_superuser=True)
        shop = Shop.objects.create(name="Legacy Shop", code="LEG1")
        ShopMember.objects.create(user=legacy, shop=shop, role="OWNER", status="ACTIVE")

        # Unverified email must NOT claim legacy owner
        with patch("core.authentication.requests.get", side_effect=_mock_clerk_email("legacy@stitchflow.test", verified=False)):
            self._auth(make_token(sub="sub_unverified"))
            res = self.client.get("/api/me/")
            self.assertEqual(res.status_code, 403)
            self.assertFalse(ClerkIdentity.objects.filter(user=legacy).exists())

        # Verified email claims legacy owner atomically and writes AuditLog
        with patch("core.authentication.requests.get", side_effect=_mock_clerk_email("legacy@stitchflow.test", verified=True)):
            self._auth(make_token(sub="sub_verified_legacy"))
            res = self.client.get("/api/me/")
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.data["username"], "legacy_admin")
            self.assertTrue(AuditLog.objects.filter(actor=legacy, action="LEGACY_OWNER_CLAIMED").exists())

    def test_public_endpoints_remain_accessible(self):
        self.client.credentials()
        self.assertEqual(self.client.get("/api/track/invalid-token/").status_code, 404)
        self.assertEqual(self.client.post("/api/whatsapp/incoming/", {}).status_code, 403)

    @override_settings(WHATSAPP_SHOP_CODE="AVC", CONNECTOR_API_KEY="test-connector-key")
    def test_whatsapp_status_connect_and_send_receive_for_avc(self):
        shop = Shop.objects.create(name="AV StitchFlow", code="AVC")
        owner = User.objects.create_user(username="shailesh123", email="shailesh91199477@gmail.com")
        ClerkIdentity.objects.create(user=owner, clerk_user_id="sub_avc_owner", email="shailesh91199477@gmail.com")
        ShopMember.objects.create(user=owner, shop=shop, role="OWNER", status="ACTIVE")

        self._auth(make_token(sub="sub_avc_owner"), workspace_id=shop.id)

        with patch("core.whatsapp.status", return_value={"connected": True, "phone": "919999999999"}):
            res = self.client.get("/api/whatsapp/status/")
            self.assertEqual(res.status_code, 200)
            self.assertTrue(res.data["connected"])

        with patch("core.whatsapp.connect", return_value={"connected": False, "qr": "data:image/png;base64,QR"}):
            res = self.client.post("/api/whatsapp/connect/", {}, format="json")
            self.assertEqual(res.status_code, 200)
            self.assertIn("qr", res.data)

        # Incoming webhook
        self.client.credentials(HTTP_X_API_KEY="test-connector-key")
        inc = self.client.post(
            "/api/whatsapp/incoming/",
            {"from": "+919876543210", "text": "Hello", "message_id": "msg_1"},
            format="json",
        )
        self.assertEqual(inc.status_code, 200)

        # Send reply via ConversationViewSet
        self._auth(make_token(sub="sub_avc_owner"), workspace_id=shop.id)
        convs = self.client.get("/api/conversations/").data
        self.assertGreaterEqual(len(convs), 1)
        conv_id = convs[0]["id"]
        with patch("core.whatsapp.send_text", return_value={"ok": True, "id": "out_1"}):
            rep = self.client.post(f"/api/conversations/{conv_id}/reply/", {"text": "Hi!"}, format="json")
            self.assertEqual(rep.status_code, 200)
