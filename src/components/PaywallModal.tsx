import { useEffect, useState } from 'react';
import { X, Loader2, Crown, Sparkles, Check } from 'lucide-react';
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
      setError('Enter an email address so Stripe and your account stay linked.');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-full max-w-2xl rounded-2xl border border-champagne-400/20 bg-gradient-to-br from-midnight-800 to-midnight-950 shadow-2xl overflow-hidden my-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.1] flex items-center justify-center text-slate-400 hover:text-champagne-100 transition-colors z-10"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-5 sm:p-7 space-y-5">
          <div className="pr-8">
            <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
              Access Options
            </p>
            <h2 className="text-2xl font-serif text-champagne-50 mt-0.5">
              Choose How You Want to Continue
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Pay now with your email and connect or sign up for your account right after.
            </p>
          </div>

          {!user && (
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl bg-midnight-950/90 border border-white/[0.14] px-3.5 py-2 text-sm text-champagne-50 placeholder:text-slate-500 focus:outline-none focus:border-champagne-400/50"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Single Purchase */}
            <div className="rounded-xl border border-white/[0.12] bg-white/[0.02] p-4 flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-slate-300">
                    <Sparkles className="w-3.5 h-3.5 text-champagne-300" />
                    Single Pass
                  </span>
                  <span className="text-xl font-serif text-champagne-50">$4.99</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  One-time chart reading only. No recurring billing.
                </p>
                <ul className="space-y-1.5 text-xs text-slate-300 pt-1">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
                    Full chart reading unlock
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => handleCheckout('single')}
                disabled={loadingPlan !== null}
                className="w-full py-2.5 px-4 rounded-xl bg-white/[0.08] border border-white/[0.14] text-xs font-semibold text-champagne-50 hover:bg-white/[0.14] transition-all disabled:opacity-50"
              >
                {loadingPlan === 'single' ? (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Redirecting...
                  </span>
                ) : (
                  'Continue with $4.99'
                )}
              </button>
            </div>

            {/* Monthly Membership */}
            <div className="rounded-xl border border-champagne-400/35 bg-gradient-to-b from-champagne-400/[0.1] to-transparent p-4 flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-champagne-200">
                    <Crown className="w-3.5 h-3.5 text-champagne-300" />
                    Full Membership
                  </span>
                  <div className="text-right">
                    <span className="text-xl font-serif text-champagne-50">$0.99</span>
                    <span className="block text-[10px] text-slate-400">7 days, then $9.99/mo</span>
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  $0.99 for 7 days, then $9.99/month. Cancel anytime.
                </p>
                <ul className="space-y-1.5 text-xs text-slate-200 pt-1">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
                    Weekly 10-page analytical report by email
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
                    Daily personalized horoscope
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
                    Chart reading included
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => handleCheckout('monthly')}
                disabled={loadingPlan !== null}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-champagne-300 to-champagne-400 text-midnight-950 text-xs font-semibold hover:from-champagne-200 hover:to-champagne-300 transition-all disabled:opacity-50"
              >
                {loadingPlan === 'monthly' ? (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Redirecting...
                  </span>
                ) : (
                  'Start for $0.99'
                )}
              </button>
            </div>
          </div>

          {error && <p className="text-red-400 text-xs text-center">{error}</p>}
        </div>
      </div>
    </div>
  );
}
