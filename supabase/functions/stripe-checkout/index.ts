import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import Stripe from 'npm:stripe@17.7.0';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
);

const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY')!;
const stripe = new Stripe(stripeSecret, {
  appInfo: {
    name: 'Astrologlimpse',
    version: '1.0.0',
  },
});

const INTRO_COUPON_ID = 'OneMonthTrial';
const PRICE_SINGLE_DISCOUNT = Deno.env.get('STRIPE_SINGLE_PRICE_ID') ?? 'price_12345_single_id';
const PRICE_SUBSCRIPTION_DISCOUNT =
  Deno.env.get('STRIPE_MONTHLY_PRICE_ID') ?? 'price_1U2UjIHtzNB13yyaN1rnf69N';

const VALID_SIGNS = new Set([
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
]);

function normalizeSign(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const cap = trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
  return VALID_SIGNS.has(cap) ? cap : '';
}

function parseCompatFromToken(token: unknown) {
  if (typeof token !== 'string') return null;
  const parts = token.split('_');
  if (parts.length < 4 || parts[0] !== 'compat') return null;
  const dayPart = parts[parts.length - 1];
  const partnerPart = parts[parts.length - 2];
  const primaryPart = parts.slice(1, parts.length - 2).join('_');
  const primarySign = normalizeSign(primaryPart);
  const partnerSign = normalizeSign(partnerPart);
  const dayOffset = Number.parseInt(dayPart.replace(/d$/i, ''), 10);
  if (!primarySign || !partnerSign) return null;
  return {
    primary_sign: primarySign,
    partner_sign: partnerSign,
    day_offset: Number.isFinite(dayOffset) ? dayOffset : 0,
  };
}

