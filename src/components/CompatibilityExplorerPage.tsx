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
  { cx: 18, cy: 20, r: 1.7, opacity: 0.95 },
  { cx: 64, cy: 12, r: 1.2, opacity: 0.8 },
  { cx: 162, cy: 14, r: 1.5, opacity: 0.85 },
  { cx: 206, cy: 24, r: 1.8, opacity: 0.95 },
  { cx: 214, cy: 112, r: 1.3, opacity: 0.75 },
  { cx: 202, cy: 196, r: 1.7, opacity: 0.9 },
  { cx: 152, cy: 210, r: 1.2, opacity: 0.8 },
  { cx: 68, cy: 208, r: 1.4, opacity: 0.85 },
  { cx: 20, cy: 194, r: 1.8, opacity: 0.95 },
  { cx: 8, cy: 108, r: 1.3, opacity: 0.8 },
  { cx: 38, cy: 56, r: 1.1, opacity: 0.75 },
  { cx: 184, cy: 60, r: 1.1, opacity: 0.75 },
];

const BODY_COLORS: Record<string, string> = {
  Sun: '#f5d08a',
  Moon: '#38bdf8',
  Mercury: '#a78bfa',
  Venus: '#f472b6',
  Mars: '#fb7185',
};

const LUNAR_PHASES = [
  'Waxing Gibbous',
  'Full Moon',
  'Waning Gibbous',
  'Third Quarter',
  'Waning Crescent',
  'New Moon',
  'Waxing Crescent',
];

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
  const [animatedOffset, setAnimatedOffset] = useState<number>(0);
  const [selectedBody, setSelectedBody] = useState<string>('Moon');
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

  // Smoothly interpolate animatedOffset when selecting a day
  useEffect(() => {
    let rafId = 0;
    const step = () => {
      setAnimatedOffset((prev) => {
        const diff = safeOffset - prev;
        if (Math.abs(diff) < 0.01) return safeOffset;
        return prev + diff * 0.14;
      });
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [safeOffset]);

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

  // All 5 transit planets with individual orbit radii, speeds, and daily aspect alignment
  const transitPlanets = useMemo(() => {
    const pairSeed =
      (SIGN_META[primarySign].index * 7 + SIGN_META[targetSign].index * 11 + birthShift * 3) % 360;

    const specs = [
      { name: 'Sun', startLon: 267.4 + pairSeed * 0.08, rate: 1.02, radius: 74, rDot: 5.2, baseAlign: 76, phase: 0.4, retro: false },
      { name: 'Moon', startLon: 38.2 + pairSeed * 0.3, rate: 13.18, radius: 62, rDot: 5.5, baseAlign: 84, phase: 1.6, retro: false },
      { name: 'Mercury', startLon: 259.1 + pairSeed * 0.12, rate: 1.35, radius: 50, rDot: 4.3, baseAlign: 70, phase: 2.5, retro: false },
      { name: 'Venus', startLon: 224.6 + pairSeed * 0.1, rate: 1.18, radius: 38, rDot: 4.5, baseAlign: 80, phase: 3.4, retro: false },
      { name: 'Mars', startLon: 158.3 + pairSeed * 0.06, rate: -0.45, radius: 26, rDot: 4.2, baseAlign: 65, phase: 4.3, retro: true },
    ];

    return specs.map((b, bIdx) => {
      const currentLon = b.startLon + safeOffset * b.rate;
      const animatedLon = b.startLon + animatedOffset * b.rate;
      const moveDeg = ((safeOffset + 1) * b.rate).toFixed(1);
      const signedMove = b.rate >= 0 ? `+${moveDeg} deg` : `${moveDeg} deg`;
      const wave = Math.sin((safeOffset + 1) * 1.2 + b.phase + (pairSeed % 13) * 0.15) * 16;
      const alignScore = Math.max(35, Math.min(99, Math.round(b.baseAlign + wave)));

      return {
        body: b.name,
        color: BODY_COLORS[b.name] || '#e6c88a',
        lon: formatDegInSign(currentLon),
        rawLon: currentLon,
        animatedLon,
        motion: b.retro ? `${signedMove} (Rx)` : signedMove,
        radius: b.radius,
        rDot: b.rDot,
        alignScore,
        index: bIdx,
      };
    });
  }, [safeOffset, animatedOffset, primarySign, targetSign, birthShift]);

  const activePlanet =
    transitPlanets.find((p) => p.body === selectedBody) || transitPlanets[1];

  useEffect(() => {
    if (revealedCount <= 1 || revealedCount >= transitPlanets.length) return;
    const timer = window.setTimeout(() => {
      setRevealedCount((prev) => Math.min(transitPlanets.length, prev + 1));
    }, 140);
    return () => window.clearTimeout(timer);
  }, [revealedCount, transitPlanets.length]);

  const handleExpandNext = () => {
    if (revealedCount < transitPlanets.length) {
      setRevealedCount((prev) => Math.min(transitPlanets.length, prev + 1));
    } else {
      setRevealedCount(1);
    }
  };

  // Stationary circle geometry (0 deg at top, clockwise)
  const cx = 112;
  const cy = 112;
  const outerR = 88;
  const signLabelR = 98;
  const toRadClockwise = (deg: number) => ((deg - 90) * Math.PI) / 180;

  const primaryFixedDeg = SIGN_META[primarySign].index * 30 + 15;
  const targetFixedDeg = SIGN_META[targetSign].index * 30 + 15;

  const pAnchorX = cx + Math.cos(toRadClockwise(primaryFixedDeg)) * (outerR - 6);
  const pAnchorY = cy + Math.sin(toRadClockwise(primaryFixedDeg)) * (outerR - 6);
  const tAnchorX = cx + Math.cos(toRadClockwise(targetFixedDeg)) * (outerR - 6);
  const tAnchorY = cy + Math.sin(toRadClockwise(targetFixedDeg)) * (outerR - 6);

  // Moving active planet coordinates
  const activePlanetRad = toRadClockwise(activePlanet.animatedLon);
  const activePlanetX = cx + Math.cos(activePlanetRad) * activePlanet.radius;
  const activePlanetY = cy + Math.sin(activePlanetRad) * activePlanet.radius;

  // Moving lunar phase marker along outer transit track
  const moonLonAnimated = 38.2 + ((SIGN_META[primarySign].index * 7 + SIGN_META[targetSign].index * 11 + birthShift * 3) % 360) * 0.3 + animatedOffset * 13.18;
  const moonTrackRad = toRadClockwise(moonLonAnimated);
  const moonTrackX = cx + Math.cos(moonTrackRad) * 81;
  const moonTrackY = cy + Math.sin(moonTrackRad) * 81;
  const lunarPhaseLabel = LUNAR_PHASES[safeOffset % LUNAR_PHASES.length];

  // Moving day-index sweep arm (glides smoothly across days 1..7)
  const sweepDeg = -120 + animatedOffset * 40;
  const sweepRad = (sweepDeg * Math.PI) / 180;
  const sweepX = cx + Math.cos(sweepRad) * 80;
  const sweepY = cy + Math.sin(sweepRad) * 80;

  return (
    <div className="relative min-h-screen text-slate-100 bg-midnight-950 overflow-x-hidden pb-14">
      <StarryBackground/>
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[360px] bg-champagne-400/[0.04] rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        <header className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-slate-300 hover:text-champagne-200 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-champagne-300"/>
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
              <Compass className="w-3.5 h-3.5 text-champagne-300"/>
              Dashboard
            </button>
          </div>
        </header>

        <section className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-champagne-400/[0.08] border border-champagne-400/20">
            <Orbit className="w-3.5 h-3.5 text-champagne-300"/>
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
                  <Calendar className="w-3.5 h-3.5 text-champagne-300"/>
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

          {/* Right: Stationary Illustrated Transit Diagram + Legend + Telemetry */}
          <div className="lg:col-span-6 rounded-2xl border border-white/[0.09] bg-gradient-to-br from-midnight-800/80 to-midnight-900/80 backdrop-blur-xl p-4 sm:p-6 flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-champagne-300">
                  Daily Transits: {targetDateLabel}
                </p>
                <h2 className="text-lg sm:text-xl font-serif text-champagne-50 mt-0.5">
                  {primarySign} vs. {targetSign}
                </h2>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-mono bg-champagne-400/10 border border-champagne-400/25 text-champagne-200 whitespace-nowrap">
                {lunarPhaseLabel}
              </span>
            </div>

            <div className="rounded-xl bg-midnight-950/85 border border-white/[0.09] p-3.5 grid grid-cols-1 sm:grid-cols-12 items-center gap-4">
              {/* Stationary zodiac diagram with moving planets, moon marker & sweep */}
              <div className="sm:col-span-6 flex items-center justify-center">
                <svg viewBox="0 0 224 224" className="w-48 h-48 overflow-visible">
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

                  {/* Fixed outer zodiac ring (never rotates) */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={outerR}
                    fill="rgba(15, 21, 36, 0.72)"
                    stroke="rgba(230,200,138,0.36)"
                    strokeWidth="1.5"
                  />

                  {/* Concentric planet orbit tracks */}
                  {transitPlanets.map((pl) => (
                    <circle
                      key={pl.body}
                      cx={cx}
                      cy={cy}
                      r={pl.radius}
                      fill="none"
                      stroke={pl.body === selectedBody ? pl.color : 'rgba(255,255,255,0.08)'}
                      strokeWidth={pl.body === selectedBody ? '1.2' : '0.75'}
                      strokeDasharray={pl.body === selectedBody ? undefined : '2 3'}
                    />
                  ))}

                  {/* 12 fixed zodiac sector dividers & labels */}
                  {SIGNS.map((s, idx) => {
                    const deg = idx * 30;
                    const rad = toRadClockwise(deg);
                    const labelRad = toRadClockwise(deg + 15);
                    const isPrimary = s === primarySign;
                    const isTarget = s === targetSign;
                    return (
                      <g key={s}>
                        <line
                          x1={cx + Math.cos(rad) * 22}
                          y1={cy + Math.sin(rad) * 22}
                          x2={cx + Math.cos(rad) * outerR}
                          y2={cy + Math.sin(rad) * outerR}
                          stroke="rgba(230,200,138,0.16)"
                          strokeWidth="0.8"
                        />
                        <text
                          x={cx + Math.cos(labelRad) * signLabelR}
                          y={cy + Math.sin(labelRad) * signLabelR + 3}
                          textAnchor="middle"
                          className={`text-[7.5px] font-mono ${
                            isPrimary || isTarget
                              ? 'fill-champagne-200 font-bold'
                              : 'fill-slate-400'
                          }`}
                        >
                          {SIGN_META[s].glyph}
                        </text>
                      </g>
                    );
                  })}

                  {/* Moving day-index sweep ray */}
                  <line
                    x1={cx}
                    y1={cy}
                    x2={sweepX}
                    y2={sweepY}
                    stroke="rgba(230,200,138,0.28)"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />

                  {/* Aspect beam from moving active planet to fixed target sign anchor */}
                  <line
                    x1={activePlanetX}
                    y1={activePlanetY}
                    x2={tAnchorX}
                    y2={tAnchorY}
                    stroke={activePlanet.color}
                    strokeWidth="1.8"
                    strokeDasharray={aspectInfo.isHardAspect ? '4 2' : undefined}
                    opacity="0.85"
                  />

                  {/* Subtle link from moving active planet to fixed primary sign anchor */}
                  <line
                    x1={activePlanetX}
                    y1={activePlanetY}
                    x2={pAnchorX}
                    y2={pAnchorY}
                    stroke="rgba(245,237,224,0.32)"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />

                  {/* Fixed primary & partner sign markers */}
                  <circle
                    cx={pAnchorX}
                    cy={pAnchorY}
                    r="5"
                    fill="#f5ede0"
                    stroke="#0b0f19"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx={tAnchorX}
                    cy={tAnchorY}
                    r="5"
                    fill="#e6c88a"
                    stroke="#0b0f19"
                    strokeWidth="1.2"
                  />

                  {/* Moving lunar phase marker */}
                  <circle
                    cx={moonTrackX}
                    cy={moonTrackY}
                    r="4.2"
                    fill="#e2e8f0"
                    stroke="#0284c7"
                    strokeWidth="1.3"
                  />

                  {/* All 5 moving transit planet dots */}
                  {transitPlanets.map((pl) => {
                    const rad = toRadClockwise(pl.animatedLon);
                    const px = cx + Math.cos(rad) * pl.radius;
                    const py = cy + Math.sin(rad) * pl.radius;
                    const isSel = pl.body === selectedBody;
                    return (
                      <g key={pl.body}>
                        {isSel && (
                          <circle
                            cx={px}
                            cy={py}
                            r={pl.rDot + 3.5}
                            fill="none"
                            stroke={pl.color}
                            strokeOpacity="0.45"
                            strokeWidth="1.2"
                          />
                        )}
                        <circle
                          cx={px}
                          cy={py}
                          r={pl.rDot}
                          fill={pl.color}
                          stroke="#0b0f19"
                          strokeWidth="1.2"
                        />
                      </g>
                    );
                  })}

                  {/* Center hub */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r="16"
                    fill="rgba(19, 24, 38, 0.9)"
                    stroke="rgba(230,200,138,0.4)"
                    strokeWidth="1.2"
                  />
                  <text
                    x={cx}
                    y={cy + 3}
                    textAnchor="middle"
                    className="fill-champagne-100 text-[8.5px] font-mono font-bold"
                  >
                    D{safeOffset + 1}
                  </text>
                </svg>
              </div>

              {/* Clear legend & active transit readout */}
              <div className="sm:col-span-6 space-y-2 text-xs font-mono">
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 uppercase">Active Transit</span>
                    <span style={{ color: activePlanet.color }} className="font-semibold">
                      {activePlanet.body} ({activePlanet.alignScore}%)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    Glides {activePlanet.motion} daily along its orbit track; % shows aspect closeness.
                  </p>
                </div>

                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2.5 space-y-1.5 text-[10px] text-slate-300">
                  <div className="text-slate-400 uppercase tracking-wider">Diagram Legend</div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-champagne-50 inline-block flex-shrink-0" />
                    <span>Fixed sign markers ({primarySign} &amp; {targetSign})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-300 inline-block flex-shrink-0" />
                    <span>Moving transit planets (Sun, Moon, Merc, Ven, Mars)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-200 border border-sky-500 inline-block flex-shrink-0" />
                    <span>Moving Moon marker ({lunarPhaseLabel})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3.5 border-t border-dashed border-amber-300 inline-block flex-shrink-0" />
                    <span>Transit aspect beam &amp; day-sweep arm</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Smoothly expanding and retracting telemetry rows */}
            <div className="space-y-1">
              <div className="grid grid-cols-4 text-left text-xs font-mono text-slate-400 border-b border-white/[0.08] py-1">
                <span className="pr-2">Body</span>
                <span className="px-2">Sky Pos.</span>
                <span className="px-2">Daily Shift</span>
                <span className="pl-2">Aspect Fit</span>
              </div>

              <div className="divide-y divide-white/[0.05] text-xs text-slate-200">
                {transitPlanets.map((row, idx) => {
                  const isOpen = idx < revealedCount;
                  const isSelected = row.body === selectedBody;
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
                          className={`w-full grid grid-cols-4 items-center py-1.5 text-left transition-colors ${
                            isSelected ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
                          }`}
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
                          <span className="pl-2 text-slate-300 font-mono">{row.alignScore}%</span>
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
                  <ChevronDown ${ className="{`w-4" duration-500 ease-in-out h-4 revealedCount text-champagne-300 transition-transform>= transitPlanets.length ? 'rotate-180' : ''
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
                <Sparkles className="w-3.5 h-3.5"/>
                Let&apos;s ask them
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl border border-white/[0.09] bg-white/[0.02] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-mono uppercase text-champagne-300">
                  <Unlock className="w-3.5 h-3.5"/>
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

      <PaywallModal onClose="{()" open="{paywallOpen}"> setPaywallOpen(false)}
        readingToken={`compat_${primarySign.toLowerCase()}_${targetSign.toLowerCase()}_${safeOffset}d`}
      />
    </div>
  );
}
