import { supabase } from './supabase';

export interface CheckoutSessionOptions {
  mode?: 'payment' | 'subscription';
  planType?: 'monthly' | 'single' | 'analytical_1999' | 'analytical';
  priceType?: 'single' | 'subscription' | 'intro_monthly' | 'analytical_1999' | 'analytical';
  flow?: string;
  chargeDollarUpfront?: boolean;
  isDiscountRoute?: boolean;
  successUrl?: string;
  cancelUrl?: string;
  readingToken?: string;
  compatibilityId?: string;
  guestEmail?: string;
  // Optional compatibility metadata forwarded to stripe-checkout -> stripe-webhook
  primarySign?: string;
  partnerSign?: string;
  primaryBirthDate?: string;
  partnerBirthDate?: string;
  focus?: string;
  compatibilityMode?: 'pair' | 'best_match' | string;
  dayOffset?: number | string;
}

export async function trackDailyReadingClick(source = 'dashboard'): Promise<void> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id ?? null;

    await supabase.from('daily_reading_clicks').insert({
      user_id: userId,
      source,
    });

    if (
      typeof window !== 'undefined' &&
      typeof (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag === 'function'
    ) {
      (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag('event', 'daily_reading_click', {
        source,
      });
    }
  } catch {
    // Do not block navigation or modal open if analytics logging fails
  }
}

export async function createCheckoutSession(
  priceIdOrUrl: string,
  modeOrOptions: 'payment' | 'subscription' | CheckoutSessionOptions = 'subscription',
): Promise<string> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    throw new Error(sessionError.message);
  }

  const options: CheckoutSessionOptions =
    typeof modeOrOptions === 'string' ? { mode: modeOrOptions } : modeOrOptions;

  const accessToken = sessionData.session?.access_token;
  if (!accessToken && !options.guestEmail) {
    throw new Error('Enter your email above to continue to checkout.');
  }

  if (priceIdOrUrl.startsWith('http')) {
    return priceIdOrUrl;
  }

  const mode = options.mode ?? 'subscription';
  const origin = window.location.origin;
  const readingQuery = options.readingToken
    ? `reading_token=${encodeURIComponent(options.readingToken)}`
    : '';
  const guestQuery =
    !accessToken && options.guestEmail
      ? `guest_email=${encodeURIComponent(options.guestEmail.trim().toLowerCase())}`
      : '';
  const extraQuery = [readingQuery, guestQuery].filter(Boolean).join('&');

  const headers: Record<string, string> = {};
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const { data, error } = await supabase.functions.invoke('create-checkout-session', {
    headers,
    body: {
      price_id: priceIdOrUrl,
      mode,
      planType: options.planType,
      priceType: options.priceType,
      flow: options.flow,
      chargeDollarUpfront: options.chargeDollarUpfront ?? false,
      isDiscountRoute: options.isDiscountRoute ?? false,
      reading_token: options.readingToken ?? '',
      compatibility_id: options.compatibilityId ?? '',
      primary_sign: options.primarySign ?? '',
      partner_sign: options.partnerSign ?? '',
      primary_birth_date: options.primaryBirthDate ?? '',
      partner_birth_date: options.partnerBirthDate ?? '',
      focus: options.focus ?? '',
      compatibility_mode: options.compatibilityMode ?? '',
      day_offset: options.dayOffset ?? '',
      guest_email: !accessToken ? options.guestEmail?.trim().toLowerCase() : undefined,
      success_url:
        options.successUrl ??
        `${origin}/dashboard?checkout=success&session_id={CHECKOUT_SESSION_ID}${extraQuery ? `&${extraQuery}` : ''}`,
      cancel_url:
        options.cancelUrl ??
        `${origin}/dashboard?checkout=cancelled${extraQuery ? `&${extraQuery}` : ''}`,
    },
  });

  if (error) {
    throw new Error(error.message || 'Failed to create checkout session');
  }

  if (!data?.url) {
    throw new Error('No checkout URL returned from server');
  }

  return data.url as string;
}

export async function createPortalSession(returnUrl?: string): Promise<string> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    throw new Error(sessionError.message);
  }

  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error('Not authenticated');
  }

  const { data, error } = await supabase.functions.invoke('stripe-portal', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: {
      return_url: returnUrl ?? `${window.location.origin}/dashboard`,
    },
  });

  if (error) {
    throw new Error(error.message || 'Failed to open billing portal');
  }

  if (!data?.url) {
    throw new Error('No portal URL returned from server');
  }

  return data.url as string;
}
