import { useState } from 'react';
import {
  X,
  Loader2,
  Crown,
  Sparkles,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
} from 'lucide-react';
import preview01 from '@/assets/01.jpg';
import preview02 from '@/assets/02.jpg';
import preview04 from '@/assets/04.jpg';
import preview08 from '@/assets/08.jpg';
import { createCheckoutSession } from '@/lib/stripe';

interface PaywallModalProps {
  open: boolean;
  onClose: () => void;
  readingToken?: string;
}

const SINGLE_499_PRICE_ID = String(
  import.meta.env.VITE_STRIPE_SINGLE_PRICE_ID || 'price_1UoLQlHtzNB13yyayJOh0Drk',
);

const ANALYTICAL_1999_PRICE_ID = String(
  import.meta.env.VITE_STRIPE_ANALYTICAL_PRICE_ID || 'price_1UtPfqHtzNB13yyas5ZWbb7c',
);

const MONTHLY_999_PRICE_ID = String(
  import.meta.env.VITE_STRIPE_MONTHLY_PRICE_ID ||
    import.meta.env.VITE_STRIPE_SUBSCRIPTION_PRICE_ID ||
    'price_1U2UjIHtzNB13yyaN1rnf69N',
);

const REPORT_SLIDES = [
  { src: preview01, page: 'Page 01' },
  { src: preview02, page: 'Page 02' },
  { src: preview04, page: 'Page 04' },
  { src: preview08, page: 'Page 08' },
];

