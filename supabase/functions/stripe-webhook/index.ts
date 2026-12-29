import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Stripe from "npm:stripe@17.7.0";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY")!;
const stripeWebhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET")!;

const stripe = new Stripe(stripeSecret, {
  appInfo: {
    name: "Astrologlimpse",
    version: "1.0.0",
  },
});

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const VALID_SIGNS = new Set([
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
]);

function normalizeSign(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const cap = trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
  return VALID_SIGNS.has(cap) ? cap : null;
}

function parseCompatFromToken(token: string) {
  // Expected format: compat_<primary>_<partner>_<day>d
  const parts = token.split("_");
  if (parts.length < 4 || parts[0] !== "compat") return null;
  const dayPart = parts[parts.length - 1];
  const partnerPart = parts[parts.length - 2];
  const primaryPart = parts.slice(1, parts.length - 2).join("_");
  const primarySign = normalizeSign(primaryPart);
  const partnerSign = normalizeSign(partnerPart);
  const dayOffset = Number.parseInt(dayPart.replace(/d$/i, ""), 10);
  if (!primarySign || !partnerSign) return null;
  return {
    primary_sign: primarySign,
    partner_sign: partnerSign,
    day_offset: Number.isFinite(dayOffset) ? dayOffset : 0,
  };
}

Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204 });
    }

    if (req.method !== "POST") {
      return new Response("Method not allowed", { status: 405 });
    }

    const signature = req.headers.get("stripe-signature");
    if (!signature) {
      return new Response("No signature found", { status: 400 });
    }

    const body = await req.text();

    let event: Stripe.Event;
    try {
      event = await stripe.webhooks.constructEventAsync(
        body,
        signature,
        stripeWebhookSecret,
      );
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Invalid signature";
      console.error(`Webhook signature verification failed: ${message}`);
      return new Response(`Webhook signature verification failed: ${message}`, {
        status: 400,
      });
    }

    EdgeRuntime.waitUntil(handleEvent(event));

    return Response.json({ received: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Error processing webhook";
    console.error("Error processing webhook:", error);
    return Response.json({ error: message }, { status: 500 });
  }
});

async function handleEvent(event: Stripe.Event) {
  const stripeData = event?.data?.object as Record<string, unknown> | undefined;
  if (!stripeData) {
    return;
  }

  if (event.type === "payment_intent.succeeded" && stripeData.invoice === null) {
    return;
  }

  const customerId =
    typeof stripeData.customer === "string" ? stripeData.customer : null;

  if (!customerId) {
    return;
  }

  if (event.type === "checkout.session.completed") {
    const session = stripeData as unknown as Stripe.Checkout.Session;
    const meta = (session.metadata ?? {}) as Record<string, string>;

    const userEmail = (
      session.customer_details?.email ||
      session.customer_email ||
      meta.user_email ||
      "unknown@example.com"
    )
      .trim()
      .toLowerCase();

    const readingToken = meta.reading_token || "";
    const userQuery =
      readingToken ||
      meta.user_query ||
      session.client_reference_id ||
      null;

    let targetUserId: string | null = meta.user_id || null;
    if (!targetUserId) {
      const { data: customerRow, error: customerLookupErr } = await supabase
        .from("stripe_customers")
        .select("user_id")
        .eq("customer_id", customerId)
        .maybeSingle();

      if (customerLookupErr) {
        console.warn("stripe_customers lookup warning:", customerLookupErr.message);
      }
      if (customerRow?.user_id) {
        targetUserId = customerRow.user_id;
      }
    }

    const parsedFromToken = parseCompatFromToken(readingToken);
    const primarySign =
      normalizeSign(meta.primary_sign) || parsedFromToken?.primary_sign || null;
    const partnerSign =
      normalizeSign(meta.partner_sign) || parsedFromToken?.partner_sign || null;
    const isCompatibility =
      meta.flow === "compatibility" || Boolean(primarySign && partnerSign);

    if (isCompatibility && primarySign && partnerSign) {
      const compatMode =
        meta.compatibility_mode === "best_match" ? "best_match" : "pair";
      const dayOffsetNum = Number.parseInt(
        meta.day_offset || String(parsedFromToken?.day_offset ?? 0),
        10,
      );

      const { error: compatError } = await supabase
        .from("compatibility_readings")
        .upsert(
          {
            user_id: targetUserId,
            email: userEmail,
            stripe_session_id: session.id,
            mode: compatMode,
            primary_sign: primarySign,
            partner_sign: partnerSign,
            primary_birth_date: meta.primary_birth_date || null,
            partner_birth_date: meta.partner_birth_date || null,
            focus: meta.focus || null,
            day_offset: Number.isFinite(dayOffsetNum) ? dayOffsetNum : 0,
            status: "pending",
            updated_at: new Date().toISOString(),
          },
          { onConflict: "stripe_session_id" },
        );

      if (compatError) {
        console.error(
          "Error upserting compatibility_readings record:",
          compatError,
        );
      }
    }

    if (session.mode === "subscription") {
      const { error: subPurchaseError } = await supabase.from("purchases").upsert(
        {
          user_email: userEmail,
          stripe_session_id: session.id,
          product_name:
            meta.product_name ||
            "Monthly Subscription (3-Day Free Trial -> $9.99/mo)",
          user_query: userQuery,
          amount_paid:
            typeof session.amount_total === "number"
              ? session.amount_total / 100
              : 0,
          currency: (session.currency || "usd").toUpperCase(),
          status: session.payment_status || "paid",
        },
        { onConflict: "stripe_session_id" },
      );

      if (subPurchaseError) {
        console.error(
          "Error inserting subscription purchase record:",
          subPurchaseError,
        );
      }

      await syncCustomerFromStripe(customerId, targetUserId);
      return;
    }

    if (session.mode === "payment" && session.payment_status === "paid") {
      try {
        const lineItems = await stripe.checkout.sessions.listLineItems(session.id);
        const productName =
          lineItems.data[0]?.description || "Astrologlimpse Reading";

        const { error: orderError } = await supabase.from("stripe_orders").insert({
          checkout_session_id: session.id,
          payment_intent_id:
            typeof session.payment_intent === "string"
              ? session.payment_intent
              : null,
          customer_id: customerId,
          amount_subtotal: session.amount_subtotal ?? 0,
          amount_total: session.amount_total ?? 0,
          currency: session.currency || "usd",
          payment_status: session.payment_status,
          status: "completed",
        });

        if (orderError) {
          console.warn("stripe_orders insert warning:", orderError.message);
        }

        const { error: purchaseError } = await supabase.from("purchases").upsert(
          {
            user_email: userEmail,
            stripe_session_id: session.id,
            product_name: productName,
            user_query: userQuery,
            amount_paid:
              typeof session.amount_total === "number"
                ? session.amount_total / 100
                : 0,
            currency: (session.currency || "usd").toUpperCase(),
            status: session.payment_status,
          },
          { onConflict: "stripe_session_id" },
        );

        if (purchaseError) {
          console.error("Error inserting purchase record:", purchaseError);
        }

        if (targetUserId) {
          const { error: profileUnlockError } = await supabase
            .from("profiles")
            .update({
              weekly_unlocked_until: new Date(
                Date.now() + 7 * 24 * 60 * 60 * 1000,
              ).toISOString(),
            })
            .eq("id", targetUserId);

          if (profileUnlockError) {
            console.error(
              "Error updating profile weekly_unlocked_until:",
              profileUnlockError,
            );
          }
        }
      } catch (error) {
        console.error("Error processing one-time payment:", error);
      }
    }
    return;
  }

  if (
    event.type === "customer.subscription.created" ||
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted" ||
    event.type === "invoice.paid" ||
    event.type === "invoice.payment_failed"
  ) {
    await syncCustomerFromStripe(customerId);
  }
}

