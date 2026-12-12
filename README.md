# 🧵 AV StitchFlow – Simple Tailor Shop Management System

A modern tailor shop management system built to simplify daily shop operations, manage customers and orders, track garment progress, and communicate with customers through WhatsApp.

AV StitchFlow combines a Django REST API, Next.js frontend, PostgreSQL database, WhatsApp integration using Baileys, and Groq-powered AI replies.

---

## 📌 Overview

AV StitchFlow helps tailor shops manage their complete order lifecycle from order creation to final delivery.

The system provides:

- Customer and order management.
- Multiple garments under a single order.
- Garment photo uploads.
- Unique order numbers.
- Public order tracking links.
- Order status history.
- Automatic WhatsApp notifications.
- WhatsApp customer conversations.
- AI Auto and Human chat modes.
- Hindi and English support.

**Core principle:** Django owns the business logic and all important application decisions. The WhatsApp connector only manages the WhatsApp connection and relays messages.

---

## ✨ Key Features

| Feature | Description |
|---|---|
| Customer Management | Create, view and update customers. |
| Order Management | Create and manage tailor shop orders. |
| Multiple Garments | Add multiple garments to one order. |
| Garment Photos | Attach optional garment photographs. |
| Unique Order Number | Automatically generated order numbers. |
| Order Tracking | Shareable public tracking links. |
| Status History | Track every order status change. |
| WhatsApp Notifications | Automatic customer updates. |
| Notification Retry | Retry failed notifications. |
| WhatsApp Inbox | Manage customer conversations. |
| AI Auto Replies | Generate replies using Groq AI. |
| Human Mode | Allow manual conversation management. |
| Language Support | Hindi and English interface support. |
| Dashboard | View shop-related information and statistics. |

### Order Status Lifecycle

Orders support the following statuses:

1. RECEIVED
2. CUTTING
3. STITCHING
4. READY
5. DELIVERED

Customers can receive WhatsApp updates as their order progresses.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | Tailwind CSS |
| Backend | Python, Django, Django REST Framework |
| Database | PostgreSQL |
| Development Database | SQLite (test/development configuration) |
| Authentication | Django Token Authentication |
| WhatsApp | Node.js, Express, Baileys |
| AI Integration | Groq API |
| API Communication | REST API, JSON |
| Containerization | Docker, Docker Compose |
| Version Control | Git, GitHub |

---

## 🏗️ System Architecture

AV StitchFlow follows a backend-controlled architecture.

The frontend communicates with Django through REST APIs. Django manages application logic, database operations, order status changes, notification records and AI interactions.

The Baileys connector is a separate Node.js service responsible for maintaining the WhatsApp socket.

```mermaid
flowchart TD
    A[Browser / Customer] --> B[Next.js Frontend]
    B -->|REST API / Token| C[Django REST Backend]

    C <--> D[(PostgreSQL Database)]

    C -->|Send Message| E[Baileys Connector]
    E <--> F[WhatsApp]

    F -->|Incoming Message| E
    E -->|Webhook + Shared Secret| C

    C -->|AI Context Request| G[Groq API]
    G -->|Generated Reply| C
```

### Architecture Responsibilities

**Next.js Frontend**
- User interface and navigation.
- Customer and order management screens.
- Dashboard and inbox.
- API communication.
- Tracking page.

**Django Backend**
- Business logic and validation.
- Authentication and authorization.
- Shop-level data access.
- Order and customer management.
- Notification management.
- WhatsApp message orchestration.
- AI conversation handling.

**PostgreSQL**
- Persistent application data.
- Customer and order records.
- Conversations and messages.
- Notification and status history.

**Baileys Connector**
- Maintains WhatsApp connection.
- Handles QR-based device linking.
- Relays incoming messages to Django.
- Sends messages requested by Django.
- Stores WhatsApp session data in its private volume.

**Groq AI**
- Generates customer conversation replies.
- Uses the context supplied by Django.
- Does not independently modify application data.

---

## 🔄 Order Management Workflow

```mermaid
flowchart TD
    A[Owner Logs In] --> B[Create Customer]
    B --> C[Create Order]
    C --> D[Add Garments]
    D --> E[Generate Order Number]
    E --> F[Generate Tracking Token]
    F --> G[Save Order]
    G --> H[Send Received Notification]

    H --> I[Cutting]
    I --> J[Stitching]
    J --> K[Ready for Pickup]
    K --> L[Delivered]

    I --> M[Status History]
    J --> M
    K --> M
    L --> M
```

### Order Tracking

Each order has a unique order number, for example:

`AVC-2026-0001`

The customer can use a public tracking link to view customer-visible order information.

Tracking tokens are stored as hashes in the database. The original token is provided when the link is generated and is not stored in plain text.

The owner can generate a new tracking link when required. Regenerating a link invalidates the previous token.

---

## 📲 WhatsApp Integration

AV StitchFlow uses the Baileys library to connect a WhatsApp account.

### Connection Process

