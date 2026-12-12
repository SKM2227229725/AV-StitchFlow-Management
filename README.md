# AV StitchFlow – simple tailor shop management

Django + DRF + PostgreSQL backend · Next.js/TypeScript/Tailwind frontend · minimal Baileys connector · Groq AI replies.

## Architecture
```
Browser (Next.js) ──REST/Token──▶ Django (all data + logic) ──▶ PostgreSQL
                                   │  ▲                       ──▶ Groq API (read-only context)
                      /send,/status│  │ /whatsapp/incoming (shared secret)
                                   ▼  │
                          Baileys connector (Node, stateless logic; session on a private volume)
```
Django owns every decision. The connector only holds the WhatsApp socket: it relays incoming messages to Django and sends what Django tells it. It is not reachable from the browser; session credentials never leave its volume.

SRS handling: the SRS stack (Express/MongoDB/Clerk/Cloudinary) and the full garment/tailor workflow were replaced, by decision, with the simple scope. Kept from the SRS: shop-scoped data, unique order numbers (`AVC-2026-0001`), hashed random tracking tokens with revoke/regenerate and rate limiting, status history, notification log with duplicate protection and retry, no hard deletes, customer-visible data only on the tracking page, Hindi/English.

## Models
Shop, ShopMember(user→shop), Customer(unique shop+mobile), Order(unique shop+number, token_hash), OrderItem(multiple garments + optional photo), StatusHistory, Notification(unique order+kind), Conversation(mode AI/HUMAN, needs_attention), Message(unique conversation+wa_id).

## API (`/api`, header `Authorization: Token …`)
- `POST auth/login/` · `POST auth/logout/` · `GET me/` · `GET dashboard/`
- `GET|POST customers/` (POST on an existing mobile returns the existing customer) · `PATCH customers/{id}/`
- `GET|POST orders/` · `GET orders/{id}/` · `POST orders/{id}/set_status/` · `POST orders/{id}/regenerate_tracking/` · `POST orders/{id}/items/{item}/photo/` · `POST orders/{id}/notifications/{n}/retry/`
- `GET conversations/` · `GET conversations/{id}/messages/` · `POST conversations/{id}/reply/` · `POST conversations/{id}/mode/` `{mode: AI|HUMAN}`
- `GET whatsapp/status/` · `POST whatsapp/connect/` `{force?}` · `POST whatsapp/disconnect/`
- `POST whatsapp/incoming/` (connector only, `x-api-key`)
- Public: `GET track/{token}/`

## Environment variables
See `.env.example`. Never commit `.env`. Production refuses to start with the default `SECRET_KEY`.

## Run locally
```bash
# 1. PostgreSQL
createdb stitchflow            # or use docker compose up db
# 2. Backend
cd backend && pip install -r requirements.txt
export $(grep -v '^#' ../.env | xargs)
python manage.py migrate
python manage.py setup_shop --username owner --password '…' --shop-name "AV-CLOTHS" --code AVC --phone +91XXXXXXXXXX
python manage.py runserver 8000
# 3. Connector
cd whatsapp-connector && npm install && npm start
# 4. Frontend
cd frontend && npm install && npm run dev      # http://localhost:3000
```
Tests: `cd backend && USE_SQLITE=1 DEBUG=1 python manage.py test` · `cd frontend && npm test && npm run typecheck && npm run build`

## Deployment
- `cp .env.example .env`, fill secrets, `docker compose up -d --build` (Postgres + Django + connector). Put HTTPS (Caddy/nginx) in front of Django; serve `/media/` through it. Do **not** publish the connector port.
- Frontend: Vercel or `npm run build && npm start`, with `NEXT_PUBLIC_API_URL` pointing to the public API and Django `FRONTEND_URL` set to the site URL (used for CORS and tracking links).
- Back up the `pgdata`, `media` and `wa_session` volumes.

## Using it
Log in → Settings → *Show QR* → WhatsApp ▸ Linked Devices ▸ Link a Device → scan. Save an order: the customer gets the confirmation. Changing status to *Ready for Pickup* sends the ready message once. Inbox: AI answers while *AI Auto*; sending a reply (or typing on the phone) switches to *Human*; only **Resume AI** switches back.

## ⚠ Limitations
- **Baileys is unofficial.** WhatsApp may restrict or ban the linked number; use a dedicated shop number. The SRS recommends the official Cloud API for production; Django's `core/whatsapp.py` is the only place to swap.
- One connector = one WhatsApp number = the shop named in `WHATSAPP_SHOP_CODE`. Multi-shop WhatsApp needs one connector per shop.
- Session credentials are protected by the private volume, not encrypted at rest.
- Messages are sent inside the request (up to 15 s wait if WhatsApp is slow); failures are logged and retryable, never roll back the order. No background queue.
- Tracking links are stored hashed, so they can only be shown once at creation; use *Make new link* later (this invalidates the old link). Retrying a failed confirmation also issues a fresh link.
- Newer WhatsApp “LID” chats are only handled when Baileys supplies the phone number.
- Garment photos are served by Django under unguessable-less paths; keep `/media/` behind your proxy if photos are sensitive.
- AI never edits data; it answers only from the sender's own last 5 orders. Prices/payments are not stored, so such questions are handed to the tailor.
- Single owner login per shop (no staff roles); no pagination on lists.