function corsResponse(body: Record<string, unknown> | null, status = 200) {
  if (status === 204) {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

function validateParameters(
  params: Record<string, unknown>,
  schema: Record<string, string | { values: string[] }>,
): string | null {
  for (const [key, rule] of Object.entries(schema)) {
    const val = params[key];
    if (typeof rule === 'string') {
      if (typeof val !== rule || (rule === 'string' && val.trim().length === 0)) {
        return `Invalid or missing parameter: ${key}`;
      }
    } else if (!rule.values.includes(String(val))) {
      return `Invalid value for parameter: ${key}`;
    }
  }
  return null;
}

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') {
      return corsResponse(null, 204);
    }

    if (req.method !== 'POST') {
      return corsResponse({ error: 'Method not allowed' }, 405);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return corsResponse({ error: 'Missing authorization header' }, 401);
    }

    const token = authHeader.replace('Bearer ', '').trim();
    const {
      data: { user },
      error: getUserError,
    } = await supabase.auth.getUser(token);

    if (getUserError) {
      console.error('Failed to authenticate user:', getUserError);
      return corsResponse({ error: 'Failed to authenticate user' }, 401);
    }

    if (!user) {
      return corsResponse({ error: 'User not found' }, 404);
    }

    const body = await req.json();
    const {
      priceType,
      isDiscountRoute,
      reading_token,
      flow = '',
      compatibility_mode = '',
      primary_sign = '',
      partner_sign = '',
      primary_birth_date = '',
      partner_birth_date = '',
      focus = '',
      day_offset = 0,
    } = body ?? {};
    const origin = req.headers.get('origin') ?? 'https://astrologlimpse.com';

    let price_id = '';
    let mode: 'payment' | 'subscription' = 'payment';
    let success_url = '';
    let cancel_url = '';

    if (isDiscountRoute) {
      if (priceType === 'subscription' || priceType === 'intro_monthly') {
        price_id = PRICE_SUBSCRIPTION_DISCOUNT;
        mode = 'subscription';
        success_url = `${origin}/discountpurchased?checkout=success&plan=subscription&session_id={CHECKOUT_SESSION_ID}`;
      } else {
        price_id = PRICE_SINGLE_DISCOUNT;
        mode = 'payment';
        success_url = `${origin}/discountpurchased?checkout=success&plan=single&session_id={CHECKOUT_SESSION_ID}`;
      }
      cancel_url = `${origin}/discount`;
    } else {
      price_id = body.price_id || PRICE_SUBSCRIPTION_DISCOUNT;
      mode = body.mode;
      success_url = body.success_url;
      cancel_url = body.cancel_url;
    }

    const validationError = validateParameters(
      { price_id, success_url, cancel_url, mode },
      {
        price_id: 'string',
        success_url: 'string',
        cancel_url: 'string',
        mode: { values: ['payment', 'subscription'] },
      },
    );

    if (validationError) {
      return corsResponse({ error: validationError }, 400);
    }

    const { data: customer, error: getCustomerError } = await supabase
      .from('stripe_customers')
      .select('customer_id')
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (getCustomerError) {
      console.error('Failed to fetch customer information from the database:', getCustomerError);
      return corsResponse({ error: 'Failed to fetch customer information' }, 500);
    }

    let customerId: string;

    if (!customer || !customer.customer_id) {
      const newCustomer = await stripe.customers.create({
        email: user.email,
        metadata: {
          userId: user.id,
        },
      });

      console.log(`Created new Stripe customer ${newCustomer.id} for user ${user.id}`);

      const { error: createCustomerError } = await supabase.from('stripe_customers').insert({
        user_id: user.id,
        customer_id: newCustomer.id,
      });

      if (createCustomerError) {
        console.error('Failed to save customer information in the database:', createCustomerError);
        try {
          await stripe.customers.del(newCustomer.id);
          await supabase.from('stripe_subscriptions').delete().eq('customer_id', newCustomer.id);
        } catch (deleteError) {
          console.error('Failed to clean up after customer mapping error:', deleteError);
        }
        return corsResponse({ error: 'Failed to create customer mapping' }, 500);
      }

      if (mode === 'subscription') {
        const { error: createSubscriptionError } = await supabase
          .from('stripe_subscriptions')
          .insert({
            customer_id: newCustomer.id,
            status: 'not_started',
          });

        if (createSubscriptionError) {
          console.error('Failed to save subscription in the database:', createSubscriptionError);
          try {
            await stripe.customers.del(newCustomer.id);
          } catch (deleteError) {
            console.error(
              'Failed to delete Stripe customer after subscription creation error:',
              deleteError,
            );
          }
          return corsResponse(
            { error: 'Unable to save the subscription in the database' },
            500,
          );
        }
      }

      customerId = newCustomer.id;
    } else {
      customerId = customer.customer_id;

      if (mode === 'subscription') {
        const { data: subscription, error: getSubscriptionError } = await supabase
          .from('stripe_subscriptions')
          .select('status')
          .eq('customer_id', customerId)
          .maybeSingle();

        if (getSubscriptionError) {
          console.error(
            'Failed to fetch subscription information from the database:',
            getSubscriptionError,
          );
          return corsResponse({ error: 'Failed to fetch subscription information' }, 500);
        }

        if (!subscription) {
          const { error: createSubscriptionError } = await supabase
            .from('stripe_subscriptions')
            .insert({
              customer_id: customerId,
              status: 'not_started',
            });

          if (createSubscriptionError) {
            console.error(
              'Failed to create subscription record for existing customer:',
              createSubscriptionError,
            );
            return corsResponse(
              { error: 'Failed to create subscription record for existing customer' },
              500,
            );
          }
        }
      }
    }

    const parsedToken = parseCompatFromToken(reading_token);
    const resolvedPrimarySign = normalizeSign(primary_sign) || parsedToken?.primary_sign || '';
    const resolvedPartnerSign = normalizeSign(partner_sign) || parsedToken?.partner_sign || '';
    const resolvedDayOffset =
      day_offset !== undefined && day_offset !== null && String(day_offset) !== ''
        ? Number(day_offset) || 0
        : parsedToken?.day_offset ?? 0;

    const compatMetadata: Record<string, string> = {};
    if (
      flow ||
      resolvedPrimarySign ||
      resolvedPartnerSign ||
      String(reading_token ?? '').startsWith('compat_')
    ) {
      compatMetadata.flow = String(flow || 'compatibility');
      if (compatibility_mode) compatMetadata.compatibility_mode = String(compatibility_mode);
      if (resolvedPrimarySign) compatMetadata.primary_sign = resolvedPrimarySign;
      if (resolvedPartnerSign) compatMetadata.partner_sign = resolvedPartnerSign;
      if (primary_birth_date) compatMetadata.primary_birth_date = String(primary_birth_date);
      if (partner_birth_date) compatMetadata.partner_birth_date = String(partner_birth_date);
      if (focus) compatMetadata.focus = String(focus);
      compatMetadata.day_offset = String(resolvedDayOffset);
    }

    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [
        {
          price: price_id,
          quantity: 1,
        },
      ],
      mode,
      success_url,
      cancel_url,
      metadata: {
        user_id: user.id,
        user_email: user.email ?? '',
        reading_token: reading_token ?? '',
        ...compatMetadata,
      },
      ...(mode === 'subscription'
        ? {
            discounts: [{ coupon: INTRO_COUPON_ID }],
            subscription_data: {
              metadata: {
                user_id: user.id,
                user_email: user.email ?? '',
                ...compatMetadata,
              },
            },
          }
        : {}),
    };

    const session = await stripe.checkout.sessions.create(sessionParams);

    console.log(`Created checkout session ${session.id} for customer ${customerId}`);
    return corsResponse({ sessionId: session.id, url: session.url });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unexpected error';
    console.error(`Checkout error: ${message}`);
    return corsResponse({ error: message }, 500);
  }
});
