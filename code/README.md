# GGI Backend Test

A secure, production-grade backend system built with TypeScript, Express.js v5, and PostgreSQL. The project follows Domain-Driven Design (DDD) and Clean Architecture principles, with Auth0 providing OAuth2/OpenID Connect authentication.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Architecture Decisions](#architecture-decisions)
- [Security Model](#security-model)
- [API Reference](#api-reference)
- [Prerequisites](#prerequisites)
- [Setup Instructions](#setup-instructions)
- [Running the Application](#running-the-application)
- [Testing](#testing)
- [Linting and Formatting](#linting-and-formatting)
- [Project Structure](#project-structure)

---

## Architecture Overview

The system is organized into two bounded contexts (modules), each fully encapsulated with its own domain, infrastructure, and interface layers:

1. **AI Chat Module** -- Accepts user questions, returns mocked OpenAI-style responses, and enforces monthly usage quotas. Free tier provides 3 messages per month. Subscription bundles extend the quota (Basic: 10, Pro: 100, Enterprise: unlimited). Quota deduction is atomic and concurrent-safe, performed inside database transactions.

2. **Subscription Bundle Module** -- Full CRUD lifecycle for subscriptions with Monthly and Yearly billing cycles. Supports auto-renewal with simulated payment processing (random 20% failure rate). Cancellation transitions a subscription to inactive status while preserving history.

### Tech Stack

| Layer             | Technology                         |
| ----------------- | ---------------------------------- |
| Language          | TypeScript 5.x (strict mode)      |
| Runtime           | Node.js 18+                        |
| Framework         | Express.js v5                      |
| Database          | PostgreSQL                         |
| ORM               | Prisma v5                          |
| Authentication    | Auth0 (OAuth2 / OIDC)             |
| Validation        | Zod v4                             |
| Logging           | Winston (structured JSON)          |
| Token Verification| jose (JWKS-based JWT verification) |

---

## Architecture Decisions

### Domain-Driven Design / Clean Architecture

The codebase enforces a strict layered architecture with unidirectional dependency flow:

```
Interface (Controllers) --> Domain (Entities, Services, Policies) <-- Infrastructure (Repositories, DB)
```

- **Domain layer** contains entities, value objects, repository interfaces (contracts), domain services, and policies. It has zero infrastructure dependencies.
- **Infrastructure layer** implements repository interfaces using Prisma, manages database access, and provides concrete adapters for external concerns (Auth0, logging, configuration).
- **Interface layer** contains Express route handlers (controllers) that orchestrate domain services and translate HTTP concerns into domain operations.

### Bounded Contexts

Each module (`chat`, `subscriptions`) is a self-contained bounded context with its own domain model, repository interfaces, and infrastructure implementations. Cross-module communication, if needed, happens through well-defined service interfaces -- never through direct database access across module boundaries.

### Repository Pattern

All data access is abstracted behind repository interfaces defined in the domain layer. Prisma implementations live in the infrastructure layer. This allows the domain to remain persistence-agnostic and makes unit testing straightforward -- repositories are easily mocked.

### Policy Objects

Business rules and access control are encapsulated in policy objects (`QuotaPolicy`, `SubscriptionPolicy`) within the domain layer. These policies enforce both authorization (role-based access) and business invariants (quota limits, subscription state transitions) at the entity level, independent of the HTTP layer.

### External Authentication Provider

Authentication is fully delegated to Auth0. The backend performs no custom credential storage, password hashing, or token issuance. It verifies Auth0-issued JWTs server-side using JWKS endpoints, validating issuer, audience, and expiry claims.

### Path Aliases

TypeScript path aliases (`@shared/*`, `@modules/*`) are configured in `tsconfig.json` and mirrored in `jest.config.js` via `moduleNameMapper` to keep imports clean and decouple modules from filesystem layout.

---

## Security Model

Security is implemented as a defense-in-depth strategy with multiple independent layers. No single mechanism is relied upon in isolation.

### Authentication: Auth0 (OAuth2 / OIDC)

- The backend does **not** implement its own authentication. Auth0 handles all credential management, MFA, and token issuance.
- The `POST /api/v1/auth/callback` endpoint exchanges an Auth0 authorization code for tokens, creates/updates the local user record, and establishes a server-side session.
- The `POST /api/v1/auth/logout` endpoint invalidates the server-side session.

### Token Verification (JWKS)

- Every protected request must include a valid Auth0-issued JWT in the `Authorization: Bearer <token>` header.
- The server verifies the JWT signature against Auth0's JWKS (JSON Web Key Set) endpoint, and validates the `iss` (issuer), `aud` (audience), and `exp` (expiry) claims.
- Tokens are verified using the `jose` library -- no shared secrets are used for JWT validation.

### Session-Bound Token Enforcement

**Token possession alone is NOT sufficient for access.** Each access token is SHA-256 hashed and stored in a `UserSession` record in the database at login time. On every protected request, the middleware:

1. Verifies the JWT signature and claims (as above).
2. Computes the SHA-256 hash of the presented token.
3. Looks up a matching, non-expired session in the `user_sessions` table.
4. Rejects the request if no valid session is found.

This means that even a cryptographically valid JWT will be rejected if the session has been invalidated (e.g., after logout), providing server-side revocation capability that pure stateless JWTs lack.

### Replay Attack Prevention (Nonce + Timestamp)

Every protected request must include two headers:

- `X-Request-Nonce` -- A unique, single-use identifier (e.g., UUID v4).
- `X-Request-Timestamp` -- The current Unix timestamp in milliseconds.

The server enforces:

- **Timestamp validation**: The timestamp must be within a 5-minute window of the server's clock. Requests outside this window are rejected.
- **Nonce uniqueness**: Each nonce is stored in the `used_nonces` table after use. If a nonce has been seen before, the request is rejected.

This prevents captured requests from being replayed, even if the attacker possesses a valid token and session.

### Role-Based Access Control (RBAC)

Two roles are defined: `user` and `admin`.

Access control is enforced at **two independent levels**:

1. **Controller level** -- Middleware guards (`requireRole('admin')`) reject requests before they reach domain logic.
2. **Domain policy level** -- Policy objects (`QuotaPolicy`, `SubscriptionPolicy`) perform entity-level access checks. Even if middleware is misconfigured, the domain layer independently verifies that the requesting user has the right to perform the operation.

This dual enforcement ensures that authorization cannot be bypassed by a single point of failure.

### HTTP Security Headers (Helmet)

Helmet sets secure HTTP response headers including:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Strict-Transport-Security` (HSTS)
- `X-XSS-Protection`
- Content Security Policy headers

### CORS

Cross-Origin Resource Sharing is restricted to configured origins via the `CORS_ORIGIN` environment variable. Credentials are handled according to the CORS policy.

### Rate Limiting

Tiered rate limiting is applied per-IP and per-user:

| Scope          | Limit            |
| -------------- | ---------------- |
| Authentication | 20 requests / 15 min |
| Chat           | 30 requests / min    |
| Subscriptions  | 20 requests / min    |
| Global         | 200 requests / 15 min|

Rate limiting uses `express-rate-limit` and is applied before route handlers.

### Input Validation (Zod)

All request bodies are validated against strict Zod schemas before reaching controllers. Unknown fields are explicitly rejected -- no unexpected data passes through.

### XSS Sanitization

User-supplied string inputs are sanitized using the `xss` library to strip potentially malicious HTML/JavaScript before storage or processing.

### Additional Protections

| Protection                    | Description                                                            |
| ----------------------------- | ---------------------------------------------------------------------- |
| **HPP**                       | HTTP Parameter Pollution protection via the `hpp` middleware           |
| **Request Size Limits**       | Request bodies are capped at 10kb to prevent payload-based attacks     |
| **Content-Type Validation**   | Mutation endpoints (POST, PUT, PATCH) enforce `application/json` only  |
| **Request Timeouts**          | 30-second global timeout prevents slow-loris and hanging connections   |

---

## API Reference

All protected endpoints require:
- `Authorization: Bearer <token>` header
- `X-Request-Nonce: <uuid>` header
- `X-Request-Timestamp: <unix-ms>` header

### Public

| Method | Endpoint    | Description          |
| ------ | ----------- | -------------------- |
| GET    | `/health`   | Health check         |

### Authentication

| Method | Endpoint                  | Description                          |
| ------ | ------------------------- | ------------------------------------ |
| POST   | `/api/v1/auth/callback`   | Auth0 authorization code exchange    |
| POST   | `/api/v1/auth/logout`     | Session invalidation                 |

### Chat (Authenticated)

| Method | Endpoint            | Description                    |
| ------ | ------------------- | ------------------------------ |
| POST   | `/api/v1/chat`      | Send a chat message            |
| GET    | `/api/v1/chat`      | List user's chat messages      |
| GET    | `/api/v1/chat/:id`  | Get a specific chat message    |

### Subscriptions (Authenticated)

| Method | Endpoint                                       | Description                |
| ------ | ---------------------------------------------- | -------------------------- |
| POST   | `/api/v1/subscriptions`                        | Create a subscription      |
| GET    | `/api/v1/subscriptions`                        | List user's subscriptions  |
| GET    | `/api/v1/subscriptions/:id`                    | Get a specific subscription|
| POST   | `/api/v1/subscriptions/:id/cancel`             | Cancel a subscription      |
| PATCH  | `/api/v1/subscriptions/:id/auto-renew`         | Toggle auto-renewal        |

### Admin

| Method | Endpoint                                       | Description                |
| ------ | ---------------------------------------------- | -------------------------- |
| GET    | `/metrics`                                     | Application metrics        |
| POST   | `/api/v1/subscriptions/admin/process-renewals` | Process subscription renewals |

---

## Prerequisites

Before setting up the project, ensure you have:

- **Node.js** >= 18.0.0
- **npm** >= 9.0.0
- **PostgreSQL** >= 14.0 (running and accessible)
- **Auth0 Account** with a configured application (Regular Web Application) and API

---

## Setup Instructions

### 1. Clone the Repository

```bash
git clone <repository-url>
cd "Backend Task"
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy the example environment file and fill in your values:

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
# Server
PORT=3000
NODE_ENV=development

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/ggi_backend?schema=public

# Auth0
AUTH0_DOMAIN=your-tenant.auth0.com
AUTH0_AUDIENCE=https://api.ggi-backend.com
AUTH0_CLIENT_ID=your-client-id
AUTH0_CLIENT_SECRET=your-client-secret

# Security
CORS_ORIGIN=http://localhost:3000
REQUEST_SIGNING_SECRET=your-signing-secret-min-32-chars-long

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

**Auth0 Setup Notes:**
- `AUTH0_DOMAIN` -- Your Auth0 tenant domain (e.g., `my-app.us.auth0.com`).
- `AUTH0_AUDIENCE` -- The API identifier configured in your Auth0 dashboard.
- `AUTH0_CLIENT_ID` and `AUTH0_CLIENT_SECRET` -- Credentials from your Auth0 application settings.
- Ensure your Auth0 application has the callback URL and logout URL configured to match your deployment.

### 4. Set Up the Database

Create the PostgreSQL database, then run Prisma migrations:

```bash
# Create the database (if not already created)
createdb ggi_backend

# Generate the Prisma client
npx prisma generate

# Run migrations (development)
npm run migrate

# For production deployments, use:
npm run migrate:deploy
```

### 5. Verify Setup

Start the development server and hit the health endpoint:

```bash
npm run dev
# In another terminal:
curl http://localhost:3000/health
```

---

## Running the Application

### Development

```bash
npm run dev
```

Runs the server with `ts-node` and `dotenv`, watching for TypeScript changes. The server starts on the port specified in `.env` (default: 3000).

### Production Build

```bash
npm run build
npm start
```

`npm run build` compiles TypeScript to JavaScript in the `dist/` directory. `npm start` runs the compiled output with Node.js.

### Prisma Studio (Database GUI)

```bash
npx prisma studio
```

Opens a browser-based GUI for inspecting and editing database records.

---

## Testing

Tests are located in the `tests/` directory and use Jest with `ts-jest`.

**Important:** The Auth0 provider is **mocked** in tests, not bypassed. Tests validate the full authentication and authorization flow with controlled mock responses, ensuring that security middleware is exercised.

### Run All Tests

```bash
npm test
```

### Run Unit Tests Only

```bash
npm run test:unit
```

Unit tests cover:
- Domain entity behavior
- Quota calculation logic
- Subscription lifecycle state transitions
- Policy enforcement (QuotaPolicy, SubscriptionPolicy)

### Run Integration Tests Only

```bash
npm run test:integration
```

Integration tests cover:
- Authenticated API request flows
- Rate limiting enforcement
- Security middleware behavior (nonce validation, session checks)
- End-to-end endpoint responses

### Test Coverage

```bash
npx jest --coverage
```

Coverage is collected from all `src/**/*.ts` files (excluding `server.ts`) and output to the `coverage/` directory.

---

## Linting and Formatting

### ESLint

```bash
# Check for lint errors
npm run lint

# Auto-fix lint errors
npm run lint:fix
```

ESLint is configured with `@typescript-eslint` for TypeScript-aware linting, integrated with Prettier to avoid style conflicts.

### Prettier

```bash
# Format all source files
npm run format

# Check formatting without modifying files
npm run format:check
```

---

## Project Structure

```
src/
├── shared/                              # Shared kernel (cross-cutting concerns)
│   ├── domain/                          # Base entities, value objects
│   ├── errors/                          # Structured error hierarchy
│   └── infrastructure/
│       ├── auth/                        # Auth0 callback and logout routes
│       ├── config/                      # Environment variable loading & validation
│       ├── database/                    # Prisma client singleton
│       ├── logging/                     # Winston structured logger
│       └── middleware/                  # Security, rate limiting, auth, validation
│
├── modules/
│   ├── chat/                            # AI Chat bounded context
│   │   ├── domain/
│   │   │   ├── entities/                # ChatMessage, UserQuota
│   │   │   ├── policies/               # QuotaPolicy (access + business rules)
│   │   │   ├── repositories/           # Repository interface contracts
│   │   │   └── services/               # ChatService, MockedAIService
│   │   ├── infrastructure/
│   │   │   └── repositories/           # Prisma repository implementations
│   │   └── interface/
│   │       └── controllers/            # Express route handlers
│   │
│   └── subscriptions/                   # Subscription bounded context
│       ├── domain/
│       │   ├── entities/                # Subscription entity
│       │   ├── policies/               # SubscriptionPolicy
│       │   ├── repositories/           # Repository interface contracts
│       │   └── services/               # SubscriptionService, BillingService
│       ├── infrastructure/
│       │   └── repositories/           # Prisma repository implementations
│       └── interface/
│           └── controllers/            # Express route handlers
│
├── types/                               # TypeScript type augmentations
├── app.ts                               # Express app factory
└── server.ts                            # Entry point and bootstrap

prisma/
└── schema.prisma                        # Database schema definition

tests/
├── unit/                                # Unit tests (domain logic)
└── integration/                         # Integration tests (API + middleware)
```

### Database Schema

The Prisma schema defines six models:

| Model          | Purpose                                                      |
| -------------- | ------------------------------------------------------------ |
| `User`         | Core user record, linked to Auth0 via `externalId`           |
| `ChatMessage`  | Stores question/answer pairs with token usage metadata       |
| `MonthlyUsage` | Tracks free message consumption per user per month           |
| `Subscription` | Subscription lifecycle (tier, billing, status, renewal)      |
| `UserSession`  | Server-side session store with SHA-256 token hashes          |
| `UsedNonce`    | Consumed nonces for replay attack prevention                 |

Roles are defined as a PostgreSQL enum: `user` and `admin`.
Subscription tiers: `Basic`, `Pro`, `Enterprise`.
Billing cycles: `Monthly`, `Yearly`.
Subscription statuses: `active`, `inactive`.

---

## License

ISC
