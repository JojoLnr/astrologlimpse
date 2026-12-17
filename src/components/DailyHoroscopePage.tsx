import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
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
  numbers?: Record<string, unknown>;
  why_we_look?: string;
  what_numbers_mean?: string;
}

interface HoroscopePayload {
  date?: string;
  slot_index?: number;
  figures?: HoroscopeFigure[];
  takeaway?: string;
}

interface HoroscopeSkyStrip {
  date?: string;
  slot_index?: number;
  highlights?: string[];
  hook?: string;
}

interface HoroscopeTemplateRow {
  id: string;
  zodiac_sign: string;
  cadence: string;
  slot_index: number;
  title: string | null;
  sky_strip_json: HoroscopeSkyStrip | null;
  payload_json: HoroscopePayload | null;
  created_at?: string;
}

const SIGN_ORDER = zodiacSigns.map((z) => z.name);

const WHOLE_SIGN_HOUSE_FOCUS: Record<number, string> = {
  1: '1st House (Self & Presence)',
  2: '2nd House (Values & Resources)',
  3: '3rd House (Voice & Daily Pace)',
  4: '4th House (Home & Roots)',
  5: '5th House (Creativity & Joy)',
  6: '6th House (Routines & Well-Being)',
  7: '7th House (Partnerships & Bonds)',
  8: '8th House (Shared Stakes & Depth)',
  9: '9th House (Perspective & Horizon)',
  10: '10th House (Career & Standing)',
  11: '11th House (Community & Aims)',
  12: '12th House (Rest & Quiet Renewal)',
};

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getWholeSignHouse(userSign: string, transitSign: string): number | null {
  const uIdx = SIGN_ORDER.findIndex((s) => s.toLowerCase() === userSign.toLowerCase());
  const tIdx = SIGN_ORDER.findIndex((s) => s.toLowerCase() === transitSign.toLowerCase());
  if (uIdx < 0 || tIdx < 0) return null;
  return ((tIdx - uIdx + 12) % 12) + 1;
}

function inferHouseBadge(text: string, userSign: string): string | null {
  const houseMatch = text.match(/\b([1-9]|1[0-2])(?:st|nd|rd|th)\s+house\b/i);
  if (houseMatch) {
    const num = Number(houseMatch[1]);
    return WHOLE_SIGN_HOUSE_FOCUS[num] ?? `${num}th House`;
  }
  for (const sign of SIGN_ORDER) {
    if (new RegExp(`\\b${sign}\\b`, 'i').test(text)) {
      const h = getWholeSignHouse(userSign, sign);
      if (h) return WHOLE_SIGN_HOUSE_FOCUS[h];
    }
  }
  return null;
}

function extractDegreeValue(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return ((val % 30) + 30) % 30;
  }
  if (typeof val === 'string') {
    const match = val.match(/(-?\d+(?:\.\d+)?)\s*°?/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n)) return ((n % 30) + 30) % 30;
    }
  }
  return null;
}

function extractIlluminationPct(numbers: Record<string, unknown>): number | null {
  for (const [k, v] of Object.entries(numbers)) {
    if (/illum|phase|moon/i.test(k)) {
      if (typeof v === 'number' && v >= 0 && v <= 100) return v;
      if (typeof v === 'string') {
        const m = v.match(/(\d+(?:\.\d+)?)\s*%/);
        if (m) return Math.min(100, Math.max(0, Number(m[1])));
      }
    }
  }
  return null;
}

function MoonDiscVisual({ pct }: { pct: number }) {
  const clamped = Math.min(100, Math.max(0, pct));
  const rx = Math.abs(Math.cos((clamped / 100) * Math.PI)) * 12;
  const waxing = clamped <= 50;
  const sweep = waxing ? (rx > 6 ? 1 : 0) : 1;
  const d =
    clamped >= 98
      ? 'M 14 2 A 12 12 0 1 0 13.99 2 Z'
      : `M 14 2 A 12 12 0 0 1 14 26 A ${Math.max(1.5, rx)} 12 0 0 ${sweep} 14 2 Z`;

  return (
    <div className="inline-flex items-center gap-2 text-[11px] font-mono text-champagne-200">
      <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" aria-hidden="true">
        <circle
          cx="14"
          cy="14"
          r="12"
          fill="#0f172a"
          stroke="rgba(226, 194, 134, 0.45)"
          strokeWidth="1.5"
        />
        <path d={d} fill="#e5be7b" />
      </svg>
      <span>{Math.round(clamped)}% lit</span>
    </div>
  );
}

