import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  Compass,
  Orbit,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { StarryBackground } from '@/components/StarryBackground';
import { PaywallModal } from '@/components/PaywallModal';
import { useAuth } from '@/context/AuthContext';

type ZodiacSign =
  | 'Aries'
  | 'Taurus'
  | 'Gemini'
  | 'Cancer'
  | 'Leo'
  | 'Virgo'
  | 'Libra'
  | 'Scorpio'
  | 'Sagittarius'
  | 'Capricorn'
  | 'Aquarius'
  | 'Pisces';

type ExplorerMode = 'pair' | 'best_match';
type FocusArea = 'Chemistry' | 'Communication' | 'Long-Term';

interface CompatibilityExplorerPageProps {
  onNavigateHome: () => void;
  onNavigateDashboard: () => void;
}

const FOCUS_OPTIONS: { key: FocusArea; label: string }[] = [
  { key: 'Chemistry', label: 'Chemistry' },
  { key: 'Communication', label: 'Connection' },
  { key: 'Long-Term', label: 'Long-Term' },
];

const SIGNS: ZodiacSign[] = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
];

const SIGN_META: Record<
  ZodiacSign,
  {
    index: number;
    element: 'Fire' | 'Earth' | 'Air' | 'Water';
    modality: 'Cardinal' | 'Fixed' | 'Mutable';
    ruler: string;
    glyph: string;
    dateRange: string;
    sampleDob: string;
  }
> = {
  Aries: { index: 0, element: 'Fire', modality: 'Cardinal', ruler: 'Mars', glyph: 'Ar', dateRange: 'Mar 21 - Apr 19', sampleDob: '1995-04-05' },
  Taurus: { index: 1, element: 'Earth', modality: 'Fixed', ruler: 'Venus', glyph: 'Ta', dateRange: 'Apr 20 - May 20', sampleDob: '1995-05-05' },
  Gemini: { index: 2, element: 'Air', modality: 'Mutable', ruler: 'Mercury', glyph: 'Ge', dateRange: 'May 21 - Jun 20', sampleDob: '1995-06-05' },
  Cancer: { index: 3, element: 'Water', modality: 'Cardinal', ruler: 'Moon', glyph: 'Ca', dateRange: 'Jun 21 - Jul 22', sampleDob: '1995-07-05' },
  Leo: { index: 4, element: 'Fire', modality: 'Fixed', ruler: 'Sun', glyph: 'Le', dateRange: 'Jul 23 - Aug 22', sampleDob: '1995-08-05' },
  Virgo: { index: 5, element: 'Earth', modality: 'Mutable', ruler: 'Mercury', glyph: 'Vi', dateRange: 'Aug 23 - Sep 22', sampleDob: '1995-09-05' },
  Libra: { index: 6, element: 'Air', modality: 'Cardinal', ruler: 'Venus', glyph: 'Li', dateRange: 'Sep 23 - Oct 22', sampleDob: '1995-10-05' },
  Scorpio: { index: 7, element: 'Water', modality: 'Fixed', ruler: 'Pluto', glyph: 'Sc', dateRange: 'Oct 23 - Nov 21', sampleDob: '1995-11-05' },
  Sagittarius: { index: 8, element: 'Fire', modality: 'Mutable', ruler: 'Jupiter', glyph: 'Sa', dateRange: 'Nov 22 - Dec 21', sampleDob: '1995-12-05' },
  Capricorn: { index: 9, element: 'Earth', modality: 'Cardinal', ruler: 'Saturn', glyph: 'Cp', dateRange: 'Dec 22 - Jan 19', sampleDob: '1995-12-28' },
  Aquarius: { index: 10, element: 'Air', modality: 'Fixed', ruler: 'Uranus', glyph: 'Aq', dateRange: 'Jan 20 - Feb 18', sampleDob: '1995-02-04' },
  Pisces: { index: 11, element: 'Water', modality: 'Mutable', ruler: 'Neptune', glyph: 'Pi', dateRange: 'Feb 19 - Mar 20', sampleDob: '1995-03-06' },
};

const DIAGRAM_STARS = [
  { cx: 24, cy: 16, r: 1.6, opacity: 0.9 },
  { cx: 88, cy: 12, r: 1.2, opacity: 0.75 },
  { cx: 166, cy: 18, r: 1.8, opacity: 0.95 },
  { cx: 246, cy: 14, r: 1.3, opacity: 0.8 },
  { cx: 316, cy: 22, r: 1.7, opacity: 0.9 },
  { cx: 42, cy: 144, r: 1.4, opacity: 0.85 },
  { cx: 144, cy: 148, r: 1.2, opacity: 0.75 },
  { cx: 238, cy: 144, r: 1.6, opacity: 0.9 },
  { cx: 304, cy: 138, r: 1.3, opacity: 0.8 },
];

