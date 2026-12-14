import logging
from functools import lru_cache
import jwt
from jwt import PyJWKClient
import requests
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import IntegrityError, transaction
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .models import AuditLog, ClerkIdentity

logger = logging.getLogger(__name__)
User = get_user_model()


@lru_cache(maxsize=4)
def _get_jwk_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_keys=True)


def _fetch_verified_primary_email(clerk_user_id: str) -> str:
    """Fetch the user's verified primary email from Clerk Backend API (cached briefly)."""
    cache_key = f"clerk_verified_email:{clerk_user_id}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    secret = getattr(settings, "CLERK_SECRET_KEY", "")
    if not secret:
        return ""

    try:
        resp = requests.get(
            f"https://api.clerk.com/v1/users/{clerk_user_id}",
            headers={"Authorization": f"Bearer {secret}"},
            timeout=5,
        )
        if resp.status_code != 200:
            return ""
        data = resp.json()
    except Exception:
        return ""

    primary_id = data.get("primary_email_address_id")
    verified_email = ""
    for item in data.get("email_addresses") or []:
        if item.get("id") == primary_id:
            if (item.get("verification") or {}).get("status") == "verified":
                verified_email = (item.get("email_address") or "").strip().lower()
            break

    cache.set(cache_key, verified_email, timeout=60)
    return verified_email


def _sync_clerk_user(clerk_user_id: str):
    """Find or create Django User + ClerkIdentity atomically, with legacy owner claim."""
    identity = ClerkIdentity.objects.select_related("user").filter(clerk_user_id=clerk_user_id).first()
    if identity is not None:
        return identity.user

    verified_email = _fetch_verified_primary_email(clerk_user_id)

    try:
        with transaction.atomic():
            identity = ClerkIdentity.objects.select_related("user").filter(clerk_user_id=clerk_user_id).first()
            if identity is not None:
                return identity.user

            legacy_email = getattr(settings, "LEGACY_OWNER_EMAIL", "")
            if legacy_email and verified_email and verified_email == legacy_email:
                legacy_user = (
                    User.objects.select_for_update(of=("self",))
                    .filter(email__iexact=legacy_email, clerk_identity__isnull=True)
                    .order_by("-is_superuser", "id")
                    .first()
                )
                if legacy_user is not None:
                    ClerkIdentity.objects.create(
                        user=legacy_user,
                        clerk_user_id=clerk_user_id,
                        email=verified_email,
                    )
                    AuditLog.objects.create(
                        actor=legacy_user,
                        action="LEGACY_OWNER_CLAIMED",
                        details={"clerk_user_id": clerk_user_id, "email": verified_email},
                    )
                    return legacy_user

            username = f"clerk_{clerk_user_id}"[:150]
            user, _ = User.objects.get_or_create(
                username=username,
                defaults={"email": verified_email},
            )
            ClerkIdentity.objects.create(
                user=user,
                clerk_user_id=clerk_user_id,
                email=verified_email,
            )
            return user
    except IntegrityError:
        identity = ClerkIdentity.objects.select_related("user").filter(clerk_user_id=clerk_user_id).first()
        if identity is not None:
            return identity.user
        raise AuthenticationFailed("Failed to sync user identity.")


class ClerkJWTAuthentication(BaseAuthentication):
    """Authenticate requests using Clerk-issued RS256 session JWTs."""

    def authenticate(self, request):
        auth_header = request.META.get("HTTP_AUTHORIZATION", "")
        if not auth_header.startswith("Bearer "):
            return None

        token = auth_header[7:].strip()
        if not token:
            raise AuthenticationFailed("Invalid authorization header.")

        jwks_url = getattr(settings, "CLERK_JWKS_URL", "")
        issuer = getattr(settings, "CLERK_ISSUER", "")
        if not jwks_url or not issuer:
            raise AuthenticationFailed("Clerk authentication is not configured.")

        try:
            jwk_client = _get_jwk_client(jwks_url)
            signing_key = jwk_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=["RS256"],
                issuer=issuer,
                leeway=10,
                options={
                    "require": ["exp", "sub", "iss"],
                    "verify_signature": True,
                    "verify_exp": True,
                    "verify_nbf": True,
                    "verify_iss": True,
                    "verify_aud": False,
                },
            )
        except jwt.PyJWTError:
            raise AuthenticationFailed("Invalid or expired token.")
        except Exception:
            raise AuthenticationFailed("Token verification failed.")

        sub = payload.get("sub")
        if not sub or not isinstance(sub, str):
            raise AuthenticationFailed("Token missing subject.")

        allowed_azp = getattr(settings, "CLERK_AUTHORIZED_PARTIES", [])
        if allowed_azp:
            azp = (payload.get("azp") or "").rstrip("/")
            if not azp or azp not in allowed_azp:
                raise AuthenticationFailed("Unauthorized token party.")

        user = _sync_clerk_user(sub)
        return (user, payload)

    def authenticate_header(self, request):
        return 'Bearer realm="api"'