1. Start the WhatsApp connector.
2. Open the application settings.
3. Select Show QR.
4. Open WhatsApp on the shop's phone.
5. Navigate to Linked Devices.
6. Scan the displayed QR code.
7. Wait for the connection to become active.

### Automatic Order Notifications

The system supports status notifications for:

| Order Status | WhatsApp Message |
|---|---|
| RECEIVED | Order received successfully |
| CUTTING | Cutting has started |
| STITCHING | Stitching is in progress |
| READY | Order is ready for pickup |
| DELIVERED | Order has been delivered |

Notifications are logged against orders and protected against duplicate sends for the same order and notification type.

Failed notifications can be retried.

### WhatsApp Message Flow

```mermaid
sequenceDiagram
    participant U as Owner
    participant F as Next.js
    participant D as Django
    participant DB as PostgreSQL
    participant C as Baileys Connector
    participant W as WhatsApp

    U->>F: Change Order Status
    F->>D: POST set_status
    D->>DB: Validate and Save Status
    D->>DB: Create Status History
    D->>DB: Create Notification Record
    D->>C: Request Message Send
    C->>W: Send WhatsApp Message
    W-->>C: Send Result
    C-->>D: Return Result
    D->>DB: Update Notification Status
```

---

## 🤖 AI Auto and Human Conversation Modes

The inbox supports two conversation modes.

| Mode | Behaviour |
|---|---|
| AI | Groq-powered AI replies to supported customer messages. |
| HUMAN | Manual replies are controlled by the shop owner. |

### Conversation Workflow

```mermaid
flowchart TD
    A[Incoming WhatsApp Message] --> B[Django Receives Message]
    B --> C{Conversation Mode}
    C -->|AI| D[Prepare Customer Context]
    D --> E[Groq API]
    E --> F[Generate Reply]
    F --> G[Send Reply Through Connector]

    C -->|HUMAN| H[Notify Owner]
    H --> I[Owner Sends Manual Reply]
    I --> G

    G --> J[Save Message]
```

### AI Limitations

- AI uses the sender's own last five orders as its supported order context.
- AI is designed for answering customer questions.
- AI does not modify orders or other application data.
- Questions about unsupported information, including prices and payments, are handed to the tailor.

---

## 🗄️ Database Design

The application uses Django models with relational database relationships.

| Model | Purpose |
|---|---|
| Shop | Stores shop information. |
| ShopMember | Connects users with shops. |
| Customer | Stores customer information. |
| Order | Stores order details and tracking information. |
| OrderItem | Stores garments belonging to an order. |
| StatusHistory | Stores order status changes. |
| Notification | Tracks outgoing notifications. |
| Conversation | Stores conversation mode and attention state. |
| Message | Stores WhatsApp conversation messages. |

### Important Relationships

- A shop has customers and orders.
- A customer can have multiple orders.
- An order can contain multiple garments.
- An order can have multiple status history records.
- An order can have multiple notification records.
- A conversation belongs to a shop and customer.
- A conversation contains multiple messages.

Unique constraints help prevent duplicate shop/customer records, order numbers, notification types and WhatsApp message IDs.

---

## 🔌 API Overview

API base path:

`/api/`

Authenticated API requests use:

```http
Authorization: Token YOUR_AUTH_TOKEN
```

### Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/login/` | Login |
| POST | `/api/auth/logout/` | Logout |
| GET | `/api/me/` | Current user information |
| GET | `/api/dashboard/` | Dashboard data |

### Customer APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/customers/` | List customers |
| POST | `/api/customers/` | Create customer |
| PATCH | `/api/customers/{id}/` | Update customer |

Creating a customer with an existing mobile number within the same shop returns the existing customer.

### Order APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/orders/` | List orders |
| POST | `/api/orders/` | Create order |
| GET | `/api/orders/{id}/` | Retrieve order |
| POST | `/api/orders/{id}/set_status/` | Update order status |
| POST | `/api/orders/{id}/regenerate_tracking/` | Generate a new tracking link |
| POST | `/api/orders/{id}/items/{item}/photo/` | Upload garment photo |
| POST | `/api/orders/{id}/notifications/{n}/retry/` | Retry notification |

### Conversation APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/conversations/` | List conversations |
| GET | `/api/conversations/{id}/messages/` | Get messages |
| POST | `/api/conversations/{id}/reply/` | Send manual reply |
| POST | `/api/conversations/{id}/mode/` | Change AI/Human mode |

Example mode request:

```json
{
  "mode": "AI"
}
```

Supported values: `AI` and `HUMAN`.

### WhatsApp APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/whatsapp/status/` | Check connection status |
| POST | `/api/whatsapp/connect/` | Connect WhatsApp |
| POST | `/api/whatsapp/disconnect/` | Disconnect WhatsApp |
| POST | `/api/whatsapp/incoming/` | Receive connector messages |

The incoming endpoint is intended for the connector and uses an API key/shared-secret mechanism.

### Public Tracking API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/track/{token}/` | Public order tracking |

Only customer-visible information should be exposed through public tracking.

