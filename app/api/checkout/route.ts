import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2024-04-10",
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { priceId, productId, quantity = 1, successUrl, cancelUrl } = body as {
      priceId?: string;
      productId?: string;
      quantity?: number;
      successUrl?: string;
      cancelUrl?: string;
    };

    // Resolve price ID — either use the one supplied directly or look it up
    // in the database via a Webisties Product record.
    let resolvedPriceId: string | undefined = priceId;

    if (!resolvedPriceId && productId) {
      const product = await prisma.product.findUnique({
        where: { id: productId },
        select: { stripePriceId: true, name: true },
      });

      if (!product) {
        return NextResponse.json(
          { error: `Product with id '${productId}' not found.` },
          { status: 404 }
        );
      }

      if (!product.stripePriceId) {
        return NextResponse.json(
          { error: `Product '${product.name}' does not have a Stripe price ID.` },
          { status: 400 }
        );
      }

      resolvedPriceId = product.stripePriceId;
    }

    if (!resolvedPriceId) {
      return NextResponse.json(
        { error: "Either 'priceId' or 'productId' must be provided." },
        { status: 400 }
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price: resolvedPriceId,
          quantity,
        },
      ],
      success_url: successUrl ?? `${appUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl ?? `${appUrl}/cancel`,
      // Capture the customer's email so we can associate it with the order
      // after the webhook fires.
      customer_email: body.customerEmail ?? undefined,
    });

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal server error";
    console.error("[checkout] Error creating Stripe session:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