async function syncCustomerFromStripe(
  customerId: string,
  fallbackUserId: string | null = null,
) {
  try {
    const subscriptions = await stripe.subscriptions.list({
      customer: customerId,
      limit: 1,
      status: "all",
      expand: ["data.default_payment_method"],
    });

    const { data: customerRow, error: customerErr } = await supabase
      .from("stripe_customers")
      .select("user_id")
      .eq("customer_id", customerId)
      .maybeSingle();

    if (customerErr) {
      console.warn("stripe_customers sync warning:", customerErr.message);
    }

    const targetUserId = customerRow?.user_id || fallbackUserId || null;

    if (subscriptions.data.length === 0) {
      const { error: emptySubErr } = await supabase.from("stripe_subscriptions").upsert(
        {
          customer_id: customerId,
          status: "not_started",
        },
        {
          onConflict: "customer_id",
        },
      );

      if (emptySubErr) {
        console.warn(
          "stripe_subscriptions empty sync warning:",
          emptySubErr.message,
        );
      }

      if (targetUserId) {
        await supabase
          .from("profiles")
          .update({ subscription_status: "none" })
          .eq("id", targetUserId);
      }
      return;
    }

    const subscription = subscriptions.data[0];

    const { error: subError } = await supabase.from("stripe_subscriptions").upsert(
      {
        customer_id: customerId,
        subscription_id: subscription.id,
        price_id: subscription.items.data[0]?.price.id ?? null,
        current_period_start: subscription.current_period_start,
        current_period_end: subscription.current_period_end,
        cancel_at_period_end: subscription.cancel_at_period_end,
        ...(subscription.default_payment_method &&
        typeof subscription.default_payment_method !== "string"
          ? {
              payment_method_brand:
                subscription.default_payment_method.card?.brand ?? null,
              payment_method_last4:
                subscription.default_payment_method.card?.last4 ?? null,
            }
          : {}),
        status: subscription.status,
      },
      {
        onConflict: "customer_id",
      },
    );

    if (subError) {
      console.warn("Error syncing subscription table:", subError.message);
    }

    const isMonthly =
      subscription.status === "active" || subscription.status === "trialing";
    if (targetUserId) {
      const periodEndIso = subscription.current_period_end
        ? new Date(subscription.current_period_end * 1000).toISOString()
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

      const { error: profileError } = await supabase
        .from("profiles")
        .update({
          subscription_status: isMonthly ? "monthly" : "none",
          ...(isMonthly ? { weekly_unlocked_until: periodEndIso } : {}),
        })
        .eq("id", targetUserId);

      if (profileError) {
        console.error(
          "Error updating profile subscription status:",
          profileError,
        );
      } else {
        console.info(
          `Updated profile subscription_status for user ${targetUserId}`,
        );
      }
    }

    console.info(`Successfully synced subscription for customer: ${customerId}`);
  } catch (error) {
    console.error(
      `Failed to sync subscription for customer ${customerId}:`,
      error,
    );
    throw error;
  }
}