*Note: Refer to the actual Django URL configuration for exact request fields, response schemas and error codes.*

---

## 📁 Project Structure

The main project is organized into three major application areas:

```text
AV-StitchFlow-Management/
│
├── backend/
│   ├── config/
│   ├── core/
│   ├── manage.py
│   ├── requirements.txt
│   └── Dockerfile
│
├── frontend/
│   ├── app/
│   ├── components/
│   ├── features/
│   ├── public/
│   ├── package.json
│   └── ...
│
├── whatsapp-connector/
│   ├── index.js
│   ├── package.json
│   └── ...
│
├── docs/
│
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

*The tree is a high-level overview. Actual filenames and folders may vary with the current codebase.*

---

## ⚙️ Environment Configuration

Create a local `.env` file using the provided example:

```powershell
Copy-Item .env.example .env
```

Configure the environment variables required by the project.

Important configuration areas include:

- Django secret key.
- Database connection.
- Debug and allowed hosts.
- Frontend URL and CORS settings.
- WhatsApp connector URL and shared secret.
- WhatsApp session storage.
- Groq API key.
- Connector shop configuration.

Never commit the real `.env` file or expose credentials.

See `.env.example` for the exact variable names and expected configuration.

---

## 💻 Local Installation – Windows

### Prerequisites

Install the following:

- Python
- Node.js and npm
- PostgreSQL
- Git

### 1. Clone the Repository

```powershell
git clone https://github.com/SKM2227229725/AV-StitchFlow-Management.git

cd "AV-StitchFlow-Management"
```

### 2. Create Environment File

```powershell
Copy-Item .env.example .env
```

Fill in the required configuration values.

### 3. Setup PostgreSQL

Create the database:

```sql
CREATE DATABASE stitchflow;
```

Configure the database credentials in `.env`.

### 4. Setup Django Backend

```powershell
cd backend

python -m venv venv

.\venv\Scripts\Activate.ps1

python -m pip install -r requirements.txt
```

Configure the environment variables in your PowerShell session or through the project's supported environment-loading mechanism.

Run migrations:

```powershell
python manage.py migrate
```

Create the shop owner:

```powershell
python manage.py setup_shop --username owner --password "YOUR_PASSWORD" --shop-name "AV-CLOTHS" --code AVC --phone "+91XXXXXXXXXX"
```

Start Django:

```powershell
python manage.py runserver 0.0.0.0:8000
```

Backend URL:

`http://127.0.0.1:8000/`

### 5. Setup WhatsApp Connector

Open another PowerShell terminal:

```powershell
cd whatsapp-connector

npm install

npm start
```

Make sure the connector's required environment variables are configured.

Open application settings and scan the WhatsApp QR code using Linked Devices.

### 6. Setup Frontend

Open another terminal:

```powershell
cd frontend

npm install

npm run dev
```

Frontend URL:

`http://localhost:3000`

---

## 🧪 Testing

### Backend Tests

Run from the backend directory:

```powershell
python manage.py check
python manage.py test
```

SQLite-based test configuration:

```powershell
$env:USE_SQLITE = "1"
$env:DEBUG = "1"

python manage.py test
```

### Frontend Tests

Run from the frontend directory:

```powershell
npm test
npm run typecheck
npm run build
```

Run the available checks before submitting changes.

---

## 🐳 Docker Deployment

The project includes Docker-based deployment configuration.

Create and configure the environment file:

```bash
cp .env.example .env
```

Configure production secrets and database settings before starting services.

Build and start:

```bash
docker compose up -d --build
```

Check running services:

```bash
docker compose ps
```

View logs:

```bash
docker compose logs -f
```

### Production Deployment Recommendations

- Use HTTPS through Caddy or Nginx.
- Keep Django `DEBUG=False`.
- Use a strong, unique Django `SECRET_KEY`.
- Configure allowed hosts and CORS correctly.
- Use PostgreSQL for persistent production data.
- Do not expose the WhatsApp connector port publicly.
- Store WhatsApp sessions on a private persistent volume.
- Protect media files behind the appropriate access controls.
- Back up PostgreSQL and media files.
- Back up the WhatsApp session volume securely.

### Persistent Volumes

Important data to protect:

| Volume | Purpose |
|---|---|
| `pgdata` | PostgreSQL database |
| `media` | Uploaded garment photographs |
| `wa_session` | WhatsApp session data |

---

## 🔐 Security Considerations

AV StitchFlow includes security-related mechanisms such as:

- Token-based API authentication.
- Shop-scoped data access.
- Hashed public tracking tokens.
- Tracking token regeneration.
- Duplicate notification protection.
- Connector-to-backend shared-secret validation.
- Environment-based configuration.
- Private WhatsApp session volume.

### Important Security Limitations

- Baileys is an unofficial WhatsApp integration.
- WhatsApp may restrict or ban numbers using unofficial integrations.
- Session credentials are stored in a private volume but are not encrypted at rest.
- Uploaded media paths should be protected through production proxy and access configuration.
- Production secrets must never be