const BODY_COLORS: Record<string, string> = {
  Sun: '#f5d08a',
  Moon: '#38bdf8',
  Mercury: '#a78bfa',
  Venus: '#f472b6',
  Mars: '#fb7185',
};

function zodiacFromDate(dateStr: string): ZodiacSign | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-');
  if (parts.length !== 3) return null;
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!month || !day) return null;

  if ((month === 3 && day >= 21) || (month === 4 && day <= 19)) return 'Aries';
  if ((month === 4 && day >= 20) || (month === 5 && day <= 20)) return 'Taurus';
  if ((month === 5 && day >= 21) || (month === 6 && day <= 20)) return 'Gemini';
  if ((month === 6 && day >= 21) || (month === 7 && day <= 22)) return 'Cancer';
  if ((month === 7 && day >= 23) || (month === 8 && day <= 22)) return 'Leo';
  if ((month === 8 && day >= 23) || (month === 9 && day <= 22)) return 'Virgo';
  if ((month === 9 && day >= 23) || (month === 10 && day <= 22)) return 'Libra';
  if ((month === 10 && day >= 23) || (month === 11 && day <= 21)) return 'Scorpio';
  if ((month === 11 && day >= 22) || (month === 12 && day <= 21)) return 'Sagittarius';
  if ((month === 12 && day >= 22) || (month === 1 && day <= 19)) return 'Capricorn';
  if ((month === 1 && day >= 20) || (month === 2 && day <= 18)) return 'Aquarius';
  return 'Pisces';
}

function parseDateSeed(dateStr: string): number {
  if (!dateStr) return 0;
  let sum = 0;
  for (let i = 0; i < dateStr.length; i += 1) {
    sum += dateStr.charCodeAt(i) * (i + 1);
  }
  return sum % 31;
}

function getAspectBetween(a: ZodiacSign, b: ZodiacSign): {
  name: string;
  angleDelta: number;
  tension: 'Spark' | 'Friction' | 'Flow';
  isHardAspect: boolean;
} {
  const idxA = SIGN_META[a].index;
  const idxB = SIGN_META[b].index;
  const rawSteps = Math.abs(idxA - idxB);
  const steps = Math.min(rawSteps, 12 - rawSteps);
  const angleDelta = steps * 30;

  if (steps === 0) return { name: 'Conjunction (0 deg)', angleDelta, tension: 'Spark', isHardAspect: false };
  if (steps === 4) return { name: 'Trine (120 deg)', angleDelta, tension: 'Flow', isHardAspect: false };
  if (steps === 2) return { name: 'Sextile (60 deg)', angleDelta, tension: 'Spark', isHardAspect: false };
  if (steps === 6) return { name: 'Opposition (180 deg)', angleDelta, tension: 'Friction', isHardAspect: true };
  if (steps === 3) return { name: 'Square (90 deg)', angleDelta, tension: 'Friction', isHardAspect: true };
  return { name: 'Quincunx (150 deg)', angleDelta, tension: 'Spark', isHardAspect: true };
}

function scoreMatch(
  primary: ZodiacSign,
  candidate: ZodiacSign,
  focus: FocusArea,
  birthShift: number,
): number {
  const m1 = SIGN_META[primary];
  const m2 = SIGN_META[candidate];
  const aspect = getAspectBetween(primary, candidate);

  let score = 62;
  if (m1.element === m2.element) score += 16;
  else if (
    (m1.element === 'Fire' && m2.element === 'Air') ||
    (m1.element === 'Air' && m2.element === 'Fire') ||
    (m1.element === 'Earth' && m2.element === 'Water') ||
    (m1.element === 'Water' && m2.element === 'Earth')
  ) {
    score += 12;
  } else {
    score -= 4;
  }

  if (focus === 'Chemistry') {
    if (aspect.tension === 'Spark') score += 11;
    if (
      m1.element === 'Fire' ||
      m2.element === 'Fire' ||
      m1.element === 'Water' ||
      m2.element === 'Water'
    ) {
      score += 4;
    }
  } else if (focus === 'Communication') {
    if (m1.element === 'Air' || m2.element === 'Air' || aspect.name.includes('Sextile')) score += 10;
  } else if (focus === 'Long-Term') {
    if (m1.modality === 'Fixed' || m2.modality === 'Fixed' || aspect.name.includes('Trine')) score += 11;
  }

  if (aspect.tension === 'Friction') score -= 6;
  if (birthShift > 0) {
    score += ((birthShift % 7) - 3) * 2;
  }

  return Math.max(45, Math.min(97, score));
}

