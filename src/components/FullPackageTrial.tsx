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

interface AdReadingLandingProps {
  onNavigate?: (path: string) => void;
  onRequireAuth?: () => void;
}

const SUBSCRIPTION_PRICE_ID = String(
  import.meta.env.VITE_STRIPE_MONTHLY_PRICE_ID ||
    import.meta.env.VITE_STRIPE_SUBSCRIPTION_PRICE_ID ||
    'price_1U2UjIHtzNB13yyaN1rnf69N',
);

const BLUEPRINT_TOPICS = [
  'Natal Sun & Core Identity',
  'Moon Sign & Emotional Architecture',
  'Rising Sign (Ascendant) & First Impressions',
  'Primary Active Transits',
  '10th House: Career & Public Direction',
  '7th House: Partnership & Relational Patterns',
  'Current Lunar Phase Impact',
  'Chiron Placement & Growth Edge',
  'Black Moon Lilith & Shadow Dynamics',
  'Weekly & Near-Term Timing Outlook',
];

const INCLUDED_PERKS = [
  {
    icon: FileText,
    title: '10-Page Analytical Reading',
    detail: 'Structured, detailed breakdown delivered to your reading link within 3 days.',
  },
  {
    icon: Calendar,
    title: 'Weekly Analytical Reports',
    detail: 'Ongoing weekly guidance while your membership is active.',
  },
  {
    icon: Sparkles,
    title: 'Daily Analytical Horoscopes',
    detail: 'Daily transit and planetary focus updates for active members.',
  },
  {
    icon: HeartHandshake,
    title: 'Compatibility Readings',
    detail: 'Explore relationship and sign dynamics across pairings and timing.',
  },
];

export function AdReadingLanding({ onNavigate, onRequireAuth }: AdReadingLandingProps) {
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

      <header className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => go('/')}
          className="font-serif text-xl sm:text-2xl text-champagne-100 tracking-tight hover:text-champagne-300 transition-colors"
        >
          Astrologlimpse
        </button>

        <div className="flex items-center gap-3">
          {user ? (
            <button
              type="button"
              onClick={() => go('/dashboard')}
              className="px-4 py-2 rounded-lg border border-champagne-400/25 bg-white/[0.03] text-xs sm:text-sm text-champagne-100 hover:border-champagne-400/45 transition-colors"
            >
              Dashboard
            </button>
          ) : (
            <button
              type="button"
              onClick={() => (onRequireAuth ? onRequireAuth() : go('/dashboard'))}
              className="px-4 py-2 rounded-lg border border-champagne-400/25 bg-white/[0.03] text-xs sm:text-sm text-champagne-100 hover:border-champagne-400/45 transition-colors"
            >
              Sign In
            </button>
          )}
        </div>
      </header>

      <main className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-20">
        {/* Hero */}
        <section className="text-center max-w-3xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-champagne-400/[0.07] border border-champagne-400/20 mb-5">
            <Sparkles className="w-3.5 h-3.5 text-champagne-300" />
            <span className="text-xs uppercase tracking-[0.16em] text-champagne-200">
              10-Page Analytical Reading
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-serif font-light text-champagne-50 leading-tight mb-4">
            Your Complete 10-Page Analytical Reading — Start for $1 Today
          </h1>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-2xl mx-auto">
            Get a structured 10-page analytical reading delivered within 3 days, plus member access to
            weekly reports, daily analytical horoscopes, and compatibility readings.
          </p>
        </section>

        {/* Main Offer & Paywall Card */}
        <section className="max-w-3xl mx-auto rounded-2xl border border-champagne-400/25 bg-gradient-to-br from-midnight-800/90 to-midnight-950/95 p-6 sm:p-8 shadow-2xl mb-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/10">
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-champagne-300 mb-1">
                Today&apos;s Offer
              </p>
              <h2 className="text-2xl sm:text-3xl font-serif text-champagne-50">
                10-Page Reading + Member Access
              </h2>
            </div>
            <div className="sm:text-right">
              <div className="text-3xl sm:text-4xl font-serif text-champagne-100">$1 today</div>
              <div className="text-xs text-slate-400">
                3-day window • then $9.99/mo • cancel anytime
              </div>
            </div>
          </div>

          {/* 10-Point Breakdown */}
          <div className="py-6 border-b border-white/10">
            <h3 className="text-xs uppercase tracking-[0.14em] text-slate-400 mb-3.5">
              What Your 10-Page Analytical Reading Covers
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {BLUEPRINT_TOPICS.map((topic) => (
                <div key={topic} className="flex items-center gap-2.5 text-sm text-slate-200">
                  <Check className="w-4 h-4 text-champagne-300 shrink-0" />
                  <span>{topic}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Anti-Fraud / $1 Explanation, Guarantee & Cancel Anytime */}
          <div className="py-6 space-y-4 text-sm text-slate-300">
            <div className="flex items-start gap-3 rounded-xl bg-white/[0.03] border border-white/[0.08] p-4">
              <Lock className="w-4 h-4 text-champagne-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-champagne-100 mb-1">
                  Why $1 upfront? (Anti-fraud &amp; scam prevention)
                </p>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  We charge $1 upfront rather than running an unverified $0 trial to filter out
                  automated bot/scam signups and fake cards so real members get fast delivery and
                  stable service.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl bg-white/[0.03] border border-white/[0.08] p-4">
              <Clock className="w-4 h-4 text-champagne-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-champagne-100 mb-1">
                  3-Day Delivery Window &amp; Late-Delivery Refund Guarantee
                </p>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Your 10-page reading is delivered within 3 days. If delivery goes past 3 days, we
                  refund your payment and still deliver your reading. After the 3-day window,
                  membership renews at $9.99/month unless you cancel beforehand.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl bg-white/[0.03] border border-white/[0.08] p-4">
              <ShieldCheck className="w-4 h-4 text-champagne-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-champagne-100 mb-1">Cancel Anytime</p>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  No long-term lock-in. Cancel anytime before your next billing date in your account
                  settings or billing portal.
                </p>
              </div>
            </div>
          </div>

          {/* CTA */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleStartCheckout}
              disabled={loading}
              className="w-full py-4 px-6 rounded-xl bg-gradient-to-r from-champagne-400 to-champagne-300 text-midnight-950 font-medium text-sm sm:text-base flex items-center justify-center gap-2 hover:brightness-105 transition-all disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Redirecting to checkout...</span>
                </>
              ) : (
                <>
                  <span>Start 10-Page Reading for $1</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            {error && (
              <p className="mt-3 text-center text-xs sm:text-sm text-red-400">{error}</p>
            )}
          </div>
        </section>

        {/* Member Perks Grid */}
        <section className="max-w-4xl mx-auto">
          <h2 className="text-xl sm:text-2xl font-serif text-champagne-50 text-center mb-6">
            Included With Membership Access
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {INCLUDED_PERKS.map((perk) => {
              const Icon = perk.icon;
              return (
                <div
                  key={perk.title}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-5 flex items-start gap-3.5"
                >
                  <div className="w-9 h-9 rounded-lg bg-champagne-400/10 border border-champagne-400/20 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-champagne-300" />
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-champagne-100 mb-1">{perk.title}</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">{perk.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
