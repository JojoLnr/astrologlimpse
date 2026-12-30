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

function ensureSentencePunctuation(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (/[.!?]["')\]]*$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

function getWholeSignHouse(userSign: string, transitSign: string): number | null {
  const uIdx = SIGN_ORDER.findIndex((s) => s.toLowerCase() === userSign.toLowerCase());
  const tIdx = SIGN_ORDER.findIndex((s) => s.toLowerCase() === transitSign.toLowerCase());
  if (uIdx < 0 || tIdx < 0) return null;
  return ((tIdx - uIdx + 12) % 12) + 1;
}

function inferHouseNumber(text: string, userSign: string): number | null {
  const houseMatch = text.match(/\b([1-9]|1[0-2])(?:st|nd|rd|th)\s+house\b/i);
  if (houseMatch) {
    return Number(houseMatch[1]);
  }
  for (const sign of SIGN_ORDER) {
    if (new RegExp(`\\b${sign}\\b`, 'i').test(text)) {
      return getWholeSignHouse(userSign, sign);
    }
  }
  return null;
}

function inferHouseBadge(text: string, userSign: string): string | null {
  const num = inferHouseNumber(text, userSign);
  if (!num) return null;
  return WHOLE_SIGN_HOUSE_FOCUS[num] ?? `${num}th House`;
}

function parseNumeric(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const match = val.match(/-?\d+(?:\.\d+)?/);
    if (match) {
      const n = Number(match[0]);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function extractDegreeValue(val: unknown): number | null {
  const n = parseNumeric(val);
  if (n === null) return null;
  return ((n % 30) + 30) % 30;
}

function extractAngle180(val: unknown): number | null {
  const n = parseNumeric(val);
  if (n === null) return null;
  const mod360 = ((n % 360) + 360) % 360;
  return mod360 > 180 ? 360 - mod360 : mod360;
}

function extractIlluminationPct(numbers: Record<string, unknown>): number | null {
  for (const [k, v] of Object.entries(numbers)) {
    if (/illum|phase/i.test(k)) {
      const n = parseNumeric(v);
      if (n !== null && n >= 0 && n <= 100) return n;
    }
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/*                         DIVERSE FIGURE VISUALIZERS                         */
/* -------------------------------------------------------------------------- */

function MoonDiscVisual({ pct }: { pct: number }) {
  const clamped = Math.min(100, Math.max(0, pct));
  const rx = Math.abs(Math.cos((clamped / 100) * Math.PI)) * 14;
  const waxing = clamped <= 50;
  const sweep = waxing ? (rx > 7 ? 1 : 0) : 1;
  const d =
    clamped >= 98
      ? 'M 16 2 A 14 14 0 1 0 15.99 2 Z'
      : `M 16 2 A 14 14 0 0 1 16 30 A ${Math.max(1.5, rx)} 14 0 0 ${sweep} 16 2 Z`;

  return (
    <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-black/45 border border-champagne-400/20 text-[11px] font-mono text-champagne-200">
      <svg viewBox="0 0 32 32" className="w-6 h-6 shrink-0" aria-hidden="true">
        <circle
          cx="16"
          cy="16"
          r="14"
          fill="#0f172a"
          stroke="rgba(226, 194, 134, 0.45)"
          strokeWidth="1.5"
        />
        <path d={d} fill="#e5be7b" />
      </svg>
      <span>{clamped.toFixed(1)}% Lit</span>
    </div>
  );
}

/** 1. Circular Dial Gauge for Zodiac Degree Positions (0°–30°) */
function DegreeDialGauge({ deg, label }: { deg: number; label: string }) {
  const r = 22;
  const circ = 2 * Math.PI * r;
  const ratio = Math.min(1, Math.max(0, deg / 30));
  const dashOffset = circ * (1 - ratio);
  const angleRad = (-90 + ratio * 360) * (Math.PI / 180);
  const dotX = 28 + r * Math.cos(angleRad);
  const dotY = 28 + r * Math.sin(angleRad);

  return (
    <div className="mt-2.5 flex items-center gap-3">
      <svg viewBox="0 0 56 56" className="w-12 h-12 shrink-0" aria-hidden="true">
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="4"
        />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          stroke="#e5be7b"
          strokeWidth="4"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform="rotate(-90 28 28)"
        />
        <circle cx={dotX} cy={dotY} r="3.5" fill="#fef3c7" stroke="#090d16" strokeWidth="1.2" />
        <text
          x="28"
          y="31"
          textAnchor="middle"
          fill="#fef3c7"
          fontSize="10"
          fontFamily="monospace"
          fontWeight="600"
        >
          {deg.toFixed(0)}°
        </text>
      </svg>
      <div className="text-[10px] font-mono text-slate-400 leading-snug">
        <div className="text-champagne-300 font-medium">{deg.toFixed(2)}° of 30°</div>
        <div>{label}</div>
      </div>
    </div>
  );
}

/** 2. Semicircular Protractor for Aspect / Phase / Elongation Angles (0°–180°) */
function AspectProtractor({ angleDeg }: { angleDeg: number }) {
  const clamped = Math.min(180, Math.max(0, angleDeg));
  const rad = ((180 - clamped) * Math.PI) / 180;
  const r = 34;
  const cx = 44;
  const cy = 42;
  const nx = cx + r * Math.cos(rad);
  const ny = cy - r * Math.sin(rad);

  const aspectTag =
    clamped <= 12
      ? 'Conjunction'
      : Math.abs(clamped - 60) <= 10
        ? 'Sextile'
        : Math.abs(clamped - 90) <= 10
          ? 'Square'
          : Math.abs(clamped - 120) <= 10
            ? 'Trine'
            : Math.abs(clamped - 180) <= 12
              ? 'Opposition'
              : 'Transit Arc';

  return (
    <div className="mt-2.5 flex items-center gap-3">
      <svg viewBox="0 0 88 50" className="w-20 h-11 shrink-0" aria-hidden="true">
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <line
          x1={cx}
          y1={cy}
          x2={nx}
          y2={ny}
          stroke="#fbbf24"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx={cx} cy={cy} r="3" fill="#e5be7b" />
        <circle cx={nx} cy={ny} r="3.5" fill="#fef3c7" stroke="#090d16" strokeWidth="1" />
        <text x="6" y="49" fill="#64748b" fontSize="7" fontFamily="monospace">
          0°
        </text>
        <text x="39" y="6" fill="#64748b" fontSize="7" fontFamily="monospace">
          90°
        </text>
        <text x="71" y="49" fill="#64748b" fontSize="7" fontFamily="monospace">
          180°
        </text>
      </svg>
      <div className="text-[10px] font-mono text-slate-400 leading-snug">
        <div className="text-amber-300 font-medium">{aspectTag}</div>
        <div>{clamped.toFixed(1)}° separation</div>
      </div>
    </div>
  );
}

/** 3. Bidirectional Motion Bar for Speed / Rate / Daily Shift */
function SpeedGaugeBar({ speed }: { speed: number }) {
  const isRetro = speed < 0;
  const maxRef = 2.0;
  const magPct = Math.min(50, (Math.abs(speed) / maxRef) * 50);

  return (
    <div className="mt-3 space-y-1.5">
      <div className="flex justify-between text-[10px] font-mono">
        <span className={isRetro ? 'text-rose-300' : 'text-slate-500'}>Rx Retro</span>
        <span className={isRetro ? 'text-rose-300' : 'text-champagne-300'}>
          {speed >= 0 ? `+${speed.toFixed(2)}` : speed.toFixed(2)}°/d
        </span>
        <span className={!isRetro ? 'text-champagne-300' : 'text-slate-500'}>Direct</span>
      </div>
      <div className="relative h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/30 z-10" />
        <div
          className={`absolute top-0 bottom-0 rounded-full ${
            isRetro ? 'bg-rose-400/80' : 'bg-gradient-to-r from-champagne-400/70 to-amber-200'
          }`}
          style={{
            left: isRetro ? `${50 - magPct}%` : '50%',
            width: `${Math.max(3, magPct)}%`,
          }}
        />
      </div>
    </div>
  );
}

/** 4. Vertical Illumination Meter for Moon Light / Percentage Metrics */
function IlluminationBarIndicator({ pct }: { pct: number }) {
  const clamped = Math.min(100, Math.max(0, pct));
  return (
    <div className="mt-3 space-y-1.5">
      <div className="flex justify-between text-[10px] font-mono text-slate-400">
        <span>0% New</span>
        <span className="text-champagne-200 font-medium">{clamped.toFixed(1)}% Lit</span>
        <span>100% Full</span>
      </div>
      <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-sky-400/60 via-champagne-300 to-amber-100"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

function renderMetricVisual(key: string, val: unknown) {
  const lowerKey = key.toLowerCase();
  const numVal = parseNumeric(val);
  const strVal = String(val);

  if (numVal === null) {
    return (
      <div className="mt-2 inline-flex items-center px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.08] text-[10px] font-mono text-slate-300">
        State readout
      </div>
    );
  }

  if (/illum|phase_pct|lit/.test(lowerKey) || (strVal.includes('%') && numVal >= 0 && numVal <= 100)) {
    return <IlluminationBarIndicator pct={numVal} />;
  }

  if (/speed|motion|rate|shift|velocity/.test(lowerKey) || /\/d|per day/i.test(strVal)) {
    return <SpeedGaugeBar speed={numVal} />;
  }

  if (/angle|elongation|aspect|orb|opposition|separation|arc|delta/.test(lowerKey)) {
    const angle = extractAngle180(val);
    if (angle !== null) {
      return <AspectProtractor angleDeg={angle} />;
    }
  }

  const degInSign = extractDegreeValue(val);
  if (degInSign !== null) {
    const zone = degInSign < 10 ? 'Early decan' : degInSign < 20 ? 'Mid decan' : 'Late decan';
    return <DegreeDialGauge deg={degInSign} label={zone} />;
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/*                                MAIN PAGE                                   */
/* -------------------------------------------------------------------------- */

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
  const signMeta =
    zodiacSigns.find((z) => z.name.toLowerCase() === userSign.toLowerCase()) ??
    zodiacSigns[0];

  const figures = useMemo(() => {
    const raw = Array.isArray(payload.figures) ? payload.figures : [];
    return [...raw].sort(
      (a, b) => (a.figure_number ?? 999) - (b.figure_number ?? 999),
    );
  }, [payload.figures]);

  const alignedHighlights = useMemo(() => {
    const raw = Array.isArray(skyStrip.highlights) ? skyStrip.highlights : [];
    const figureHouseOrder: number[] = [];
    for (const fig of figures) {
      const h = inferHouseNumber(
        `${fig.title ?? ''} ${fig.why_we_look ?? ''} ${fig.what_numbers_mean ?? ''}`,
        signMeta.name,
      );
      if (h !== null && !figureHouseOrder.includes(h)) {
        figureHouseOrder.push(h);
      }
    }

    const mapped = raw.map((text, idx) => {
      const houseNum = inferHouseNumber(text, signMeta.name);
      const badge = houseNum ? WHOLE_SIGN_HOUSE_FOCUS[houseNum] ?? `${houseNum}th House` : null;
      return {
        text: ensureSentencePunctuation(text),
        houseNum,
        badge,
        idx,
      };
    });

    const deduplicated = mapped.filter(
      (item) => item.houseNum === null || !figureHouseOrder.includes(item.houseNum),
    );

    const sourceList = deduplicated.length > 0 ? deduplicated : mapped;

    return [...sourceList].sort((a, b) => {
      const aRank =
        a.houseNum !== null && figureHouseOrder.includes(a.houseNum)
          ? figureHouseOrder.indexOf(a.houseNum)
          : a.houseNum ?? 99;
      const bRank =
        b.houseNum !== null && figureHouseOrder.includes(b.houseNum)
          ? figureHouseOrder.indexOf(b.houseNum)
          : b.houseNum ?? 99;
      if (aRank !== bRank) return aRank - bRank;
      return a.idx - b.idx;
    });
  }, [skyStrip.highlights, figures, signMeta.name]);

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
                {currentTemplate?.title || `Today's Sky for ${signMeta.name}`}
              </h1>
              <p className="text-xs font-mono text-slate-400 mt-0.5">
                {signMeta.name} ({signMeta.element} · Ruled by {signMeta.planet}) · Locked to {todayIso}.
              </p>
            </div>
          </div>

          {skyStrip.hook && (
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              {ensureSentencePunctuation(skyStrip.hook)}
            </p>
          )}
        </header>

        {!user ? (
          <div className="rounded-2xl bg-slate-900/75 border border-white/[0.08] p-8 text-center space-y-4">
            <Compass className="w-8 h-8 text-champagne-400 mx-auto" />
            <h2 className="text-xl font-serif text-champagne-100">
              Sign in to view today&apos;s reading for {signMeta.name}.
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
              Unlock today&apos;s {signMeta.name} horoscope.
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
            {ensureSentencePunctuation(fetchError)}
          </div>
        ) : !currentTemplate ? (
          <div className="rounded-2xl bg-slate-900/75 border border-white/[0.08] p-8 text-center text-sm text-slate-400">
            No daily reading is published for {signMeta.name} today ({todayIso}) yet.
          </div>
        ) : (
          <div className="space-y-6">
            {alignedHighlights.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {alignedHighlights.map((item, idx) => (
                  <div
                    key={`${item.idx}-${idx}`}
                    className="rounded-2xl bg-slate-900/75 border border-champagne-400/20 p-4 space-y-1.5"
                  >
                    {item.badge && (
                      <span className="inline-block text-[10px] font-mono uppercase tracking-wider text-champagne-300">
                        {item.badge}
                      </span>
                    )}
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                      {item.text}
                    </p>
                  </div>
                ))}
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

                      {illum !== null && <MoonDiscVisual pct={illum} />}
                    </div>

                    {Object.keys(nums).length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        {Object.entries(nums).map(([key, val]) => (
                          <div
                            key={key}
                            className="rounded-xl bg-black/45 border border-white/[0.06] px-3.5 py-3 flex flex-col justify-between"
                          >
                            <div>
                              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                                {key.replace(/_/g, ' ')}
                              </div>
                              <div className="text-sm font-mono text-champagne-100 mt-0.5">
                                {String(val)}
                              </div>
                            </div>

                            {renderMetricVisual(key, val)}
                          </div>
                        ))}
                      </div>
                    )}

                    {fig.why_we_look && (
                      <p className="text-sm text-slate-300 leading-relaxed">
                        {ensureSentencePunctuation(fig.why_we_look)}
                      </p>
                    )}

                    {fig.what_numbers_mean && (
                      <p className="text-xs sm:text-sm text-slate-400 leading-relaxed border-t border-white/[0.06] pt-3">
                        {ensureSentencePunctuation(fig.what_numbers_mean)}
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
                  {ensureSentencePunctuation(payload.takeaway)}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      <PaywallModal open={showPaywall} onClose={() => setShowPaywall(false)} />
    </div>
  );
}
