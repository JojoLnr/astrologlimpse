import { useState } from 'react';
import { X, Loader2, Crown, Sparkles } from 'lucide-react';
import { createCheckoutSession } from '@/lib/stripe';

interface PaywallModalProps {
  open: boolean;
  onClose: () => void;
  readingToken?: string;
}

const SINGLE_499_PRICE_ID = String(
  import.meta.env.VITE_STRIPE_SINGLE_PRICE_ID || 'price_1UoLQlHtzNB13yyayJOh0Drk',
);

const MONTHLY_999_PRICE_ID = String(
  import.meta.env.VITE_STRIPE_MONTHLY_PRICE_ID ||
    import.meta.env.VITE_STRIPE_SUBSCRIPTION_PRICE_ID ||
    'price_1U2UjIHtzNB13yyaN1rnf69N',
);

export function PaywallModal({ open, onClose, readingToken }: PaywallModalProps) {
  const [loadingPlan, setLoadingPlan] = useState<'single' | 'monthly' | null>(null);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleCheckout = async (plan: 'single' | 'monthly') => {
    setLoadingPlan(plan);
    setError('');

    try {
      const isMonthly = plan === 'monthly';
      const url = await createCheckoutSession(
        isMonthly ? MONTHLY_999_PRICE_ID : SINGLE_499_PRICE_ID,
        {
          mode: isMonthly ? 'subscription' : 'payment',
          planType: isMonthly ? 'monthly' : 'single',
          priceType: isMonthly ? 'subscription' : 'single',
          readingToken,
        },
      );
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
      setLoadingPlan(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md rounded-2xl border border-champagne-400/15 bg-gradient-to-br from-midnight-700 to-midnight-900 shadow-2xl overflow-hidden animate-[fadeInUp_0.3s_ease-out]">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-2/3 h-px bg-gradient-to-r from-transparent via-champagne-300/30 to-transparent" />
        <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-64 h-40 bg-champagne-500/[0.04] blur-[60px] rounded-full" />

        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-white/[0.03] border border-white/[0.08] flex items-center justify-center text-slate-500 hover:text-champagne-100 hover:bg-white/[0.06] transition-all duration-300 z-10"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative p-6 sm:p-8 space-y-4">
          <div>
            <h2 className="text-2xl font-serif text-champagne-50 mb-1.5">Unlock Your Reading</h2>
            <p className="text-slate-400 text-sm">
              Choose a one-time single purchase or start a monthly membership.
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleCheckout('single')}
            disabled={loadingPlan !== null}
            className="w-full text-left rounded-xl border border-white/[0.1] bg-white/[0.02] p-4 hover:border-champagne-400/35 transition-all duration-300 disabled:opacity-50"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center flex-shrink-0">
                  <Sparkles className="w-5 h-5 text-champagne-300" />
                </div>
                <div>
                  <p className="text-champagne-50 font-medium text-sm">Single Purchase</p>
                  <p className="text-slate-400 text-xs">One-time unlock, no recurring charge</p>
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-xl font-serif text-champagne-50">$4.99</p>
                <p className="text-xs text-slate-400">one-time</p>
              </div>
            </div>
            {loadingPlan === 'single' && (
              <div className="mt-3 flex items-center gap-2 text-champagne-300 text-xs">
                <Loader2 className="w-3 h-3 animate-spin" /> Redirecting to checkout...
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleCheckout('monthly')}
            disabled={loadingPlan !== null}
            className="w-full text-left rounded-xl border border-champagne-400/25 bg-gradient-to-br from-champagne-400/[0.08] to-transparent p-4 hover:border-champagne-400/45 transition-all duration-300 disabled:opacity-50"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-champagne-400/[0.1] border border-champagne-400/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Crown className="w-5 h-5 text-champagne-300" />
                </div>
                <div>
                  <p className="text-champagne-50 font-medium text-sm">Monthly Subscription</p>
                  <p className="text-slate-400 text-xs leading-relaxed mt-0.5">
                    Get all our services (weekly Astrology analytical reading sent to emails, daily
                    horoscope, and free chart reading) at $.99 for 7 days then $9.99/month.
                  </p>
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-xl font-serif text-champagne-50">$.99</p>
                <p className="text-xs text-slate-400">then $9.99/mo</p>
              </div>
            </div>
            {loadingPlan === 'monthly' && (
              <div className="mt-3 flex items-center gap-2 text-champagne-300 text-xs">
                <Loader2 className="w-3 h-3 animate-spin" /> Redirecting to checkout...
              </div>
            )}
          </button>

          {error && <p className="text-red-400/80 text-xs text-center">{error}</p>}

          <p className="text-center text-xs text-slate-500">
            Cancel anytime in billing settings.
          </p>
        </div>
      </div>
    </div>
  );
}
