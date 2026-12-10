import { useState } from 'react';
import { X, Loader2, Crown } from 'lucide-react';
import { createCheckoutSession } from '@/lib/stripe';

interface PaywallModalProps {
  open: boolean;
  onClose: () => void;
}

const MONTHLY_999_PRICE_ID =
  String(
    import.meta.env.VITE_STRIPE_MONTHLY_PRICE_ID ||
      import.meta.env.VITE_STRIPE_SUBSCRIPTION_PRICE_ID ||
      'price_999_monthly_id',
  );

export function PaywallModal({ open, onClose }: PaywallModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubscribe = async () => {
    setLoading(true);
    setError('');
    try {
      const url = await createCheckoutSession(MONTHLY_999_PRICE_ID, {
        mode: 'subscription',
        priceType: 'intro_monthly',
      });
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
      setLoading(false);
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

        <div className="relative p-6 sm:p-8">
          <h2 className="text-2xl font-serif text-champagne-50 mb-2">Daily Horoscope Pass</h2>
          <p className="text-slate-400 text-sm mb-6">
            Get daily horoscope updates with $9.00 off your first month on the $9.99/month plan.
          </p>

          <button
            type="button"
            onClick={handleSubscribe}
            disabled={loading}
            className="w-full text-left rounded-xl border border-champagne-400/25 bg-gradient-to-br from-champagne-400/[0.08] to-transparent p-4 hover:border-champagne-400/45 transition-all duration-300 disabled:opacity-50 relative overflow-hidden"
          >
            <div className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-champagne-400/15 border border-champagne-400/25 text-[10px] text-champagne-200 font-medium tracking-[0.1em] uppercase">
              $9 Off First Month
            </div>
            <div className="flex items-center justify-between gap-3 pr-20">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-champagne-400/[0.1] border border-champagne-400/20 flex items-center justify-center">
                  <Crown className="w-5 h-5 text-champagne-300" />
                </div>
                <div>
                  <p className="text-champagne-50 font-medium text-sm">Monthly Subscription</p>
                  <p className="text-slate-400 text-xs">$0.99 first month, then $9.99/mo</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-2xl font-serif text-champagne-50">$9.99</p>
                <p className="text-xs text-slate-400">per month</p>
              </div>
            </div>
            {loading && (
              <div className="mt-3 flex items-center gap-2 text-champagne-300 text-xs">
                <Loader2 className="w-3 h-3 animate-spin" /> Redirecting to checkout...
              </div>
            )}
          </button>

          {error && <p className="mt-4 text-red-400/80 text-xs text-center">{error}</p>}

          <p className="mt-4 text-center text-xs text-slate-500">
            $9.00 coupon applied automatically at checkout. Cancel anytime.
          </p>
        </div>
      </div>
    </div>
  );
}
