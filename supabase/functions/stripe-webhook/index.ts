import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import Stripe from 'npm:stripe@17.7.0';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';

const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY')!;
const stripeWebhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')!;
const stripe = new Stripe(stripeSecret, {
  appInfo: {
    name: 'Astrologlimpse',
    version: '1.0.0',
  },
});

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204 });
    }

    if (req.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 });
    }

    const signature = req.headers.get('stripe-signature');
    if (!signature) {
      return new Response('No signature found', { status: 400 });
    }

    const body = await req.text();

    let event: Stripe.Event;
    try {
      event = await stripe.webhooks.constructEventAsync(body, signature, stripeWebhookSecret);
    } catch (error: any) {
      console.error(`Webhook signature verification failed: ${error.message}`);
      return new Response(`Webhook signature verification failed: ${error.message}`, {
        status: 400,
      });
    }

    EdgeRuntime.waitUntil(handleEvent(event));

    return Response.json({ received: true });
  } catch (error: any) {
    console.error('Error processing webhook:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});

async function handleEvent(event: Stripe.Event) {
  const stripeData = event?.data?.object as Record<string, any> | undefined;
  if (!stripeData) {
    return;
  }

  if (event.type === 'payment_intent.succeeded' && stripeData.invoice === null) {
    return;
  }

  const customerId =
    typeof stripeData.customer === 'string' ? stripeData.customer : null;

  if (!customerId) {
    return;
  }

  if (event.type === 'checkout.session.completed') {
    const session = stripeData as Stripe.Checkout.Session;
    const userEmail = (
      session.customer_details?.email ||
      session.customer_email ||
      session.metadata?.user_email ||
      'unknown@example.com'
    )
      .trim()
      .toLowerCase();

    const userQuery =
      session.metadata?.reading_token ||
      session.metadata?.user_query ||
      session.client_reference_id ||
      null;

    if (session.mode === 'subscription') {
      await supabase.from('purchases').upsert(
        {
          user_email: userEmail,
          stripe_session_id: session.id,
          product_name:
            session.metadata?.product_name ||
            'Daily Horoscope + 10 Pages Weekly Report ($0.99 Intro -> $9.99/mo)',
          user_query: userQuery,
          amount_paid: typeof session.amount_total === 'number' ? session.amount_total / 100 : 0,
          currency: (session.currency || 'usd').toUpperCase(),
          status: session.payment_status || 'paid',
        },
        { onConflict: 'stripe_session_id' },
      );

      await syncCustomerFromStripe(customerId);
      return;
    }

    if (session.mode === 'payment' && session.payment_status === 'paid') {
      try {
        const lineItems = await stripe.checkout.sessions.listLineItems(session.id);
        const productName = lineItems.data[0]?.description || 'Astrologlimpse Reading';

        const { error: orderError } = await supabase.from('stripe_orders').insert({
          checkout_session_id: session.id,
          payment_intent_id:
            typeof session.payment_intent === 'string' ? session.payment_intent : null,
          customer_id: customerId,
          amount_subtotal: session.amount_subtotal ?? 0,
          amount_total: session.amount_total ?? 0,
          currency: session.currency || 'usd',
          payment_status: session.payment_status,
          status: 'completed',
        });

        if (orderError) {
          console.error('Error inserting order:', orderError);
          return;
        }

        const { error: purchaseError } = await supabase.from('purchases').upsert(
          {
            user_email: userEmail,
            stripe_session_id: session.id,
            product_name: productName,
            user_query: userQuery,
            amount_paid: session.amount_total ? session.amount_total / 100 : 0,
            currency: (session.currency || 'usd').toUpperCase(),
            status: session.payment_status,
          },
          { onConflict: 'stripe_session_id' },
        );

        if (purchaseError) {
          console.error('Error inserting purchase record:', purchaseError);
        }

        const { data: customerRow } = await supabase
          .from('stripe_customers')
          .select('user_id')
          .eq('customer_id', customerId)
          .maybeSingle();

        const targetUserId = customerRow?.user_id || session.metadata?.user_id || null;

        if (targetUserId) {
          await supabase
            .from('profiles')
            .update({
              weekly_unlocked_until: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            })
            .eq('id', targetUserId);
        }
      } catch (error) {
        console.error('Error processing one-time payment:', error);
      }
    }
    return;
  }

  if (
    event.type === 'customer.subscription.created' ||
    event.type === 'customer.subscription.updated' ||
    event.type === 'customer.subscription.deleted' ||
    event.type === 'invoice.paid' ||
    event.type === 'invoice.payment_failed'
  ) {
    await syncCustomerFromStripe(customerId);
  }
}

async function syncCustomerFromStripe(customerId: string) {
  try {
    const subscriptions = await stripe.subscriptions.list({
      customer: customerId,
      limit: 1,
      status: 'all',
      expand: ['data.default_payment_method'],
    });

    if (subscriptions.data.length === 0) {
      await supabase.from('stripe_subscriptions').upsert(
        {
          customer_id: customerId,
          status: 'not_started',
        },
        {
          onConflict: 'customer_id',
        },
      );

      const { data: customerRow } = await supabase
        .from('stripe_customers')
        .select('user_id')
        .eq('customer_id', customerId)
        .maybeSingle();

      if (customerRow?.user_id) {
        await supabase
          .from('profiles')
          .update({ subscription_status: 'none' })
          .eq('id', customerRow.user_id);
      }
      return;
    }

    const subscription = subscriptions.data[0];

    const { error: subError } = await supabase.from('stripe_subscriptions').upsert(
      {
        customer_id: customerId,
        subscription_id: subscription.id,
        price_id: subscription.items.data[0].price.id,
        current_period_start: subscription.current_period_start,
        current_period_end: subscription.current_period_end,
        cancel_at_period_end: subscription.cancel_at_period_end,
        ...(subscription.default_payment_method &&
        typeof subscription.default_payment_method !== 'string'
          ? {
              payment_method_brand: subscription.default_payment_method.card?.brand ?? null,
              payment_method_last4: subscription.default_payment_method.card?.last4 ?? null,
            }
          : {}),
        status: subscription.status,
      },
      {
        onConflict: 'customer_id',
      },
    );

    if (subError) {
      console.error('Error syncing subscription:', subError);
      throw new Error('Failed to sync subscription in database');
    }

    const isMonthly = subscription.status === 'active' || subscription.status === 'trialing';
    const { data: customerRow } = await supabase
      .from('stripe_customers')
      .select('user_id')
      .eq('customer_id', customerId)
      .maybeSingle();

    if (customerRow?.user_id) {
      const periodEndIso = subscription.current_period_end
        ? new Date(subscription.current_period_end * 1000).toISOString()
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          subscription_status: isMonthly ? 'monthly' : 'none',
          ...(isMonthly ? { weekly_unlocked_until: periodEndIso } : {}),
        })
        .eq('id', customerRow.user_id);

      if (profileError) {
        console.error('Error updating profile subscription status:', profileError);
      } else {
        console.info(`Updated profile subscription_status for user ${customerRow.user_id}`);
      }
    }

    console.info(`Successfully synced subscription for customer: ${customerId}`);
  } catch (error) {
    console.error(`Failed to sync subscription for customer ${customerId}:`, error);
    throw error;
  }
}
