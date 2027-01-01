import { useState } from 'react';
import {
  Check,
  ShieldCheck,
  Clock,
  Sparkles,
  FileText,
  Calendar,
  HeartHandshake,
  Loader2,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { StarryBackground } from './StarryBackground';
import { createCheckoutSession } from '@/lib/stripe';
import { useAuth } from '@/context/AuthContext';

export interface FullPackageTrialProps {
  onNavigate?: (path: string) => void;
  onRequireAuth?: () => void;
}

const SUBSCRIPTION_PRICE_ID = String(
  import.meta.env.VITE_STRIPE_MONTHLY_PRICE_ID ||
    import.meta.env.VITE_STRIPE_SUBSCRIPTION_PRICE_ID ||
    'price_1U2UjIHtzNB13yyaN1rnf69N',
);

const TOPICS = [
  'Natal Sun & Core Identity',
  'Moon Sign & Emotional Drive',
  'Rising Sign (Ascendant)',
  'Primary Active Transits',
  '10th House: Career & Path',
  '7th House: Relationships',
  'Lunar Phase Impact',
  'Chiron & Growth Edge',
  'Black Moon Lilith',
  'Weekly & Near-Term Timing',
];

const PERKS = [
  { icon: FileText, label: '10-Page Analytical Reading' },
  { icon: Calendar, label: 'Weekly Analytical Reports' },
  { icon: Sparkles, label: 'Daily Analytical Horoscopes' },
  { icon: HeartHandshake, label: 'Compatibility Readings' },
];

export function FullPackageTrial({ onNavigate, onRequireAuth }: FullPackageTrialProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const go = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleStartCheckout = async () => {
    setError('');
    if (!user) {
      if (onRequireAuth) {
        onRequireAuth();
      } else {
        go('/dashboard');
      }
      return;
    }

    setLoading(true);
    try {
      const origin = window.location.origin;
      const url = await createCheckoutSession(SUBSCRIPTION_PRICE_ID, {
        mode: 'subscription',
        planType: 'monthly',
        priceType: 'intro_monthly',
        flow: 'ad_10p_1d_3d',
        chargeDollarUpfront: true,
        successUrl: `${origin}/dashboard?checkout=success&flow=ad_10p&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${origin}${window.location.pathname}?checkout=cancelled`,
      });
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start checkout.');
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-midnight-950 text-slate-100 overflow-x-hidden">
      <StarryBackground />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[760px] h-[320px] bg-champagne-400/[0.05] rounded-full blur-3xl pointer-events-none" />

      <header className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => go('/')}
          className="font-serif text-xl sm:text-2xl text-champagne-100 tracking-tight hover:text-champagne-300 transition-colors"
        >
          Astrologlimpse
        </button>

        <button
          type="button"
          onClick={() =>
            user ? go('/dashboard') : onRequireAuth ? onRequireAuth() : go('/dashboard')
          }
          className="px-4 py-2 rounded-lg border border-champagne-400/25 bg-white/[0.03] text-xs sm:text-sm text-champagne-100 hover:border-champagne-400/45 transition-colors"
        >
          {user ? 'Dashboard' : 'Sign In'}
        </button>
      </header>

      <main className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-20">
        {/* Hero */}
        <section className="text-center max-w-2xl mx-auto mb-9">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-champagne-400/[0.08] border border-champagne-400/25 mb-4">
            <Sparkles className="w-3.5 h-3.5 text-champagne-300" />
            <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-champagne-200">
              10-Page Analytical Reading
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-serif font-light text-champagne-50 leading-tight mb-3">
            Start Your 10-Page Reading for <span className="text-champagne-300">$1</span>
          </h1>

          <p className="text-sm sm:text-base text-slate-300">
            Delivered in <strong className="text-champagne-100 font-medium">3 days</strong> • Free
            refund if late • <strong className="text-champagne-100 font-medium">$9.99/mo</strong>{' '}
            after • Cancel anytime
          </p>
        </section>

        {/* Main Offer Card */}
        <section className="rounded-2xl border border-champagne-400/30 bg-gradient-to-br from-midnight-800/90 via-[#0e1529]/90 to-midnight-950/95 backdrop-blur-xl p-6 sm:p-8 shadow-2xl">
          {/* Price Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/[0.08]">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-champagne-300">
                Full Trial Package
              </span>
              <h2 className="text-2xl sm:text-3xl font-serif text-champagne-50 mt-0.5">
                10-Page Dossier + Member Access
              </h2>
            </div>

            <div className="flex items-baseline gap-2.5 sm:text-right">
              <span className="text-4xl font-serif text-champagne-100">$1</span>
              <span className="text-xs font-mono text-slate-400 uppercase tracking-wider">
                3-day window • then $9.99/mo
              </span>
            </div>
          </div>

          {/* 3-Step Visual Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-6 border-b border-white/[0.08]">
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <div className="text-[11px] font-mono text-champagne-300 uppercase mb-1">
                1. $1 Anti-Scam Check
              </div>
              <p className="text-xs text-slate-300">
                Filters out bots &amp; fake cards so real members get fast delivery.
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <div className="text-[11px] font-mono text-champagne-300 uppercase mb-1">
                2. 3-Day Refund Guarantee
              </div>
              <p className="text-xs text-slate-300">
                Reading arrives within 3 days—or you get a refund and still keep it.
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <div className="text-[11px] font-mono text-champagne-300 uppercase mb-1">
                3. $9.99/mo • Cancel Anytime
              </div>
              <p className="text-xs text-slate-300">
                Continues at $9.99/mo after 3 days unless canceled anytime in billing.
              </p>
            </div>
          </div>

          {/* 10 Analytical Sections */}
          <div className="py-6 border-b border-white/[0.08]">
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="text-[11px] font-mono uppercase tracking-[0.15em] text-slate-400">
                Inside the 10-Page Reading
              </h3>
              <span className="text-[11px] font-mono text-champagne-300/80">10 SECTIONS</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TOPICS.map((topic, idx) => (
                <div
                  key={topic}
                  className="flex items-center gap-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05] px-3 py-2 text-xs sm:text-sm text-slate-200"
                >
                  <span className="font-mono text-[11px] text-champagne-300/80 w-5">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <Check className="w-3.5 h-3.5 text-champagne-300 shrink-0" />
                  <span className="truncate">{topic}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Member Perks */}
          <div className="py-6">
            <h3 className="text-[11px] font-mono uppercase tracking-[0.15em] text-slate-400 mb-3.5">
              Included Member Perks
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PERKS.map((perk) => {
                const Icon = perk.icon;
                return (
                  <div
                    key={perk.label}
                    className="flex items-center gap-3 rounded-xl border border-champagne-400/15 bg-champagne-400/[0.04] px-3.5 py-2.5"
                  >
                    <Icon className="w-4 h-4 text-champagne-300 shrink-0" />
                    <span className="text-xs sm:text-sm text-champagne-50">{perk.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* CTA */}
          <button
            type="button"
            onClick={handleStartCheckout}
            disabled={loading}
            className="w-full py-4 px-6 rounded-xl bg-gradient-to-r from-champagne-400 to-champagne-300 text-midnight-950 font-medium text-sm sm:text-base flex items-center justify-center gap-2 hover:brightness-105 transition-all disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Redirecting to Stripe...</span>
              </>
            ) : (
              <>
                <span>Get My 10-Page Reading — $1 Today</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {error && <p className="mt-3 text-center text-xs sm:text-sm text-red-400">{error}</p>}

          {/* Trust Footer Badges */}
          <div className="mt-4 pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[11px] font-mono text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-champagne-300/80" /> $1 anti-fraud verification
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-champagne-300/80" /> 3-day delivery + refund if late
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-champagne-300/80" /> Cancel anytime
            </span>
          </div>
        </section>
      </main>
    </div>
  );
}
