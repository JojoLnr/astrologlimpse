import { useEffect, useState } from 'react';
import { X, Loader2, Crown, Sparkles } from 'lucide-react';
import { createCheckoutSession } from '@/lib/stripe';
import { useAuth } from '@/context/AuthContext';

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
  const { user } = useAuth();
  const [email, setEmail] = useState('');
  const [loadingPlan, setLoadingPlan] = useState<'single' | 'monthly' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.email) {
      setEmail(user.email);
    }
  }, [user?.email]);

  if (!open) return null;

  const handleCheckout = async (plan: 'single' | 'monthly') => {
    setError('');
    const trimmedEmail = email.trim();

    if (!user && (!trimmedEmail || !trimmedEmail.includes('@'))) {
      setError('Please enter a valid email address so we can send your receipt and link access.');
      return;
    }

    setLoadingPlan(plan);

    try {
      const isMonthly = plan === 'monthly';
      const url = await createCheckoutSession(
        isMonthly ? MONTHLY_999_PRICE_ID : SINGLE_499_PRICE_ID,
        {
          mode: isMonthly ? 'subscription' : 'payment',
          planType: isMonthly ? 'monthly' : 'single',
          priceType: isMonthly ? 'subscription' : 'single',
          readingToken,
          guestEmail: !user ? trimmedEmail : undefined,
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
      <div className="relative w-full max-w-2xl rounded-2xl border border-champagne-400/15 bg-gradient-to-br from-midnight-700 to-midnight-900 shadow-2xl overflow-hidden animate-[fadeInUp_0.3s_ease-out]">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-2/3 h-px bg-gradient-to-r from-transparent via-champagne-300/30 to-transparent" />
        <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-80 h-44 bg-champagne-500/[0.05] blur-[70px] rounded-full" />

        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-white/[0.03] border border-white/[0.08] flex items-center justify-center text-slate-500 hover:text-champagne-100 hover:bg-white/[0.06] transition-all duration-300 z-10"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="text-2xl sm:text-3xl font-serif text-champagne-50 mb-1.5">
              Unlock Your Reading
            </h2>
            <p className="text-slate-400 text-sm">
              Pay first and create or link your account right after. Stripe collects your email at
              checkout so we can always reach you.
            </p>
          </div>

          {!user && (
            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                Email for Receipt and Account Access
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl bg-midnight-950/85 border border-white/[0.14] px-4 py-2.5 text-sm text-champagne-50 placeholder:text-slate-500 focus:outline-none focus:border-champagne-400/50"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => handleCheckout('single')}
            disabled={loadingPlan !== null}
            className="w-full text-left rounded-xl border border-white/[0.12] bg-white/[0.02] p-5 hover:border-champagne-400/35 transition-all duration-300 disabled:opacity-50"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center flex-shrink-0">
                  <Sparkles className="w-5 h-5 text-champagne-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-champagne-50 font-medium text-base">Single Purchase</p>
                  <p className="text-slate-400 text-xs sm:text-sm mt-0.5">
                    only get the chart reading.
                  </p>
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-2xl font-serif text-champagne-50">$4.99</p>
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
            className="w-full text-left rounded-xl border border-champagne-400/25 bg-gradient-to-br from-champagne-400/[0.08] to-transparent p-5 hover:border-champagne-400/45 transition-all duration-300 disabled:opacity-50"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-champagne-400/[0.1] border border-champagne-400/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Crown className="w-5 h-5 text-champagne-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-champagne-50 font-medium text-base">Monthly Subscription</p>
                  <p className="text-slate-300 text-xs sm:text-sm leading-relaxed mt-0.5">
                    10 pages analytical report about your whatever made by our astrologers every
                    week, a daily personalized horoscope, and a free chart reading at $0.99 for 7
                    days then $9.99/month.
                  </p>
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-2xl font-serif text-champagne-50">$0.99</p>
                <p className="text-xs text-slate-400">7 days, then $9.99/mo</p>
              </div>
            </div>
            {loadingPlan === 'monthly' && (
              <div className="mt-3 flex items-center gap-2 text-champagne-300 text-xs">
                <Loader2 className="w-3 h-3 animate-spin" /> Redirecting to checkout...
              </div>
            )}
          </button>

          {error && <p className="text-red-400/90 text-xs text-center">{error}</p>}

          <p className="text-center text-xs text-slate-500">
            You can sign up or connect your account right after checkout. Cancel anytime.
          </p>
        </div>
      </div>
    </div>
  );
}
