import { useState } from 'react';
import {
  X,
  Loader2,
  Crown,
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

const ANALYTICAL_1999_PRICE_ID = String(
  import.meta.env.VITE_STRIPE_ANALYTICAL_PRICE_ID || 'price_1UtPfqHtzNB13yyas5ZWbb7c',
);

const MONTHLY_999_PRICE_ID = String(
  import.meta.env.VITE_STRIPE_MONTHLY_PRICE_ID ||
    import.meta.env.VITE_STRIPE_SUBSCRIPTION_PRICE_ID ||
    'price_1U2UjIHtzNB13yyaN1rnf69N',
);

const REPORT_SLIDES = [
  { src: preview01, alt: 'Ten-page analytical report preview' },
  { src: preview02, alt: 'Ten-page analytical report preview' },
  { src: preview04, alt: 'Ten-page analytical report preview' },
  { src: preview08, alt: 'Ten-page analytical report preview' },
];

export function PaywallModal({ open, onClose, readingToken }: PaywallModalProps) {
  const [loadingPlan, setLoadingPlan] = useState<'analytical_1999' | 'monthly' | null>(null);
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

  const handleCheckout = async (plan: 'analytical_1999' | 'monthly') => {
    setError('');
    setLoadingPlan(plan);

    try {
      const isMonthly = plan === 'monthly';

      const url = await createCheckoutSession(
        isMonthly ? MONTHLY_999_PRICE_ID : ANALYTICAL_1999_PRICE_ID,
        {
          mode: isMonthly ? 'subscription' : 'payment',
          planType: isMonthly ? 'monthly' : 'analytical_1999',
          priceType: isMonthly ? 'subscription' : 'analytical_1999',
          flow: isMonthly ? undefined : 'analytical_1999',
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
        <div className="relative w-full max-w-2xl rounded-2xl border border-champagne-400/25 bg-gradient-to-br from-midnight-800 to-midnight-950 shadow-2xl overflow-hidden my-auto max-h-[92vh] overflow-y-auto">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.1] flex items-center justify-center text-slate-400 hover:text-champagne-100 transition-colors z-10"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="p-5 sm:p-7 pt-12 space-y-5">
            {/* Primary Offer: $19.99 Ten-Page Analytical Report */}
            <div className="rounded-xl border border-champagne-400/45 bg-gradient-to-b from-champagne-400/[0.14] to-transparent p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="w-4 h-4 text-champagne-300" />
                    <span className="text-xs font-mono uppercase tracking-wider text-champagne-200">
                      Ten-Page Analytical Report
                    </span>
                    <span className="text-3xl font-serif font-medium text-champagne-50">
                      $19.99
                    </span>
                    <span className="text-xs font-mono text-slate-300">one-time purchase</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-200">
                    Complete 10-page personalized analytical reading with no recurring billing unless you add the optional subscription below.
                  </p>
                  <ul className="space-y-1 text-xs text-slate-200 pt-0.5">
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
                      Full 10-page personalized analytical report
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
                      Guaranteed delivery within 72 hours, or you receive a full refund
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => handleCheckout('analytical_1999')}
                  disabled={loadingPlan !== null}
                  className="w-full sm:w-auto py-3 px-5 rounded-xl bg-gradient-to-r from-champagne-300 to-champagne-400 text-midnight-950 text-xs font-semibold hover:from-champagne-200 hover:to-champagne-300 transition-all disabled:opacity-50 flex-shrink-0"
                >
                  {loadingPlan === 'analytical_1999' ? (
                    <span className="inline-flex items-center justify-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Redirecting...
                    </span>
                  ) : (
                    'Purchase Report ($19.99)'
                  )}
                </button>
              </div>

              {/* Report Preview Slider */}
              <div className="rounded-xl border border-white/[0.1] bg-midnight-950/65 p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="uppercase tracking-wider text-slate-400">
                    Sample Preview Only
                  </span>
                </div>

                <div className="relative flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrevSlide}
                    aria-label="Previous preview image"
                    className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.1] flex items-center justify-center text-slate-300 hover:text-champagne-100 transition-colors flex-shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setZoomedSrc(currentSlide.src)}
                    className="flex-1 h-32 sm:h-36 rounded-lg overflow-hidden border border-white/[0.1] bg-midnight-950/80 hover:border-champagne-300/50 transition-all"
                  >
                    <img
                      src={currentSlide.src}
                      alt={currentSlide.alt}
                      className="w-full h-full object-cover object-top"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={handleNextSlide}
                    aria-label="Next preview image"
                    className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.1] flex items-center justify-center text-slate-300 hover:text-champagne-100 transition-colors flex-shrink-0"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-center gap-1.5 pt-0.5">
                  {REPORT_SLIDES.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSlideIdx(idx)}
                      aria-label={`Preview slide ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === slideIdx
                          ? 'w-5 bg-champagne-300'
                          : 'w-1.5 bg-white/[0.2] hover:bg-white/[0.35]'
                      } ${s.alt ? '' : ''}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Optional Add-On Subscription: $9.99/month */}
            <div className="rounded-xl border border-white/[0.14] bg-white/[0.02] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Crown className="w-4 h-4 text-champagne-300" />
                  <span className="text-xs font-mono uppercase tracking-wider text-champagne-200">
                    Optional Subscription
                  </span>
                  <span className="text-2xl font-serif font-medium text-champagne-50">
                    $9.99
                  </span>
                  <span className="text-xs text-slate-400">/month</span>
                </div>
                <p className="text-xs text-slate-300">
                  Optional ongoing plan for recurring weekly reports, daily horoscopes, and transit-based compatibility readings.
                </p>
                <ul className="space-y-1 text-xs text-slate-200 pt-0.5">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
                    Request an additional 10-page reading each week
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
                    Personalized daily horoscope
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
                    Time-sensitive compatibility readings updated as celestial bodies move
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => handleCheckout('monthly')}
                disabled={loadingPlan !== null}
                className="w-full sm:w-auto py-2.5 px-5 rounded-xl bg-white/[0.08] border border-champagne-400/35 text-xs font-semibold text-champagne-100 hover:bg-white/[0.14] transition-all disabled:opacity-50 flex-shrink-0"
              >
                {loadingPlan === 'monthly' ? (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Redirecting...
                  </span>
                ) : (
                  'Add Subscription ($9.99/mo)'
                )}
              </button>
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
