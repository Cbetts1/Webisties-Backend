# Webisties-Backend

A production-ready Next.js App Router backend with Stripe payments, Prisma ORM, and Vercel deployment.

---

## Folder Structure

```
.
├── app/
│   └── api/
│       ├── checkout/
│       │   └── route.ts          # POST /api/checkout — create Stripe Checkout Session
│       └── webhooks/
│           └── stripe/
│               └── route.ts      # POST /api/webhooks/stripe — Stripe webhook handler
├── lib/
│   └── prisma.ts                 # Singleton Prisma Client
├── prisma/
│   ├── schema.prisma             # User, Product, Order models
│   └── seed.ts                   # Seed script — inserts sample products
├── next.config.js
├── package.json
├── tsconfig.json
└── README.md
```

---

## Environment Variables

Create a `.env` file in the project root (never commit it):

```env
# Stripe
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Database (PostgreSQL connection string)
DATABASE_URL=postgresql://user:password@host:5432/dbname?schema=public

# Public app URL (used in redirect URLs for Checkout)
NEXT_PUBLIC_APP_URL=https://your-app.vercel.app

# SMTP (optional — for transactional email)
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=you@example.com
SMTP_PASS=yourpassword
```

---

## Step-by-Step Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Generate Prisma Client

```bash
npx prisma generate
```

### 3. Run database migrations

```bash
npx prisma migrate dev --name init
```

> For production / Vercel use `npx prisma migrate deploy` instead.

### 4. Seed the database

```bash
npm run prisma:seed
```

This inserts three sample products (Starter, Pro, Enterprise) into the `Product` table.

### 5. Run locally

```bash
npm run dev
```

---

## API Reference

### `POST /api/checkout`

Creates a Stripe Checkout Session and returns the hosted payment URL.

**Request body**

| Field           | Type   | Required | Description                                         |
| --------------- | ------ | -------- | --------------------------------------------------- |
| `priceId`       | string | *        | Stripe Price ID (e.g. `price_xxx`)                  |
| `productId`     | string | *        | Webisties DB Product ID (used to look up priceId)   |
| `quantity`      | number | no       | Defaults to `1`                                     |
| `customerEmail` | string | no       | Pre-fills email on the Checkout page                |
| `successUrl`    | string | no       | Override success redirect URL                       |
| `cancelUrl`     | string | no       | Override cancel redirect URL                        |

\* Provide either `priceId` **or** `productId`.

**Response**

```json
{ "url": "https://checkout.stripe.com/...", "sessionId": "cs_..." }
```

---

### `POST /api/webhooks/stripe`

Stripe calls this endpoint automatically. You should not call it directly.

**Handled events**

| Event                           | Action                                          |
| ------------------------------- | ----------------------------------------------- |
| `checkout.session.completed`    | Creates/updates Order, upserts User by email    |
| `payment_intent.succeeded`      | Marks Order as `COMPLETED`                      |
| `payment_intent.payment_failed` | Marks Order as `FAILED`, logs failure reason    |

---

## Deploying to Vercel

### 1. Push to GitHub

```bash
git add .
git commit -m "Initial backend"
git push
```

### 2. Import project in Vercel

1. Go to <https://vercel.com/new>
2. Import your GitHub repository
3. Vercel auto-detects Next.js — no build settings needed

### 3. Set environment variables in Vercel

In **Project Settings → Environment Variables**, add:

| Key                      | Value                          |
| ------------------------ | ------------------------------ |
| `STRIPE_SECRET_KEY`      | `sk_live_...`                  |
| `STRIPE_WEBHOOK_SECRET`  | `whsec_...`                    |
| `DATABASE_URL`           | Your production PostgreSQL URL |
| `NEXT_PUBLIC_APP_URL`    | `https://your-app.vercel.app`  |
| `SMTP_HOST`              | SMTP host                      |
| `SMTP_PORT`              | SMTP port                      |
| `SMTP_USER`              | SMTP username                  |
| `SMTP_PASS`              | SMTP password                  |

### 4. Run migrations on the production database

In the Vercel **Settings → Build & Development Settings**, add a build command:

```bash
npx prisma generate && npx prisma migrate deploy && next build
```

Or run migrations manually from your local machine pointing at the production `DATABASE_URL`:

```bash
DATABASE_URL=<prod-url> npx prisma migrate deploy
```

### 5. Connect Stripe webhooks

1. Go to <https://dashboard.stripe.com/webhooks>
2. Click **Add endpoint**
3. Set the URL to `https://your-app.vercel.app/api/webhooks/stripe`
4. Select these events:
   - `checkout.session.completed`
   - `payment_intent.succeeded`
   - `payment_intent.payment_failed`
5. Copy the **Signing secret** and set it as `STRIPE_WEBHOOK_SECRET` in Vercel

### 6. Test webhooks locally

Use the [Stripe CLI](https://stripe.com/docs/stripe-cli):

```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

The CLI prints a webhook signing secret — set it as `STRIPE_WEBHOOK_SECRET` in your `.env` while developing.

---

## Database Models

| Model      | Key fields                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------- |
| `User`     | id, email (unique), name, createdAt                                                         |
| `Product`  | id, name, description, priceInCents, stripePriceId (unique), imageUrl, active              |
| `Order`    | id, stripeSessionId (unique), stripePaymentIntentId (unique), status, totalInCents, userId  |
| `OrderItem`| id, orderId, productId, quantity, priceInCents                                              |

Order status values: `PENDING`, `COMPLETED`, `FAILED`, `REFUNDED`