function computeBestMatch(
  primary: ZodiacSign,
  focus: FocusArea,
  birthShift: number,
): ZodiacSign {
  let bestSign: ZodiacSign = primary;
  let bestScore = -1;

  for (const sign of SIGNS) {
    if (sign === primary) continue;
    const s = scoreMatch(primary, sign, focus, birthShift);
    if (s > bestScore) {
      bestScore = s;
      bestSign = sign;
    }
  }
  return bestSign;
}

function formatDegInSign(lon: number): string {
  const normalized = ((lon % 360) + 360) % 360;
  const deg = (normalized % 30).toFixed(1);
  const signIdx = Math.floor(normalized / 30);
  return `${deg} deg ${SIGNS[signIdx]}`;
}

function buildNarrative(
  primary: ZodiacSign,
  target: ZodiacSign,
  focus: FocusArea,
  aspect: ReturnType<typeof getAspectBetween>,
  targetDateLabel: string,
  dayOffset: number,
  birthNote: string,
) {
  const m1 = SIGN_META[primary];
  const m2 = SIGN_META[target];
  const focusLabel = focus === 'Communication' ? 'connection' : focus.toLowerCase();

  let strengths = '';
  let blindSpots = '';
  let timing = '';

  if (aspect.name.includes('Trine')) {
    strengths = `Because a Trine links compatible ${m1.element} and ${m2.element} energies, ${primary} and ${target} fall into a comfortable rhythm quickly${birthNote}.`;
    blindSpots = `The catch with a Trine (120 deg) is coasting: both sides can avoid tough ${focusLabel} check-ins.`;
  } else if (aspect.name.includes('Sextile')) {
    strengths = `A Sextile rewards active engagement: ${m1.ruler} and ${m2.ruler} keep ${focusLabel} responsive and adaptable${birthNote}.`;
    blindSpots = `Passive drift: if neither ${primary} nor ${target} initiates around ${targetDateLabel}, momentum fades.`;
  } else if (aspect.name.includes('Conjunction')) {
    strengths = `Shared instincts and immediate recognition across ${m1.element} energy${birthNote}.`;
    blindSpots = `Echo-chamber blind spots or mirrored stress when pacing gets tight.`;
  } else if (aspect.name.includes('Opposition')) {
    strengths = `Complementary balance: what ${primary} overlooks, ${target} naturally sees${birthNote}.`;
    blindSpots = `Active push-pull friction: set clear boundaries early.`;
  } else if (aspect.name.includes('Square')) {
    strengths = `Strong catalyst energy that sharpens clarity on ${focusLabel}${birthNote}.`;
    blindSpots = `High-friction escalation: pause before reacting.`;
  } else {
    strengths = `Off-axis curiosity keeps ${focusLabel} fresh${birthNote}.`;
    blindSpots = `Subtle misalignment: quick check-ins prevent small misses.`;
  }

  const windowPhrase = dayOffset === 0 ? 'today' : `on day +${dayOffset} (${targetDateLabel})`;
  timing = `Key window ${windowPhrase} for ${focusLabel}.`;

  return { strengths, blindSpots, timing };
}

