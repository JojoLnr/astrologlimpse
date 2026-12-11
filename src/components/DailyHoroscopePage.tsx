import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Loader2,
  Lock,
  Sparkles,
  Telescope,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { zodiacSigns } from '@/lib/zodiac';
import { ZodiacSymbol } from '@/components/ZodiacArt';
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
  const [selectedSign, setSelectedSign] = useState<string>('Aries');
  const [signDropdownOpen, setSignDropdownOpen] = useState(false);
  const [templates, setTemplates] = useState<HoroscopeTemplateRow[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [loadingTemplates, setLoadingTemplates] = useState<boolean>(true);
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

  // Pre-fill the user's sign from their latest reading/request if available
  useEffect(() => {
    if (!user) return;
    let active = true;

    async function detectUserSign() {
      const { data: readingRow } = await supabase
        .from('user_readings')
        .select('zodiac_sign')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!active) return;
      if (readingRow?.zodiac_sign) {
        setSelectedSign(readingRow.zodiac_sign);
        return;
      }

      const { data: reqRow } = await supabase
        .from('reading_requests')
        .select('zodiac_sign')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (active && reqRow?.zodiac_sign) {
        setSelectedSign(reqRow.zodiac_sign);
      }
    }

    void detectUserSign();
    return () => {
      active = false;
    };
  }, [user]);

  // Fetch daily templates for the selected zodiac sign
  useEffect(() => {
    let active = true;

    async function loadHoroscopeTemplates() {
      setLoadingTemplates(true);
      setFetchError('');

      const { data, error } = await supabase
        .from('horoscope_templates')
        .select(
          'id, zodiac_sign, cadence, slot_index, title, sky_strip_json, payload_json, created_at',
        )
        .eq('zodiac_sign', selectedSign)
        .eq('cadence', 'daily')
        .order('slot_index', { ascending: true });

      if (!active) return;

      if (error) {
        setFetchError(error.message || 'Unable to load daily sky telemetry.');
        setTemplates([]);
        setLoadingTemplates(false);
        return;
      }

      const rows = (data ?? []) as HoroscopeTemplateRow[];
      setTemplates(rows);

      if (rows.length > 0) {
        const todayStr = getTodayIsoDate();
        const exactDateIdx = rows.findIndex(
          (r) =>
            r.sky_strip_json?.date === todayStr ||
            r.payload_json?.date === todayStr,
        );
        if (exactDateIdx >= 0) {
          setActiveIndex(exactDateIdx);
        } else {
          // Rotate cleanly across available slots by day of month
          const dayRotationIdx = (new Date().getDate() - 1) % rows.length;
          setActiveIndex(dayRotationIdx);
        }
      } else {
        setActiveIndex(0);
      }

      setLoadingTemplates(false);
    }

    void loadHoroscopeTemplates();
    return () => {
      active = false;
    };
  }, [selectedSign]);

  const currentTemplate = templates[activeIndex] ?? null;
  const skyStrip = currentTemplate?.sky_strip_json ?? {};
  const payload = currentTemplate?.payload_json ?? {};
  const figures = Array.isArray(payload.figures) ? payload.figures : [];
  const highlights = Array.isArray(skyStrip.highlights) ? skyStrip.highlights : [];
  const signMeta =
    zodiacSigns.find((z) => z.name === selectedSign) ?? zodiacSigns[0];

  if (authLoading) {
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

          {/* Zodiac Sign Switcher */}
          <div className="relative">
            <button
              onClick={() => setSignDropdownOpen((o) => !o)}
              className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-champagne-400/25 bg-midnight-800/80 hover:border-champagne-400/50 text-xs sm:text-sm text-champagne-100 transition-all"
            >
              <ZodiacSymbol sign={signMeta.name} className="w-4 h-4 text-champagne-400" />
              <span className="font-medium">{signMeta.name}</span>
              <ChevronDown className="w-3.5 h-3.5 text-champagne-400/70" />
            </button>

            {signDropdownOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-xl border border-white/10 bg-midnight-900/95 backdrop-blur-xl shadow-2xl py-1.5 z-50 max-h-80 overflow-y-auto">
                {zodiacSigns.map((sign) => (
                  <button
                    key={sign.name}
                    onClick={() => {
                      setSelectedSign(sign.name);
                      setSignDropdownOpen(false);
                    }}
                    className={`w-full px-3.5 py-2 text-left text-xs sm:text-sm flex items-center justify-between hover:bg-white/[0.06] transition-colors ${
                      sign.name === selectedSign
                        ? 'text-champagne-300 bg-champagne-400/10'
                        : 'text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <ZodiacSymbol sign={sign.name} className="w-4 h-4 text-champagne-400" />
                      {sign.name}
                    </span>
                    <span className="text-[10px] text-slate-500">{sign.element}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-champagne-400/25 bg-champagne-400/10 text-champagne-300 text-xs mb-3">
              <Telescope className="w-3.5 h-3.5" />
              <span>DAILY EPHEMERIS BRIEFING</span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl text-champagne-50 tracking-tight">
              {signMeta.name} Daily Sky Pulse
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              {signMeta.dates} · {signMeta.element} Sign · Ruled by {signMeta.planet}
            </p>
          </div>

          {/* Slot / Day Switcher */}
          {templates.length > 1 && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-midnight-900/80 px-2 py-1.5 self-start sm:self-auto">
              <button
                onClick={() =>
                  setActiveIndex((prev) =>
                    prev > 0 ? prev - 1 : templates.length - 1,
                  )
                }
                className="p-1.5 rounded-lg hover:bg-white/10 text-champagne-300 transition-colors"
                aria-label="Previous day"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-2 text-xs font-mono text-champagne-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-champagne-400" />
                <span>
                  {skyStrip.date ||
                    payload.date ||
                    `Day ${currentTemplate?.slot_index ?? activeIndex + 1}`}
                </span>
              </div>
              <button
                onClick={() =>
                  setActiveIndex((prev) =>
                    prev < templates.length - 1 ? prev + 1 : 0,
                  )
                }
                className="p-1.5 rounded-lg hover:bg-white/10 text-champagne-300 transition-colors"
                aria-label="Next day"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Loading / Empty / Content */}
        {loadingTemplates ? (
          <div className="rounded-2xl border border-white/10 bg-midnight-900/60 p-12 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-champagne-400" />
            <p className="text-sm text-slate-400">
              Loading celestial figures for {selectedSign}...
            </p>
          </div>
        ) : fetchError ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-6 text-sm text-rose-200">
            {fetchError}
          </div>
        ) : !currentTemplate ? (
          <div className="rounded-2xl border border-white/10 bg-midnight-900/60 p-10 text-center space-y-2">
            <p className="font-serif text-xl text-champagne-200">
              No daily templates published for {selectedSign} yet
            </p>
            <p className="text-sm text-slate-400">
              Once your batch runs into <code>horoscope_templates</code>, today’s sky figures will appear here automatically.
            </p>
          </div>
        ) : (
          <>
            {/* Sky Strip Card (Always Visible Hook) */}
            <section className="rounded-2xl border border-champagne-400/25 bg-gradient-to-br from-midnight-800/90 to-midnight-900/90 p-6 sm:p-7 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono uppercase tracking-wider text-champagne-400">
                  {currentTemplate.title || `Day ${currentTemplate.slot_index} Sky Pulse`}
                </span>
                {(skyStrip.date || payload.date) && (
                  <span className="text-xs font-mono text-slate-400">
                    Edition: {skyStrip.date || payload.date}
                  </span>
                )}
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

            {/* Subscriber View vs Non-Subscriber Teaser */}
            {isSubscriber ? (
              <div className="space-y-6">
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
                      {/* Figure Header */}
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

                      {/* Ephemeris Numbers Strip */}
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

                      {/* Two-Column Explanation: Why We Look + What Numbers Mean */}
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

                {/* Daily Takeaway */}
                {payload.takeaway && (
                  <section className="rounded-2xl border border-champagne-400/30 bg-gradient-to-r from-champagne-500/10 via-midnight-800/90 to-champagne-500/10 p-6 sm:p-7 space-y-2">
                    <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-champagne-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Daily Takeaway</span>
                    </div>
                    <p className="font-serif text-lg sm:text-xl text-champagne-50 leading-relaxed">
                      {payload.takeaway}
                    </p>
                  </section>
                )}
              </div>
            ) : (
              /* Non-Subscriber Locked Preview */
              <section className="rounded-2xl border border-champagne-400/25 bg-midnight-900/80 p-6 sm:p-8 space-y-6">
                {figures[0] && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono uppercase tracking-wider text-champagne-400">
                        Figure 01 Preview · {figures[0].title}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs text-amber-300">
                        <Lock className="w-3.5 h-3.5" />
                        Subscribers Only
                      </span>
                    </div>

                    <div className="relative rounded-xl border border-white/10 bg-midnight-950/80 p-5 overflow-hidden">
                      <div className="blur-sm select-none pointer-events-none space-y-2 text-sm text-slate-300">
                        <p>{figures[0].why_we_look}</p>
                        <p>{figures[0].what_numbers_mean}</p>
                      </div>
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-midnight-950/60 backdrop-blur-[2px] p-4 text-center">
                        <p className="font-serif text-lg text-champagne-100">
                          Unlock all {figures.length || 3} celestial figures &amp; your Daily Takeaway
                        </p>
                        <p className="text-xs text-slate-400 mt-1 max-w-md">
                          Start your 30-day intro pass for $0.99 ($9.99/mo afterward, cancel anytime).
                        </p>
                        {user ? (
                          <button
                            onClick={() => setShowPaywall(true)}
                            className="mt-4 px-5 py-2.5 rounded-xl bg-champagne-400 hover:bg-champagne-300 text-midnight-950 font-medium text-sm transition-colors"
                          >
                            Unlock Daily Horoscopes — $0.99
                          </button>
                        ) : (
                          <button
                            onClick={() => void signInWithGoogle()}
                            className="mt-4 px-5 py-2.5 rounded-xl bg-champagne-400 hover:bg-champagne-300 text-midnight-950 font-medium text-sm transition-colors"
                          >
                            Sign In to Unlock
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {showPaywall && (
        <PaywallModal
          isOpen={showPaywall}
          onClose={() => setShowPaywall(false)}
          selectedSign={selectedSign}
        />
      )}
    </div>
  );
}
