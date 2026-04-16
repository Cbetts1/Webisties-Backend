import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2024-04-10",
});

// Next.js App Router Route Handlers receive the raw body via request.text()
// or request.arrayBuffer() — no extra config is required.
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Missing stripe-signature header." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook signature verification failed.";
    console.error("[webhook] Signature verification failed:", message);
    return NextResponse.json({ error: message }, { status: 400 });
  }

  console.log(`[webhook] Received event: ${event.type} (${event.id})`);

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        await handleCheckoutSessionCompleted(session);
        break;
      }

      case "payment_intent.succeeded": {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        await handlePaymentIntentSucceeded(paymentIntent);
        break;
      }

      case "payment_intent.payment_failed": {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        await handlePaymentIntentFailed(paymentIntent);
        break;
      }

      default:
        console.log(`[webhook] Unhandled event type: ${event.type}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal error processing webhook.";
    console.error(`[webhook] Error handling event ${event.type}:`, message);
    // Return 200 so Stripe does not keep retrying for application-level errors.
    // Log and investigate these separately.
    return NextResponse.json({ error: message }, { status: 200 });
  }

  return NextResponse.json({ received: true });
}

// ---------------------------------------------------------------------------
// Event handlers
// ---------------------------------------------------------------------------

async function handleCheckoutSessionCompleted(session: Stripe.Checkout.Session) {
  console.log(`[webhook] checkout.session.completed — session: ${session.id}`);

  const customerEmail =
    typeof session.customer_details?.email === "string"
      ? session.customer_details.email
      : session.customer_email ?? undefined;

  // Upsert the User record if we have an email address.
  let userId: string | undefined;
  if (customerEmail) {
    const user = await prisma.user.upsert({
      where: { email: customerEmail },
      update: {},
      create: { email: customerEmail, name: session.customer_details?.name ?? undefined },
    });
    userId = user.id;
  }

  // Create (or update) the Order record.
  const totalInCents = session.amount_total ?? 0;
  const currency = session.currency ?? "usd";

  await prisma.order.upsert({
    where: { stripeSessionId: session.id },
    update: {
      status: "COMPLETED",
      stripePaymentIntentId:
        typeof session.payment_intent === "string" ? session.payment_intent : undefined,
    },
    create: {
      stripeSessionId: session.id,
      stripePaymentIntentId:
        typeof session.payment_intent === "string" ? session.payment_intent : undefined,
      status: "COMPLETED",
      totalInCents,
      currency,
      customerEmail,
      userId,
    },
  });

  console.log(
    `[webhook] Order created/updated for session ${session.id} — total: ${totalInCents} ${currency.toUpperCase()}`
  );
}

async function handlePaymentIntentSucceeded(paymentIntent: Stripe.PaymentIntent) {
  console.log(`[webhook] payment_intent.succeeded — intent: ${paymentIntent.id}`);

  await prisma.order.updateMany({
    where: { stripePaymentIntentId: paymentIntent.id },
    data: { status: "COMPLETED" },
  });
}

async function handlePaymentIntentFailed(paymentIntent: Stripe.PaymentIntent) {
  console.log(`[webhook] payment_intent.payment_failed — intent: ${paymentIntent.id}`);

  const failureMessage =
    paymentIntent.last_payment_error?.message ?? "Unknown payment failure";
  console.warn(`[webhook] Payment failed: ${failureMessage}`);

  await prisma.order.updateMany({
    where: { stripePaymentIntentId: paymentIntent.id },
    data: { status: "FAILED" },
  });
}