export function CompatibilityExplorerPage({
  onNavigateHome,
  onNavigateDashboard,
}: CompatibilityExplorerPageProps) {
  const { user, profile } = useAuth();

  const [mode, setMode] = useState<ExplorerMode>('pair');
  const [primarySign, setPrimarySign] = useState<ZodiacSign>('Gemini');
  const [partnerSign, setPartnerSign] = useState<ZodiacSign>('Aquarius');
  const [primaryBirthDate, setPrimaryBirthDate] = useState<string>('');
  const [partnerBirthDate, setPartnerBirthDate] = useState<string>('');
  const [focus, setFocus] = useState<FocusArea>('Chemistry');
  const [dayOffset, setDayOffset] = useState<number>(0);
  const [selectedBody, setSelectedBody] = useState<string>('Sun');
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [revealedCount, setRevealedCount] = useState<number>(1);

  const isUnlocked =
    profile?.subscription_status === 'monthly' ||
    Boolean(profile?.weekly_unlocked_until && new Date(profile.weekly_unlocked_until) > new Date());

  const handlePrimarySignSelect = (nextSign: ZodiacSign) => {
    setPrimarySign(nextSign);
    if (primaryBirthDate) {
      setPrimaryBirthDate(SIGN_META[nextSign].sampleDob);
    }
  };

  const handlePrimaryDobChange = (val: string) => {
    setPrimaryBirthDate(val);
    const derived = zodiacFromDate(val);
    if (derived) setPrimarySign(derived);
  };

  const handlePartnerSignSelect = (nextSign: ZodiacSign) => {
    setPartnerSign(nextSign);
    if (partnerBirthDate) {
      setPartnerBirthDate(SIGN_META[nextSign].sampleDob);
    }
  };

  const handlePartnerDobChange = (val: string) => {
    setPartnerBirthDate(val);
    const derived = zodiacFromDate(val);
    if (derived) setPartnerSign(derived);
  };

  const birthShift = useMemo(
    () => (parseDateSeed(primaryBirthDate) + parseDateSeed(partnerBirthDate)) % 24,
    [primaryBirthDate, partnerBirthDate],
  );

  const birthNote = useMemo(() => {
    if (primaryBirthDate && partnerBirthDate) {
      return ` (tuned with birth dates ${primaryBirthDate} and ${partnerBirthDate})`;
    }
    if (primaryBirthDate) {
      return ` (tuned with birth date ${primaryBirthDate})`;
    }
    if (partnerBirthDate) {
      return ` (tuned with second birth date ${partnerBirthDate})`;
    }
    return '';
  }, [primaryBirthDate, partnerBirthDate]);

  const targetSign = useMemo(
    () => (mode === 'pair' ? partnerSign : computeBestMatch(primarySign, focus, birthShift)),
    [mode, primarySign, partnerSign, focus, birthShift],
  );

  const compatibilityScore = useMemo(
    () => scoreMatch(primarySign, targetSign, focus, birthShift),
    [primarySign, targetSign, focus, birthShift],
  );

  const aspectInfo = useMemo(
    () => getAspectBetween(primarySign, targetSign),
    [primarySign, targetSign],
  );

  const calendarDays = useMemo(() => {
    const now = Date.now();
    return Array.from({ length: 7 }, (_, idx) => {
      const dateObj = new Date(now + idx * 24 * 60 * 60 * 1000);
      const iso = dateObj.toISOString().slice(0, 10);
      const dayNum = dateObj.getUTCDate();
      const shortWeekday = dateObj.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
      const rawPulse =
        compatibilityScore +
        Math.sin((idx + SIGN_META[primarySign].index + birthShift * 0.2) * 0.85) * 18 +
        Math.cos((idx - SIGN_META[targetSign].index) * 0.55) * 11;
      const intensity = Math.max(30, Math.min(99, Math.round(rawPulse)));
      return { offset: idx, iso, dayNum, shortWeekday, intensity };
    });
  }, [compatibilityScore, primarySign, targetSign, birthShift]);

  const safeOffset = Math.max(0, Math.min(dayOffset, calendarDays.length - 1));
  const activeDay = calendarDays[safeOffset];
  const targetDateLabel = activeDay.iso;

  const narrative = useMemo(
    () =>
      buildNarrative(
        primarySign,
        targetSign,
        focus,
        aspectInfo,
        targetDateLabel,
        safeOffset,
        birthNote,
      ),
    [primarySign, targetSign, focus, aspectInfo, targetDateLabel, safeOffset, birthNote],
  );

  // Per-body resonance, orb accuracy, and daily alignment vectors
  const bodyTelemetry = useMemo(() => {
    const pairSeed =
      (SIGN_META[primarySign].index * 7 + SIGN_META[targetSign].index * 11 + birthShift * 3) % 360;

    const specs = [
      { name: 'Sun', startLon: 267.4 + pairSeed * 0.08, rate: 1.01, baseRes: 74, phase: 0.4, retro: false },
      { name: 'Moon', startLon: 38.2 + pairSeed * 0.3, rate: 13.18, baseRes: 81, phase: 1.7, retro: false },
      { name: 'Mercury', startLon: 259.1 + pairSeed * 0.12, rate: 1.25, baseRes: 68, phase: 2.6, retro: false },
      { name: 'Venus', startLon: 224.6 + pairSeed * 0.1, rate: 1.12, baseRes: 79, phase: 3.5, retro: false },
      { name: 'Mars', startLon: 158.3 + pairSeed * 0.06, rate: -0.42, baseRes: 62, phase: 4.4, retro: true },
    ];

    return specs.map((b, bIdx) => {
      const wave = Math.sin((safeOffset + 1) * 1.25 + b.phase + (pairSeed % 13) * 0.15) * 17;
      const orbNum = Number(
        Math.abs(Math.cos((safeOffset + 1) * 0.95 + bIdx * 0.75 + birthShift * 0.1) * 3.8).toFixed(1),
      );
      const lockRatio = Math.max(0.18, Math.min(1, 1 - orbNum / 4.5));
      const orbBonus = Math.round(lockRatio * 14);
      const resScore = Math.max(30, Math.min(99, Math.round(b.baseRes + wave + orbBonus)));
      const shiftedLon = b.startLon + safeOffset * b.rate;
      const moveDeg = ((safeOffset + 1) * b.rate).toFixed(1);
      const signedMove = b.rate >= 0 ? `+${moveDeg} deg` : `${moveDeg} deg`;

      return {
        body: b.name,
        color: BODY_COLORS[b.name] || '#e6c88a',
        lon: formatDegInSign(shiftedLon),
        motion: b.retro ? `${signedMove} (Rx)` : signedMove,
        orbDeg: orbNum.toFixed(1),
        lockRatio,
        resonance: resScore,
      };
    });
  }, [safeOffset, primarySign, targetSign, birthShift]);

  const activeBody =
    bodyTelemetry.find((item) => item.body === selectedBody) || bodyTelemetry[0];

  useEffect(() => {
    if (revealedCount <= 1 || revealedCount >= bodyTelemetry.length) return;
    const timer = window.setTimeout(() => {
      setRevealedCount((prev) => Math.min(bodyTelemetry.length, prev + 1));
    }, 140);
    return () => window.clearTimeout(timer);
  }, [revealedCount, bodyTelemetry.length]);

  const handleExpandNext = () => {
    if (revealedCount < bodyTelemetry.length) {
      setRevealedCount((prev) => Math.min(bodyTelemetry.length, prev + 1));
    } else {
      setRevealedCount(1);
    }
  };

  // Orb-accuracy & resonance diagram geometry (changes smoothly per day & body)
  const diagW = 340;
  const diagH = 156;
  const axisX = 152;
  const topY = 24;
  const botY = 132;
  const midY = (topY + botY) / 2;

  const spreadPx = 12 + (1 - activeBody.lockRatio) * 36;
  const lockY = botY - activeBody.lockRatio * (botY - topY);

  // Outer resonance cone (0% to 100% orb tolerance band)
  const outerCone = `${axisX - spreadPx},${topY} ${axisX + spreadPx},${topY} ${axisX},${botY}`;
  // Inner high-lock zone (proportional to active body resonance)
  const innerSpread = spreadPx * (activeBody.resonance / 100);
  const innerCone = `${axisX - innerSpread},${lockY} ${axisX + innerSpread},${lockY} ${axisX},${botY}`;

  return (
    <div className="relative min-h-screen text-slate-100 bg-midnight-950 overflow-x-hidden pb-14">
      <StarryBackground />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[360px] bg-champagne-400/[0.04] rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        <header className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-slate-300 hover:text-champagne-200 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-champagne-300" />
            Home
          </button>

          <div className="flex items-center gap-3">
            {!user && (
              <span className="text-xs text-slate-400 hidden sm:inline">Guest preview</span>
            )}
            <button
              type="button"
              onClick={onNavigateDashboard}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-champagne-200 hover:border-champagne-400/35 transition-all"
            >
              <Compass className="w-3.5 h-3.5 text-champagne-300" />
              Dashboard
            </button>
          </div>
        </header>

        <section className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-champagne-400/[0.08] border border-champagne-400/20">
            <Orbit className="w-3.5 h-3.5 text-champagne-300" />
            <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-champagne-200">
              Compatibility and Sky Explorer
            </span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-serif font-light text-champagne-50 tracking-tight">
            Synastry and Transit Telemetry
          </h1>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-2xl border border-white/[0.09] bg-gradient-to-br from-midnight-800/80 to-midnight-900/80 backdrop-blur-xl p-4 sm:p-6 space-y-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/[0.03] border border-white/[0.08] p-1">
              <button
                type="button"
                onClick={() => setMode('pair')}
                className={`py-2 px-2.5 rounded-lg text-xs font-medium leading-snug transition-all ${
                  mode === 'pair'
                    ? 'bg-champagne-300 text-midnight-950 font-semibold'
                    : 'text-slate-300 hover:text-champagne-100'
                }`}
              >
                Two Signs / Birth Details
              </button>
              <button
                type="button"
                onClick={() => setMode('best_match')}
                className={`py-2 px-2.5 rounded-lg text-xs font-medium leading-snug transition-all ${
                  mode === 'best_match'
                    ? 'bg-champagne-300 text-midnight-950 font-semibold'
                    : 'text-slate-300 hover:text-champagne-100'
                }`}
              >
                Best-Match Sign
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-xl bg-white/[0.02] border border-white/[0.07] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                    Your Sign
                  </label>
                  <span className="text-[10px] font-mono text-champagne-300">
                    {SIGN_META[primarySign].dateRange}
                  </span>
                </div>
                <select
                  value={primarySign}
                  onChange={(e) => handlePrimarySignSelect(e.target.value as ZodiacSign)}
                  className="w-full rounded-lg bg-midnight-950/90 border border-white/[0.12] px-3 py-2 text-sm text-champagne-50 focus:outline-none focus:border-champagne-400/50"
                >
                  {SIGNS.map((s) => (
                    <option key={s} value={s}>
                      {s} ({SIGN_META[s].element})
                    </option>
                  ))}
                </select>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[10px] font-mono text-slate-400">Or birth date:</span>
                  <input
                    type="date"
                    value={primaryBirthDate}
                    onChange={(e) => handlePrimaryDobChange(e.target.value)}
                    className="rounded-lg bg-midnight-950/90 border border-white/[0.1] px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-champagne-400/50"
                  />
                </div>
              </div>

              {mode === 'pair' ? (
                <div className="rounded-xl bg-white/[0.02] border border-white/[0.07] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                      Partner Sign
                    </label>
                    <span className="text-[10px] font-mono text-champagne-300">
                      {SIGN_META[partnerSign].dateRange}
                    </span>
                  </div>
                  <select
                    value={partnerSign}
                    onChange={(e) => handlePartnerSignSelect(e.target.value as ZodiacSign)}
                    className="w-full rounded-lg bg-midnight-950/90 border border-white/[0.12] px-3 py-2 text-sm text-champagne-50 focus:outline-none focus:border-champagne-400/50"
                  >
                    {SIGNS.map((s) => (
                      <option key={s} value={s}>
                        {s} ({SIGN_META[s].element})
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[10px] font-mono text-slate-400">Or birth date:</span>
                    <input
                      type="date"
                      value={partnerBirthDate}
                      onChange={(e) => handlePartnerDobChange(e.target.value)}
                      className="rounded-lg bg-midnight-950/90 border border-white/[0.1] px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-champagne-400/50"
                    />
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-champagne-400/[0.08] border border-champagne-400/25 p-3 flex flex-col justify-between space-y-1.5">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                    Calculated Best Match
                  </span>
                  <div className="text-base font-medium text-champagne-100">
                    {targetSign} ({SIGN_META[targetSign].element})
                  </div>
                  <span className="text-[11px] font-mono text-champagne-300">
                    {SIGN_META[targetSign].dateRange}
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                Focus Area
              </label>
              <div className="grid grid-cols-3 gap-2">
                {FOCUS_OPTIONS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFocus(item.key)}
                    className={`min-w-0 py-2 px-2.5 rounded-xl text-xs font-medium border transition-all ${
                      focus === item.key
                        ? 'bg-champagne-400/15 border-champagne-400/40 text-champagne-100'
                        : 'bg-white/[0.02] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-white/[0.07] space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 text-slate-400 uppercase tracking-wider">
                  <Calendar className="w-3.5 h-3.5 text-champagne-300" />
                  7-Day Calendar
                </span>
                <span className="text-champagne-300">
                  {targetDateLabel} (Day {safeOffset + 1}/7)
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarDays.map((d) => {
                  const isSelected = d.offset === safeOffset;
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => setDayOffset(d.offset)}
                      className={`py-2 px-1 rounded-lg border text-center transition-all ${
                        isSelected
                          ? 'bg-champagne-300 text-midnight-950 border-champagne-200 font-semibold'
                          : 'bg-midnight-950/70 border-white/[0.08] text-slate-300 hover:border-champagne-400/35'
                      }`}
                    >
                      <span className="block text-[10px] font-mono opacity-75 leading-none">
                        {d.shortWeekday}
                      </span>
                      <span className="block text-xs font-mono leading-tight mt-1">
                        {d.dayNum}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Resonance & Orb Diagram + Telemetry */}
          <div className="lg:col-span-6 rounded-2xl border border-white/[0.09] bg-gradient-to-br from-midnight-800/80 to-midnight-900/80 backdrop-blur-xl p-4 sm:p-6 flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-champagne-300">
                  Live Telemetry: {targetDateLabel}
                </p>
                <h2 className="text-lg sm:text-xl font-serif text-champagne-50 mt-0.5">
                  {primarySign} vs. {targetSign}
                </h2>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-mono bg-champagne-400/10 border border-champagne-400/25 text-champagne-200 whitespace-nowrap">
                {aspectInfo.name}
              </span>
            </div>

            <div className="rounded-xl bg-midnight-950/85 border border-white/[0.09] p-3.5 space-y-3">
              {/* Body selector pills */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {bodyTelemetry.map((b) => {
                    const active = b.body === selectedBody;
                    return (
                      <button
                        key={b.body}
                        type="button"
                        onClick={() => setSelectedBody(b.body)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-all ${
                          active
                            ? 'bg-white/[0.09] border-champagne-300/60 text-champagne-50'
                            : 'bg-white/[0.02] border-white/[0.07] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: b.color }}
                        />
                        {b.body}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] font-mono text-champagne-300">
                  {activeBody.body}: {activeBody.resonance}% | Orb {activeBody.orbDeg} deg
                </span>
              </div>

              {/* Orb-Accuracy & Resonance Diagram with shining stars */}
              <div className="w-full overflow-hidden rounded-lg bg-midnight-950/90 border border-white/[0.06] p-1.5">
                <svg viewBox={`0 0 ${diagW} ${diagH}`} className="w-full h-36 overflow-visible">
                  {DIAGRAM_STARS.map((st, i) => (
                    <circle
                      key={i}
                      cx={st.cx}
                      cy={st.cy}
                      r={st.r}
                      fill="#ffffff"
                      opacity={st.opacity}
                    />
                  ))}

                  {/* Left callout: Candidate / Primary anchor */}
                  <text
                    x="14"
                    y={midY - 6}
                    className="fill-slate-400 text-[7.5px] font-mono uppercase"
                  >
                    {primarySign}
                  </text>
                  <text
                    x="14"
                    y={midY + 5}
                    className="fill-champagne-100 text-[8.5px] font-mono font-semibold"
                  >
                    {SIGN_META[primarySign].ruler} ({activeBody.body})
                  </text>
                  <line
                    x1="84"
                    y1={midY}
                    x2={axisX - spreadPx * 0.5}
                    y2={midY}
                    stroke="rgba(255,255,255,0.18)"
                    strokeDasharray="2 2"
                    strokeWidth="0.9"
                  />

                  {/* Orb tolerance outer cone */}
                  <polygon
                    points={outerCone}
                    fill="rgba(148,163,184,0.14)"
                    stroke="rgba(148,163,184,0.35)"
                    strokeWidth="0.9"
                    className="transition-all duration-500 ease-out"
                  />

                  {/* Active body inner resonance cone */}
                  <polygon
                    points={innerCone}
                    fill={activeBody.color}
                    fillOpacity="0.24"
                    stroke={activeBody.color}
                    strokeWidth="1.2"
                    className="transition-all duration-500 ease-out"
                  />

                  {/* Center exact-aspect axis */}
                  <line
                    x1={axisX}
                    y1={topY - 6}
                    x2={axisX}
                    y2={botY + 6}
                    stroke={activeBody.color}
                    strokeWidth="1.6"
                    className="transition-all duration-500 ease-out"
                  />
                  <circle
                    cx={axisX}
                    cy={lockY}
                    r="4"
                    fill={activeBody.color}
                    stroke="#0b0f19"
                    strokeWidth="1.2"
                    className="transition-all duration-500 ease-out"
                  />

                  {/* Right scale ticks: 100% down to 0% orb lock */}
                  {[
                    { label: '100%', y: topY },
                    { label: '75%', y: topY + (botY - topY) * 0.25 },
                    { label: '50%', y: midY },
                    { label: '25%', y: topY + (botY - topY) * 0.75 },
                    { label: '0%', y: botY },
                  ].map((tk) => (
                    <g key={tk.label}>
                      <line
                        x1={axisX + spreadPx + 8}
                        y1={tk.y}
                        x2={axisX + spreadPx + 13}
                        y2={tk.y}
                        stroke="rgba(230,200,138,0.45)"
                        strokeWidth="1"
                        className="transition-all duration-500 ease-out"
                      />
                      <text
                        x={axisX + spreadPx + 16}
                        y={tk.y + 3}
                        className="fill-slate-400 text-[7px] font-mono transition-all duration-500 ease-out"
                      >
                        {tk.label}
                      </text>
                    </g>
                  ))}

                  {/* Right readout summary */}
                  <text
                    x={diagW - 12}
                    y={topY + 12}
                    textAnchor="end"
                    className="fill-slate-400 text-[7.5px] font-mono uppercase"
                  >
                    Day +{safeOffset} Orb
                  </text>
                  <text
                    x={diagW - 12}
                    y={topY + 24}
                    textAnchor="end"
                    fill={activeBody.color}
                    className="text-[10px] font-mono font-bold"
                  >
                    {activeBody.orbDeg} deg
                  </text>
                  <text
                    x={diagW - 12}
                    y={botY - 12}
                    textAnchor="end"
                    className="fill-slate-400 text-[7.5px] font-mono uppercase"
                  >
                    Resonance
                  </text>
                  <text
                    x={diagW - 12}
                    y={botY}
                    textAnchor="end"
                    className="fill-champagne-100 text-[10px] font-mono font-bold"
                  >
                    {activeBody.resonance}%
                  </text>
                </svg>
              </div>
            </div>

            {/* Smoothly expanding and retracting telemetry rows */}
            <div className="space-y-1">
              <div className="grid grid-cols-4 text-left text-xs font-mono text-slate-400 border-b border-white/[0.08] py-1">
                <span className="pr-2">Body</span>
                <span className="px-2">Sky Pos.</span>
                <span className="px-2">Shift</span>
                <span className="pl-2">Resonance</span>
              </div>

              <div className="divide-y divide-white/[0.05] text-xs text-slate-200">
                {bodyTelemetry.map((row, idx) => {
                  const isOpen = idx < revealedCount;
                  return (
                    <div
                      key={row.body}
                      className={`grid transition-all duration-500 ease-in-out ${
                        isOpen
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setSelectedBody(row.body)}
                          className="w-full grid grid-cols-4 items-center py-1.5 text-left hover:bg-white/[0.03] transition-colors"
                        >
                          <span className="pr-2 font-medium text-champagne-100 inline-flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full flex-shrink-0"
                              style={{ backgroundColor: row.color }}
                            />
                            {row.body}
                          </span>
                          <span className="px-2 font-mono">{row.lon}</span>
                          <span className="px-2 text-champagne-300/90 font-mono">{row.motion}</span>
                          <span className="pl-2 text-slate-300 font-mono">
                            {row.resonance}% ({row.orbDeg}d)
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={handleExpandNext}
                  aria-label="Expand telemetry rows"
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-mono text-champagne-200 hover:bg-white/[0.05] transition-colors"
                >
                  <ChevronDown
                    className={`w-4 h-4 text-champagne-300 transition-transform duration-500 ease-in-out ${
                      revealedCount >= bodyTelemetry.length ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-champagne-400/20 bg-gradient-to-br from-midnight-800/90 to-midnight-900/90 backdrop-blur-xl p-5 sm:p-6">
          {!isUnlocked ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-champagne-50">
                You could have astrologers break down what all of this means for you.
              </p>

              <button
                type="button"
                onClick={() => setPaywallOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-champagne-300 to-champagne-400 text-midnight-950 text-xs font-semibold hover:from-champagne-200 hover:to-champagne-300 transition-all"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Let&apos;s ask them
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl border border-white/[0.09] bg-white/[0.02] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-mono uppercase text-champagne-300">
                  <Unlock className="w-3.5 h-3.5" />
                  Core Strengths
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{narrative.strengths}</p>
              </div>

              <div className="rounded-xl border border-white/[0.09] bg-white/[0.02] p-4 space-y-1.5">
                <div className="text-xs font-mono uppercase text-champagne-300">
                  {aspectInfo.isHardAspect ? 'Friction and Watchouts' : 'Blind Spots'}
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{narrative.blindSpots}</p>
              </div>

              <div className="rounded-xl border border-white/[0.09] bg-white/[0.02] p-4 space-y-1.5">
                <div className="text-xs font-mono uppercase text-champagne-300">
                  Timing ({targetDateLabel})
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{narrative.timing}</p>
              </div>
            </div>
          )}
        </section>
      </div>

      <PaywallModal
        open={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        readingToken={`compat_${primarySign.toLowerCase()}_${targetSign.toLowerCase()}_${safeOffset}d`}
      />
    </div>
  );
}