function DegreeArcMarker({ deg }: { deg: number }) {
  const pct = Math.min(100, Math.max(0, (deg / 30) * 100));
  return (
    <div className="mt-2 space-y-1">
      <div className="flex justify-between text-[10px] font-mono text-slate-400">
        <span>0°</span>
        <span className="text-champagne-300">{deg.toFixed(1)}° in sign</span>
        <span>30°</span>
      </div>
      <div className="relative h-1.5 w-full rounded-full bg-white/[0.08] overflow-visible">
        <div
          className="h-full rounded-full bg-gradient-to-r from-champagne-400/40 to-champagne-300"
          style={{ width: `${pct}%` }}
        />
        <span
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-champagne-200 border border-slate-950 shadow"
          style={{ left: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function DailyHoroscopePage({
  onNavigateHome,
  onNavigateDashboard,
}: DailyHoroscopePageProps) {
  const { user, profile, loading: authLoading, signInWithGoogle } = useAuth();
  const [userSign, setUserSign] = useState<string>('Capricorn');
  const [templates, setTemplates] = useState<HoroscopeTemplateRow[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [loadingTemplates, setLoadingTemplates] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string>('');
  const [showPaywall, setShowPaywall] = useState<boolean>(false);

  const todayIso = useMemo(() => getTodayIsoDate(), []);

  const isSubscriber = useMemo(() => {
    if (!profile) return false;
    const isMonthly = profile.subscription_status === 'monthly';
    const hasWeekly =
      Boolean(profile.weekly_unlocked_until) &&
      new Date(String(profile.weekly_unlocked_until)) > new Date();
    return Boolean(isMonthly || hasWeekly);
  }, [profile]);

  useEffect(() => {
    if (!user) {
      setUserSign('Capricorn');
      return;
    }
    let active = true;

    async function resolveUserSign() {
      const { data: byId } = await supabase
        .from('user_readings')
        .select('zodiac_sign')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (active && byId?.zodiac_sign) {
        setUserSign(byId.zodiac_sign);
        return;
      }

      if (user!.email) {
        const { data: byEmail } = await supabase
          .from('user_readings')
          .select('zodiac_sign')
          .ilike('email', user!.email)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (active && byEmail?.zodiac_sign) {
          setUserSign(byEmail.zodiac_sign);
        }
      }
    }

    void resolveUserSign();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    let active = true;

    async function loadTodayHoroscope() {
      if (!user || !isSubscriber) {
        if (active) {
          setTemplates([]);
          setLoadingTemplates(false);
          setFetchError('');
        }
        return;
      }

      setLoadingTemplates(true);
      setFetchError('');

      const { data, error } = await supabase
        .from('horoscope_templates')
        .select(
          'id, zodiac_sign, cadence, slot_index, title, sky_strip_json, payload_json, created_at',
        )
        .ilike('zodiac_sign', userSign)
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
        const exactDateIdx = rows.findIndex(
          (r) =>
            r.sky_strip_json?.date === todayIso ||
            r.payload_json?.date === todayIso,
        );
        if (exactDateIdx >= 0) {
          setActiveIndex(exactDateIdx);
        } else {
          const dayRotationIdx = (new Date().getDate() - 1) % rows.length;
          setActiveIndex(dayRotationIdx);
        }
      } else {
        setActiveIndex(0);
      }

      setLoadingTemplates(false);
    }

    void loadTodayHoroscope();
    return () => {
      active = false;
    };
  }, [user, isSubscriber, userSign, todayIso]);

  const currentTemplate = templates[activeIndex] ?? null;
  const skyStrip = currentTemplate?.sky_strip_json ?? {};
  const payload = currentTemplate?.payload_json ?? {};
  const figures = Array.isArray(payload.figures) ? payload.figures : [];
  const highlights = Array.isArray(skyStrip.highlights) ? skyStrip.highlights : [];
  const signMeta =
    zodiacSigns.find((z) => z.name.toLowerCase() === userSign.toLowerCase()) ??
    zodiacSigns[0];

  if (authLoading) {
    return (
      <div className="min-h-screen bg-midnight-950 flex items-center justify-center">
        <StarryBackground />
        <Loader2 className="w-8 h-8 animate-spin text-champagne-400" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen text-slate-100">
      <StarryBackground />

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-400 hover:text-champagne-300 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Home
          </button>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-champagne-200">
              <Calendar className="w-3.5 h-3.5 text-champagne-400" />
              Today · {todayIso}
            </span>

            {user && (
              <button
                type="button"
                onClick={onNavigateDashboard}
                className="px-4 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-mono uppercase tracking-wider text-champagne-200 transition-colors"
              >
                Dashboard
              </button>
            )}
          </div>
        </div>

        <header className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-champagne-400/10 border border-champagne-400/30 text-xs font-mono uppercase tracking-wider text-champagne-300">
            <Telescope className="w-3.5 h-3.5" />
            Daily Horoscope · {signMeta.name}
          </div>

          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center border border-white/[0.1]"
              style={{
                background: `${signMeta.color}18`,
                color: signMeta.color,
              }}
            >
              <ZodiacSymbol sign={signMeta} className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-4xl font-serif font-light text-champagne-50">
                {currentTemplate?.title ||
                  `Today's Sky for ${signMeta.name}`}
              </h1>
              <p className="text-xs font-mono text-slate-400 mt-0.5">
                {signMeta.name} ({signMeta.element} · Ruled by {signMeta.planet}) · Locked to {todayIso}
              </p>
            </div>
          </div>

          {skyStrip.hook && (
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              {skyStrip.hook}
            </p>
          )}
        </header>

        {!user ? (
          <div className="rounded-2xl bg-slate-900/75 border border-white/[0.08] p-8 text-center space-y-4">
            <Compass className="w-8 h-8 text-champagne-400 mx-auto" />
            <h2 className="text-xl font-serif text-champagne-100">
              Sign in to view today&apos;s reading for {signMeta.name}
            </h2>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider hover:bg-champagne-300 transition-colors"
            >
              Continue with Google
            </button>
          </div>
        ) : !isSubscriber ? (
          <div className="rounded-2xl bg-slate-900/75 border border-champagne-400/25 p-8 text-center space-y-4">
            <Lock className="w-8 h-8 text-champagne-400 mx-auto" />
            <h2 className="text-xl font-serif text-champagne-100">
              Unlock today&apos;s {signMeta.name} horoscope
            </h2>
            <button
              type="button"
              onClick={() => setShowPaywall(true)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider hover:bg-champagne-300 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              Unlock Daily Horoscopes
            </button>
          </div>
        ) : loadingTemplates ? (
          <div className="py-12 flex items-center justify-center gap-3 text-xs font-mono text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin text-champagne-400" />
            Loading today&apos;s {signMeta.name} reading...
          </div>
        ) : fetchError ? (
          <div className="rounded-2xl bg-red-950/40 border border-red-400/25 p-6 text-xs font-mono text-red-200">
            {fetchError}
          </div>
        ) : !currentTemplate ? (
          <div className="rounded-2xl bg-slate-900/75 border border-white/[0.08] p-8 text-center text-sm text-slate-400">
            No daily reading is published for {signMeta.name} today ({todayIso}) yet.
          </div>
        ) : (
          <div className="space-y-6">
            {highlights.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {highlights.slice(0, 3).map((item, idx) => {
                  const houseTag = inferHouseBadge(item, signMeta.name);
                  return (
                    <div
                      key={`${item}-${idx}`}
                      className="rounded-2xl bg-slate-900/75 border border-champagne-400/20 p-4 space-y-1.5"
                    >
                      {houseTag && (
                        <span className="inline-block text-[10px] font-mono uppercase tracking-wider text-champagne-300">
                          {houseTag}
                        </span>
                      )}
                      <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                        {item}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-5">
              {figures.map((fig, idx) => {
                const figNum = fig.figure_number ?? idx + 1;
                const nums =
                  fig.numbers && typeof fig.numbers === 'object'
                    ? fig.numbers
                    : {};
                const illum = extractIlluminationPct(nums);
                const contextText = `${fig.title ?? ''} ${fig.why_we_look ?? ''} ${fig.what_numbers_mean ?? ''}`;
                const houseBadge = inferHouseBadge(contextText, signMeta.name);

                return (
                  <article
                    key={`fig-${figNum}-${idx}`}
                    className="rounded-2xl bg-slate-900/80 border border-white/[0.08] p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                          Figure {String(figNum).padStart(2, '0')}
                          {houseBadge ? ` · ${houseBadge}` : ''}
                        </span>
                        <h2 className="text-lg sm:text-xl font-serif text-champagne-50 mt-0.5">
                          {fig.title || `Sky Figure ${figNum}`}
                        </h2>
                      </div>

                      {figNum === 1 && illum !== null && (
                        <MoonDiscVisual pct={illum} />
                      )}
                    </div>

                    {Object.keys(nums).length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        {Object.entries(nums).map(([key, val]) => {
                          const deg = extractDegreeValue(val);
                          const showArc =
                            figNum === 1 &&
                            deg !== null &&
                            !/pct|illumination|phase|angle/i.test(key);
                          return (
                            <div
                              key={key}
                              className="rounded-xl bg-black/45 border border-white/[0.06] px-3.5 py-2.5"
                            >
                              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                                {key.replace(/_/g, ' ')}
                              </div>
                              <div className="text-sm font-mono text-champagne-100 mt-0.5">
                                {String(val)}
                              </div>
                              {showArc && <DegreeArcMarker deg={deg} />}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {fig.why_we_look && (
                      <p className="text-sm text-slate-300 leading-relaxed">
                        {fig.why_we_look}
                      </p>
                    )}

                    {fig.what_numbers_mean && (
                      <p className="text-xs sm:text-sm text-slate-400 leading-relaxed border-t border-white/[0.06] pt-3">
                        {fig.what_numbers_mean}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>

            {payload.takeaway && (
              <div className="rounded-2xl bg-champagne-400/[0.08] border border-champagne-400/25 p-5">
                <div className="text-[11px] font-mono uppercase tracking-widest text-champagne-300 mb-1">
                  {signMeta.name} Takeaway · {todayIso}
                </div>
                <p className="text-sm sm:text-base text-champagne-50 leading-relaxed">
                  {payload.takeaway}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      <PaywallModal
        isOpen={showPaywall}
        onClose={() => setShowPaywall(false)}
        selectedSign={signMeta.name}
      />
    </div>
  );
}
