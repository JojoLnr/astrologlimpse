import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Loader2,
  Lock,
  Sparkles,
  Telescope,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { zodiacSigns } from '@/lib/zodiac';
import { StarryBackground } from '@/components/StarryBackground';
import { PaywallModal } from '@/components/PaywallModal';

interface DailyHoroscopePageProps {
  onNavigateHome: () => void;
  onNavigateDashboard: () => void;
}

interface HoroscopeFigure {
  figure_number?: number;
  title?: string;
  celestial_objects?: string[];
  numbers?: Record<string, number | string>;
  why_we_look?: string;
  what_numbers_mean?: string;
}

interface SkyStripJson {
  date?: string;
  slot_index?: number;
  highlights?: string[];
  hook?: string;
}

interface HoroscopePayloadJson {
  date?: string;
  figures?: HoroscopeFigure[];
  takeaway?: string;
}

interface HoroscopeTemplateRow {
  id: string;
  zodiac_sign: string;
  cadence: string;
  slot_index: number;
  title: string | null;
  sky_strip_json: SkyStripJson | null;
  payload_json: HoroscopePayloadJson | null;
  created_at: string;
}

function formatMetricLabel(key: string): string {
  return key
    .replace(/_deg_per_day$/i, ' pace')
    .replace(/_deg_in_/i, ' in ')
    .replace(/_deg$/i, '')
    .replace(/_pct$/i, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatMetricValue(key: string, val: number | string): string {
  if (typeof val === 'string') return val;
  if (key.endsWith('_deg_per_day')) return `${val}°/day`;
  if (key.endsWith('_pct')) return `${val}%`;
  if (key.includes('_deg')) return `${val}°`;
  return String(val);
}

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function DailyHoroscopePage({
  onNavigateHome,
  onNavigateDashboard,
}: DailyHoroscopePageProps) {
  const { user, profile, loading: authLoading, signInWithGoogle } = useAuth();
  const [userSign, setUserSign] = useState<string | null>(null);
  const [loadingSign, setLoadingSign] = useState<boolean>(true);
  const [todayTemplate, setTodayTemplate] = useState<HoroscopeTemplateRow | null>(null);
  const [loadingTemplate, setLoadingTemplate] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string>('');
  const [showPaywall, setShowPaywall] = useState<boolean>(false);

  const isSubscriber = useMemo(() => {
    if (!profile) return false;
    const isMonthly = profile.subscription_status === 'monthly';
    const hasWeekly =
      Boolean(profile.weekly_unlocked_until) &&
      new Date(String(profile.weekly_unlocked_until)) > new Date();
    return Boolean(isMonthly || hasWeekly);
  }, [profile]);

  // Resolve the signed-in user's Sun sign from their reading history
  useEffect(() => {
    let active = true;

    async function resolveUserSign() {
      if (!user) {
        if (active) {
          setUserSign(null);
          setLoadingSign(false);
        }
        return;
      }

      setLoadingSign(true);

      const { data: readingRow } = await supabase
        .from('user_readings')
        .select('zodiac_sign')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!active) return;
      if (readingRow?.zodiac_sign) {
        setUserSign(readingRow.zodiac_sign);
        setLoadingSign(false);
        return;
      }

      const { data: reqRow } = await supabase
        .from('reading_requests')
        .select('zodiac_sign')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!active) return;
      setUserSign(reqRow?.zodiac_sign ?? 'Aries');
      setLoadingSign(false);
    }

    void resolveUserSign();
    return () => {
      active = false;
    };
  }, [user]);

  // Fetch ONLY today's daily horoscope for the user's sign once verified as a subscriber
  useEffect(() => {
    let active = true;

    async function loadTodayHoroscope() {
      if (!user || !isSubscriber || !userSign || loadingSign) {
        if (active) {
          setTodayTemplate(null);
          setLoadingTemplate(false);
        }
        return;
      }

      setLoadingTemplate(true);
      setFetchError('');

      const { data, error } = await supabase
        .from('horoscope_templates')
        .select(
          'id, zodiac_sign, cadence, slot_index, title, sky_strip_json, payload_json, created_at',
        )
        .eq('zodiac_sign', userSign)
        .eq('cadence', 'daily')
        .order('slot_index', { ascending: true });

      if (!active) return;

      if (error) {
        setFetchError(error.message || 'Unable to load today’s horoscope.');
        setTodayTemplate(null);
        setLoadingTemplate(false);
        return;
      }

      const rows = (data ?? []) as HoroscopeTemplateRow[];
      if (rows.length === 0) {
        setTodayTemplate(null);
        setLoadingTemplate(false);
        return;
      }

      const todayStr = getTodayIsoDate();
      const matchedToday =
        rows.find(
          (r) =>
            r.sky_strip_json?.date === todayStr ||
            r.payload_json?.date === todayStr,
        ) ?? rows[(new Date().getDate() - 1) % rows.length];

      setTodayTemplate(matchedToday);
      setLoadingTemplate(false);
    }

    void loadTodayHoroscope();
    return () => {
      active = false;
    };
  }, [user, isSubscriber, userSign, loadingSign]);

  const signMeta = useMemo(
    () => zodiacSigns.find((z) => z.name === (userSign || 'Aries')) ?? zodiacSigns[0],
    [userSign],
  );

  const skyStrip = todayTemplate?.sky_strip_json ?? {};
  const payload = todayTemplate?.payload_json ?? {};
  const figures = Array.isArray(payload.figures) ? payload.figures : [];
  const highlights = Array.isArray(skyStrip.highlights) ? skyStrip.highlights : [];
  const displayDate = skyStrip.date || payload.date || getTodayIsoDate();

  if (authLoading || (user && loadingSign)) {
    return (
      <div className="min-h-screen bg-midnight-950 flex items-center justify-center">
        <StarryBackground />
        <Loader2 className="w-8 h-8 animate-spin text-champagne-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-midnight-950 text-champagne-100 relative overflow-x-hidden">
      <StarryBackground />

      {/* Top Navigation */}
      <header className="relative z-20 border-b border-white/[0.06] bg-midnight-950/70 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={onNavigateDashboard}
              className="inline-flex items-center gap-2 text-xs sm:text-sm text-champagne-300/80 hover:text-champagne-100 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Dashboard</span>
            </button>
            <span className="text-white/15">|</span>
            <button
              onClick={onNavigateHome}
              className="font-serif text-base sm:text-lg tracking-wide text-champagne-100 hover:text-champagne-300 transition-colors"
            >
              Astrologlimpse
            </button>
          </div>

          {user && isSubscriber && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-champagne-400/25 bg-midnight-800/80 text-xs font-mono text-champagne-200">
              <span>{signMeta.name}</span>
              <span className="text-white/20">·</span>
              <span>{displayDate}</span>
            </div>
          )}
        </div>
      </header>

      <main className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Strict Access Gate for Non-Subscribers / Signed-Out Visitors */}
        {!user || !isSubscriber ? (
          <section className="rounded-3xl border border-champagne-400/25 bg-midnight-900/85 backdrop-blur-xl p-8 sm:p-12 text-center space-y-5 max-w-2xl mx-auto mt-6">
            <div className="w-12 h-12 rounded-2xl border border-champagne-400/30 bg-champagne-400/10 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5 text-champagne-300" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-mono uppercase tracking-widest text-champagne-400">
                Subscriber Access Only
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl text-champagne-50">
                Daily Horoscopes Are Reserved for Subscribers
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed max-w-lg mx-auto">
                Your daily sky figures, explanations, and takeaways are available exclusively to active subscribers.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {user ? (
                <button
                  onClick={() => setShowPaywall(true)}
                  className="px-6 py-3 rounded-xl bg-champagne-400 hover:bg-champagne-300 text-midnight-950 font-medium text-sm transition-colors"
                >
                  Subscribe to Unlock Daily Readings
                </button>
              ) : (
                <button
                  onClick={() => void signInWithGoogle()}
                  className="px-6 py-3 rounded-xl bg-champagne-400 hover:bg-champagne-300 text-midnight-950 font-medium text-sm transition-colors"
                >
                  Sign In with Google
                </button>
              )}
              <button
                onClick={onNavigateDashboard}
                className="px-5 py-3 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-sm text-champagne-100 transition-colors"
              >
                Back to Dashboard
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Header for Today's Reading in User's Sign */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-champagne-400/25 bg-champagne-400/10 text-champagne-300 text-xs mb-3">
                  <Telescope className="w-3.5 h-3.5" />
                  <span>TODAY’S HOROSCOPE · {signMeta.name.toUpperCase()}</span>
                </div>
                <h1 className="font-serif text-3xl sm:text-4xl text-champagne-50 tracking-tight">
                  {signMeta.name} — {displayDate}
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                  {signMeta.element} Sign · Ruled by {signMeta.planet}
                </p>
              </div>
            </div>

            {loadingTemplate ? (
              <div className="rounded-2xl border border-white/10 bg-midnight-900/60 p-12 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-7 h-7 animate-spin text-champagne-400" />
                <p className="text-sm text-slate-400">
                  Loading today’s sky figures for {signMeta.name}...
                </p>
              </div>
            ) : fetchError ? (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-6 text-sm text-rose-200">
                {fetchError}
              </div>
            ) : !todayTemplate ? (
              <div className="rounded-2xl border border-white/10 bg-midnight-900/60 p-10 text-center space-y-2">
                <p className="font-serif text-xl text-champagne-200">
                  Today’s horoscope for {signMeta.name} is not available yet
                </p>
                <p className="text-sm text-slate-400">
                  Check back once today’s template is published for {signMeta.name}.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Sky Strip */}
                {(highlights.length > 0 || skyStrip.hook) && (
                  <section className="rounded-2xl border border-champagne-400/25 bg-gradient-to-br from-midnight-800/90 to-midnight-900/90 p-6 sm:p-7 shadow-xl space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono uppercase tracking-wider text-champagne-400">
                        {todayTemplate.title || 'Today’s Sky Overview'}
                      </span>
                      <span className="text-xs font-mono text-slate-400">
                        {displayDate}
                      </span>
                    </div>

                    {highlights.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {highlights.map((item, idx) => (
                          <span
                            key={idx}
                            className="px-3 py-1.5 rounded-lg border border-white/10 bg-midnight-950/70 text-xs font-mono text-champagne-200"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    )}

                    {skyStrip.hook && (
                      <p className="font-serif text-lg sm:text-xl text-champagne-100 leading-relaxed">
                        {skyStrip.hook}
                      </p>
                    )}
                  </section>
                )}

                {/* Today's Celestial Figures */}
                {figures.map((fig, idx) => {
                  const numEntries = fig.numbers
                    ? Object.entries(fig.numbers)
                    : [];
                  const objects = Array.isArray(fig.celestial_objects)
                    ? fig.celestial_objects
                    : [];

                  return (
                    <article
                      key={idx}
                      className="rounded-2xl border border-white/10 bg-midnight-900/75 backdrop-blur-md p-6 sm:p-7 space-y-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] pb-4">
                        <div>
                          <div className="text-[11px] font-mono uppercase tracking-widest text-champagne-400 mb-1">
                            Figure 0{fig.figure_number ?? idx + 1}
                          </div>
                          <h2 className="font-serif text-xl sm:text-2xl text-champagne-50">
                            {fig.title || `Celestial Figure ${idx + 1}`}
                          </h2>
                        </div>

                        {objects.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {objects.map((obj, oIdx) => (
                              <span
                                key={oIdx}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-champagne-400/10 border border-champagne-400/25 text-xs text-champagne-200"
                              >
                                <Compass className="w-3 h-3 text-champagne-400" />
                                {obj}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {numEntries.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {numEntries.map(([k, v]) => (
                            <div
                              key={k}
                              className="rounded-xl border border-white/[0.07] bg-midnight-950/70 px-4 py-3"
                            >
                              <div className="text-[11px] font-mono text-slate-400">
                                {formatMetricLabel(k)}
                              </div>
                              <div className="text-base sm:text-lg font-mono font-semibold text-champagne-300 mt-0.5">
                                {formatMetricValue(k, v)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {fig.why_we_look && (
                          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-1.5">
                            <div className="text-xs font-mono uppercase tracking-wider text-champagne-400">
                              Why We Look at This
                            </div>
                            <p className="text-sm text-slate-200 leading-relaxed">
                              {fig.why_we_look}
                            </p>
                          </div>
                        )}

                        {fig.what_numbers_mean && (
                          <div className="rounded-xl border border-champagne-400/15 bg-champagne-400/[0.04] p-4 space-y-1.5">
                            <div className="text-xs font-mono uppercase tracking-wider text-champagne-300">
                              What the Numbers Mean
                            </div>
                            <p className="text-sm text-champagne-100/95 leading-relaxed">
                              {fig.what_numbers_mean}
                            </p>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}

                {/* Today's Takeaway */}
                {payload.takeaway && (
                  <section className="rounded-2xl border border-champagne-400/30 bg-gradient-to-r from-champagne-500/10 via-midnight-800/90 to-champagne-500/10 p-6 sm:p-7 space-y-2">
                    <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-champagne-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Today’s Takeaway</span>
                    </div>
                    <p className="font-serif text-lg sm:text-xl text-champagne-50 leading-relaxed">
                      {payload.takeaway}
                    </p>
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>

      <PaywallModal open={showPaywall} onClose={() => setShowPaywall(false)} />
    </div>
  );
}
