
import os
from pathlib import Path
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent

# Load environment variables from project root .env
ENV_FILE = BASE_DIR.parent / ".env"

if ENV_FILE.exists():
    for line in ENV_FILE.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(
                key.strip(),
                value.strip().strip('"').strip("'")
            )

env = os.environ.get

DEBUG = env("DEBUG", "0") == "1"

SECRET_KEY = env("SECRET_KEY", "dev-insecure-change-me")

if not DEBUG and SECRET_KEY.startswith("dev-insecure"):
    raise ImproperlyConfigured("Set SECRET_KEY in the environment.")

ALLOWED_HOSTS = env(
    "ALLOWED_HOSTS",
    "localhost,127.0.0.1"
).split(",")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework.authtoken",
    "corsheaders",
    "core",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

TEMPLATES = [{
    "BACKEND": "django.template.backends.django.DjangoTemplates",
    "DIRS": [],
    "APP_DIRS": True,
    "OPTIONS": {
        "context_processors": [
            "django.template.context_processors.request",
            "django.contrib.auth.context_processors.auth",
            "django.contrib.messages.context_processors.messages",
        ]
    },
}]

if env("USE_SQLITE") == "1":
    # Used for local tests only
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": env("POSTGRES_DB", "stitchflow"),
            "USER": env("POSTGRES_USER", "stitchflow"),
            "PASSWORD": env("POSTGRES_PASSWORD", ""),
            "HOST": env("POSTGRES_HOST", "localhost"),
            "PORT": env("POSTGRES_PORT", "5432"),
        }
    }

LANGUAGE_CODE = "en-us"
TIME_ZONE = env("TIME_ZONE", "Asia/Kolkata")
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "media/"
MEDIA_ROOT = Path(
    env("MEDIA_ROOT", str(BASE_DIR / "media"))
)

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
DATA_UPLOAD_MAX_MEMORY_SIZE = 8 * 1024 * 1024

from corsheaders.defaults import default_headers

FRONTEND_URL = env(
    "FRONTEND_URL",
    "http://localhost:3000"
).rstrip("/")

CORS_ALLOWED_ORIGINS = [FRONTEND_URL]
CORS_ALLOW_HEADERS = list(default_headers) + [
    "x-workspace-id",
]

CLERK_ISSUER = env("CLERK_ISSUER", "").rstrip("/")
CLERK_JWKS_URL = env("CLERK_JWKS_URL", "")
CLERK_SECRET_KEY = env("CLERK_SECRET_KEY", "")
_azp_raw = env("CLERK_AUTHORIZED_PARTIES", FRONTEND_URL)
CLERK_AUTHORIZED_PARTIES = [p.strip().rstrip("/") for p in _azp_raw.split(",") if p.strip()]
LEGACY_OWNER_EMAIL = env("LEGACY_OWNER_EMAIL", "").strip().lower()
LEGACY_TOKEN_AUTH = env("LEGACY_TOKEN_AUTH", "0") == "1"

if not DEBUG:
    _missing = [
        k for k, v in (
            ("CLERK_ISSUER", CLERK_ISSUER),
            ("CLERK_JWKS_URL", CLERK_JWKS_URL),
            ("CLERK_SECRET_KEY", CLERK_SECRET_KEY),
            ("FRONTEND_URL", FRONTEND_URL),
        ) if not v
    ]
    if _missing:
        raise RuntimeError(f"Missing required production Clerk settings: {', '.join(_missing)}")

_auth_classes = ["core.authentication.ClerkJWTAuthentication"]
if LEGACY_TOKEN_AUTH:
    _auth_classes.append("rest_framework.authentication.TokenAuthentication")

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": _auth_classes,
    "DEFAULT_PERMISSION_CLASSES": [
        "core.permissions.IsShopMember"
    ],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.ScopedRateThrottle"
    ],
    "DEFAULT_THROTTLE_RATES": {
        "track": "30/min",
        "login": "10/min",
        "contact": "5/hour",
        "workspace_create": "5/hour",
    },
}

TRACKING_TOKEN_SECRET = env(
    "TRACKING_TOKEN_SECRET",
    SECRET_KEY
)

# WhatsApp (Baileys) connector
WHATSAPP_CONNECTOR_URL = env(
    "WHATSAPP_CONNECTOR_URL",
    "http://localhost:3001"
).rstrip("/")

CONNECTOR_API_KEY = env("CONNECTOR_API_KEY", "")

WHATSAPP_SHOP_CODE = env(
    "WHATSAPP_SHOP_CODE",
    ""
)

# Groq
GROQ_API_KEY = env("GROQ_API_KEY", "")
GROQ_MODEL = env(
    "GROQ_MODEL",
    "llama-3.3-70b-versatile"
)

# Contact Form Email Configuration
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"

EMAIL_HOST = env("EMAIL_HOST", "smtp.gmail.com")
EMAIL_PORT = int(env("EMAIL_PORT", "587"))
EMAIL_USE_TLS = True
EMAIL_USE_SSL = False

EMAIL_HOST_USER = env("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", "")

DEFAULT_FROM_EMAIL = EMAIL_HOST_USER

CONTACT_RECEIVER_EMAIL = env(
    "CONTACT_RECEIVER_EMAIL",
    "shailesh91199477@gmail.com"
)