export function PaywallModal({ open, onClose, readingToken }: PaywallModalProps) {
  const [loadingPlan, setLoadingPlan] = useState<'analytical_1999' | 'single' | 'monthly' | null>(null);
  const [error, setError] = useState('');
  const [slideIdx, setSlideIdx] = useState(0);
  const [zoomedSrc, setZoomedSrc] = useState<string | null>(null);

  if (!open) return null;

  const currentSlide = REPORT_SLIDES[slideIdx];

  const handlePrevSlide = () => {
    setSlideIdx((prev) => (prev === 0 ? REPORT_SLIDES.length - 1 : prev - 1));
  };

  const handleNextSlide = () => {
    setSlideIdx((prev) => (prev === REPORT_SLIDES.length - 1 ? 0 : prev + 1));
  };

  const handleCheckout = async (plan: 'analytical_1999' | 'single' | 'monthly') => {
    setError('');
    setLoadingPlan(plan);

    try {
      const isMonthly = plan === 'monthly';
      const isAnalytical = plan === 'analytical_1999';

      const url = await createCheckoutSession(
        isMonthly
          ? MONTHLY_999_PRICE_ID
          : isAnalytical
            ? ANALYTICAL_1999_PRICE_ID
            : SINGLE_499_PRICE_ID,
        {
          mode: isMonthly ? 'subscription' : 'payment',
          planType: isMonthly ? 'monthly' : isAnalytical ? 'analytical_1999' : 'single',
          priceType: isMonthly ? 'subscription' : isAnalytical ? 'analytical_1999' : 'single',
          flow: isAnalytical ? 'analytical_1999' : undefined,
          readingToken,
          guestEmail: 'checkout@stripe.local',
        },
      );
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
      setLoadingPlan(null);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm"
          onClick={onClose}
        />
        <div className="relative w-full max-w-2xl rounded-2xl border border-champagne-400/20 bg-gradient-to-br from-midnight-800 to-midnight-950 shadow-2xl overflow-hidden my-auto max-h-[92vh] overflow-y-auto">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.1] flex items-center justify-center text-slate-400 hover:text-champagne-100 transition-colors z-10"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="p-5 sm:p-7 pt-12 space-y-4">
            {/* $19.99 One-Time Analytical Reading */}
            <div className="rounded-xl border border-champagne-400/35 bg-gradient-to-b from-champagne-400/[0.12] to-transparent p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-champagne-300" />
                  <span className="text-xs font-mono uppercase tracking-wider text-champagne-200">
                    Analytical Reading
                  </span>
                  <span className="text-2xl font-serif text-champagne-50 ml-1">$19.99</span>
                  <span className="text-[11px] font-mono text-slate-300">one-time</span>
                </div>
                <p className="text-xs text-slate-300">
                  Your full 10-page personalized analytical reading delivered within 7 days. No recurring billing.
                </p>
                <div className="flex items-center gap-1.5 text-xs text-slate-200 pt-0.5">
                  <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
                  <span>Full 10-page analytical report unlock</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleCheckout('analytical_1999')}
                disabled={loadingPlan !== null}
                className="w-full sm:w-auto py-2.5 px-5 rounded-xl bg-gradient-to-r from-champagne-300 to-champagne-400 text-midnight-950 text-xs font-semibold hover:from-champagne-200 hover:to-champagne-300 transition-all disabled:opacity-50 flex-shrink-0"
              >
                {loadingPlan === 'analytical_1999' ? (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Redirecting...
                  </span>
                ) : (
                  'Get 10-Page Reading — $19.99'
                )}
              </button>
            </div>

            {/* Single Pass ($4.99 - preserved) */}
            <div className="rounded-xl border border-white/[0.12] bg-white/[0.02] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-champagne-300" />
                  <span className="text-xs font-mono uppercase tracking-wider text-slate-300">
                    Single Pass
                  </span>
                  <span className="text-xl font-serif text-champagne-50 ml-1">$4.99</span>
                </div>
                <p className="text-xs text-slate-400">
                  One-time chart reading only. No recurring billing.
                </p>
                <div className="flex items-center gap-1.5 text-xs text-slate-300 pt-0.5">
                  <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
                  <span>Full chart reading unlock</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleCheckout('single')}
                disabled={loadingPlan !== null}
                className="w-full sm:w-auto py-2.5 px-5 rounded-xl bg-white/[0.08] border border-white/[0.14] text-xs font-semibold text-champagne-50 hover:bg-white/[0.14] transition-all disabled:opacity-50 flex-shrink-0"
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

            {/* High-visibility OR Divider */}
            <div className="flex items-center gap-3 py-0.5">
              <div className="h-px flex-1 bg-champagne-400/25" />
              <span className="px-3.5 py-1 rounded-full border border-champagne-400/40 bg-champagne-400/15 text-xs font-mono font-semibold uppercase tracking-[0.22em] text-champagne-100">
                OR
              </span>
              <div className="h-px flex-1 bg-champagne-400/25" />
            </div>

            {/* Full Membership ($9.99/mo with 3-day free trial & report preview carousel) */}
            <div className="rounded-xl border border-champagne-400/35 bg-gradient-to-b from-champagne-400/[0.1] to-transparent p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-baseline gap-2.5">
                    <Crown className="w-4 h-4 text-champagne-300 self-center" />
                    <span className="text-xs font-mono uppercase tracking-wider text-champagne-200">
                      Full Membership
                    </span>
                    <span className="text-3xl font-serif font-medium text-champagne-50">
                      $9.99
                    </span>
                    <span className="text-xs text-slate-400">/month (3-day trial)</span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Ongoing access to weekly reports, daily horoscopes, and compatibility readings. Cancel anytime.
                  </p>
                  <ul className="space-y-1 text-xs text-slate-200 pt-0.5">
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
                      Chart & compatibility readings included
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => handleCheckout('monthly')}
                  disabled={loadingPlan !== null}
                  className="w-full sm:w-auto py-2.5 px-5 rounded-xl bg-gradient-to-r from-champagne-300 to-champagne-400 text-midnight-950 text-xs font-semibold hover:from-champagne-200 hover:to-champagne-300 transition-all disabled:opacity-50 flex-shrink-0"
                >
                  {loadingPlan === 'monthly' ? (
                    <span className="inline-flex items-center justify-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Redirecting...
                    </span>
                  ) : (
                    'Subscribe — $9.99/mo'
                  )}
                </button>
              </div>

              {/* Report Pages Carousel */}
              <div className="rounded-xl border border-white/[0.1] bg-midnight-950/60 p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="uppercase tracking-wider text-slate-400">
                    Report Preview (01 - 08)
                  </span>
                  <span className="text-champagne-300">
                    {currentSlide.page} ({slideIdx + 1}/{REPORT_SLIDES.length})
                  </span>
                </div>

                <div className="relative flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrevSlide}
                    aria-label="Previous preview page"
                    className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.1] flex items-center justify-center text-slate-300 hover:text-champagne-100 transition-colors flex-shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setZoomedSrc(currentSlide.src)}
                    className="flex-1 h-28 sm:h-32 rounded-lg overflow-hidden border border-white/[0.1] bg-midnight-950/80 hover:border-champagne-300/50 transition-all"
                  >
                    <img
                      src={currentSlide.src}
                      alt={`Report preview ${currentSlide.page}`}
                      className="w-full h-full object-cover object-top"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={handleNextSlide}
                    aria-label="Next preview page"
                    className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.1] flex items-center justify-center text-slate-300 hover:text-champagne-100 transition-colors flex-shrink-0"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-center gap-1.5 pt-0.5">
                  {REPORT_SLIDES.map((s, idx) => (
                    <button
                      key={s.page}
                      type="button"
                      onClick={() => setSlideIdx(idx)}
                      aria-label={`Show ${s.page}`}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === slideIdx
                          ? 'w-5 bg-champagne-300'
                          : 'w-1.5 bg-white/[0.2] hover:bg-white/[0.35]'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {error && <p className="text-red-400 text-xs text-center">{error}</p>}
          </div>
        </div>
      </div>

      {zoomedSrc && (
        <div
          onClick={() => setZoomedSrc(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 cursor-zoom-out"
        >
          <img
            src={zoomedSrc}
            alt="Zoomed report preview"
            className="max-h-[85vh] max-w-full rounded-xl border border-white/[0.15] shadow-2xl"
          />
        </div>
      )}
    </>
  );
}
