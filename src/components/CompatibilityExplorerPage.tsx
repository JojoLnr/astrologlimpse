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

const WHEEL_STARS = [
  { cx: 18, cy: 22, r: 1.9, opacity: 0.95 },
  { cx: 64, cy: 14, r: 1.3, opacity: 0.8 },
  { cx: 158, cy: 16, r: 1.5, opacity: 0.85 },
  { cx: 202, cy: 26, r: 2.0, opacity: 0.95 },
  { cx: 212, cy: 112, r: 1.4, opacity: 0.75 },
  { cx: 198, cy: 194, r: 1.9, opacity: 0.9 },
  { cx: 148, cy: 208, r: 1.3, opacity: 0.8 },
  { cx: 68, cy: 206, r: 1.5, opacity: 0.85 },
  { cx: 20, cy: 192, r: 2.0, opacity: 0.95 },
  { cx: 10, cy: 106, r: 1.4, opacity: 0.8 },
  { cx: 42, cy: 56, r: 1.2, opacity: 0.75 },
  { cx: 178, cy: 62, r: 1.2, opacity: 0.75 },
  { cx: 174, cy: 160, r: 1.3, opacity: 0.8 },
  { cx: 44, cy: 162, r: 1.2, opacity: 0.75 },
];

const FINE_TICKS = Array.from({ length: 72 }, (_, idx) => idx * 5);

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

  useEffect(() => {
    let rafId = 0;
    const step = () => {
      setAnimatedOffset((prev) => {
        const diff = safeOffset - prev;
        if (Math.abs(diff) < 0.015) return safeOffset;
        return prev + diff * 0.14;
      });
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [safeOffset]);

  const activeDay = calendarDays[safeOffset];
  const targetDateLabel = activeDay.iso;
  const transitPulse = activeDay.intensity;

  // Day-specific resonance & orb calculations (changes noticeably every day)
  const dayResonance = useMemo(() => {
    const rawOrb = ((Math.sin((safeOffset + 1) * 1.45 + SIGN_META[primarySign].index) * 3.8 + birthShift * 0.15) % 4.5);
    const orbDeg = Math.abs(rawOrb).toFixed(1);
    const orbRatio = Math.max(0.2, Math.min(1, 1 - Number(orbDeg) / 5));
    const resonanceScore = Math.max(32, Math.min(99, Math.round(transitPulse * 0.65 + orbRatio * 35)));
    const harmonicIndex = ((safeOffset * 17 + SIGN_META[primarySign].index * 5 + SIGN_META[targetSign].index * 9) % 12) + 1;
    return {
      orbDeg,
      orbRatio,
      resonanceScore,
      harmonicIndex,
    };
  }, [safeOffset, primarySign, targetSign, birthShift, transitPulse]);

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

  const telemetry = useMemo(() => {
    const pairSeed =
      (SIGN_META[primarySign].index * 7 + SIGN_META[targetSign].index * 11 + birthShift * 3) % 360;
    const bodies = [
      { name: 'Sun', startLon: 267.4 + pairSeed * 0.08, rate: 1.01, pulseOffset: 0, retro: false },
      { name: 'Moon', startLon: 38.2 + pairSeed * 0.3, rate: 13.18, pulseOffset: 9, retro: false },
      { name: 'Mercury', startLon: 259.1 + pairSeed * 0.12, rate: 1.25, pulseOffset: -6, retro: false },
      { name: 'Venus', startLon: 224.6 + pairSeed * 0.1, rate: 1.12, pulseOffset: 5, retro: false },
      { name: 'Mars', startLon: 158.3 + pairSeed * 0.06, rate: -0.42, pulseOffset: -9, retro: true },
    ];

    return bodies.map((b, idx) => {
      const shiftedLon = b.startLon + safeOffset * b.rate;
      const moveDeg = ((safeOffset + 1) * b.rate).toFixed(1);
      const signedMove = b.rate >= 0 ? `+${moveDeg} deg` : `${moveDeg} deg`;
      const bodyPulse = Math.max(
        35,
        Math.min(99, transitPulse + b.pulseOffset + ((idx + safeOffset) % 5) - 2),
      );
      return {
        body: b.name,
        lon: formatDegInSign(shiftedLon),
        motion: b.retro ? `${signedMove} (Rx)` : signedMove,
        house: `${bodyPulse}%`,
      };
    });
  }, [safeOffset, primarySign, targetSign, birthShift, transitPulse]);

  useEffect(() => {
    if (revealedCount <= 1 || revealedCount >= telemetry.length) return;
    const timer = window.setTimeout(() => {
      setRevealedCount((prev) => Math.min(telemetry.length, prev + 1));
    }, 140);
    return () => window.clearTimeout(timer);
  }, [revealedCount, telemetry.length]);

  const handleExpandNext = () => {
    if (revealedCount < telemetry.length) {
      setRevealedCount((prev) => Math.min(telemetry.length, prev + 1));
    } else {
      setRevealedCount(1);
    }
  };

  const activeFocusLabel = focus === 'Communication' ? 'Connection' : focus;
  const effectiveAngle = (aspectInfo.angleDelta + safeOffset * 4) % 360;
  const phaseLabel =
    safeOffset === 0 ? 'Opening' : safeOffset <= 3 ? 'Building' : 'Peak Shift';

  // Resonance-style Celestial Wheel with orb cones & animated progressive offset
  const wheelCx = 110;
  const wheelCy = 110;
  const outerR = 88;
  const nodeR = 72;
  const angleForIndex = (idx: number) => ((idx * 30 - 90 + animatedOffset * 9) * Math.PI) / 180;
  const pAngle = angleForIndex(SIGN_META[primarySign].index);
  const tAngle = angleForIndex(SIGN_META[targetSign].index);
  const hAngle = angleForIndex((SIGN_META[primarySign].index + dayResonance.harmonicIndex) % 12);

  const px = wheelCx + Math.cos(pAngle) * nodeR;
  const py = wheelCy + Math.sin(pAngle) * nodeR;
  const tx = wheelCx + Math.cos(tAngle) * nodeR;
  const ty = wheelCy + Math.sin(tAngle) * nodeR;
  const hx = wheelCx + Math.cos(hAngle) * (nodeR - 18);
  const hy = wheelCy + Math.sin(hAngle) * (nodeR - 18);

  const coneSpread = 0.08 + (1 - dayResonance.orbRatio) * 0.14;
  const coneLeftX = wheelCx + Math.cos(tAngle - coneSpread) * outerR;
  const coneLeftY = wheelCy + Math.sin(tAngle - coneSpread) * outerR;
  const coneRightX = wheelCx + Math.cos(tAngle + coneSpread) * outerR;
  const coneRightY = wheelCy + Math.sin(tAngle + coneSpread) * outerR;
  const conePoints = `${px},${py} ${coneLeftX},${coneLeftY} ${coneRightX},${coneRightY}`;

  const chordStroke = aspectInfo.isHardAspect ? '#f59e0b' : '#e6c88a';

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

            <div className="relative rounded-xl bg-midnight-950/80 border border-white/[0.09] p-3.5 grid grid-cols-1 sm:grid-cols-12 items-center gap-4 overflow-hidden">
              <div className="sm:col-span-6 relative flex items-center justify-center">
                <div className="w-36 h-36 rounded-full bg-champagne-400/[0.08] blur-2xl pointer-events-none absolute animate-pulse" />
                <svg viewBox="0 0 220 220" className="relative w-44 h-44 overflow-visible">
                  <defs>
                    <radialGradient id="wheelGlow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#e6c88a" stopOpacity="0.18" />
                      <stop offset="70%" stopColor="#e6c88a" stopOpacity="0.04" />
                      <stop offset="100%" stopColor="#e6c88a" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <circle cx={wheelCx} cy={wheelCy} r={outerR + 14} fill="url(#wheelGlow)" />
                  {WHEEL_STARS.map((st, i) => (
                    <circle
                      key={i}
                      cx={st.cx}
                      cy={st.cy}
                      r={st.r}
                      fill="#ffffff"
                      opacity={st.opacity}
                    />
                  ))}
                  <circle
                    cx={wheelCx}
                    cy={wheelCy}
                    r={outerR}
                    fill="rgba(19, 24, 38, 0.58)"
                    stroke="rgba(230,200,138,0.32)"
                    strokeWidth="1.5"
                  />
                  {FINE_TICKS.map((deg) => {
                    const rad = ((deg - 90 + animatedOffset * 9) * Math.PI) / 180;
                    const isMajor = deg % 30 === 0;
                    const inner = isMajor ? outerR - 8 : outerR - 4;
                    return (
                      <line
                        key={deg}
                        x1={wheelCx + Math.cos(rad) * inner}
                        y1={wheelCy + Math.sin(rad) * inner}
                        x2={wheelCx + Math.cos(rad) * outerR}
                        y2={wheelCy + Math.sin(rad) * outerR}
                        stroke={isMajor ? 'rgba(230,200,138,0.42)' : 'rgba(230,200,138,0.16)'}
                        strokeWidth={isMajor ? '1.3' : '0.8'}
                      />
                    );
                  })}
                  <circle
                    cx={wheelCx}
                    cy={wheelCy}
                    r={nodeR}
                    fill="none"
                    stroke="rgba(230,200,138,0.16)"
                    strokeDasharray="2 5"
                    strokeWidth="1"
                  />
                  <circle
                    cx={wheelCx}
                    cy={wheelCy}
                    r={44}
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="0.9"
                  />
                  {SIGNS.map((s, idx) => {
                    const a = angleForIndex(idx);
                    const lx = wheelCx + Math.cos(a) * (outerR + 9);
                    const ly = wheelCy + Math.sin(a) * (outerR + 9);
                    return (
                      <text
                        key={s}
                        x={lx}
                        y={ly + 3}
                        textAnchor="middle"
                        className="fill-slate-400 text-[7px] font-mono"
                      >
                        {idx * 30}
                      </text>
                    );
                  })}

                  {/* Orb resonance cone */}
                  <polygon
                    points={conePoints}
                    fill="rgba(230,200,138,0.14)"
                    stroke="rgba(230,200,138,0.28)"
                    strokeWidth="0.8"
                  />

                  {/* Harmonic ray */}
                  <line
                    x1={px}
                    y1={py}
                    x2={hx}
                    y2={hy}
                    stroke="rgba(148,163,184,0.45)"
                    strokeWidth="1.2"
                    strokeDasharray="2 2"
                  />
                  <circle cx={hx} cy={hy} r="4.5" fill="#94a3b8" opacity="0.8" />

                  {/* Primary aspect chord */}
                  <line
                    x1={px}
                    y1={py}
                    x2={tx}
                    y2={ty}
                    stroke={chordStroke}
                    strokeWidth="2.5"
                    strokeDasharray={aspectInfo.isHardAspect ? '5 3' : undefined}
                  />
                  <circle cx={px} cy={py} r="13" fill="#131826" stroke="#f5ede0" strokeWidth="2" />
                  <text
                    x={px}
                    y={py + 4}
                    textAnchor="middle"
                    className="fill-champagne-50 text-[10px] font-mono font-semibold"
                  >
                    {SIGN_META[primarySign].glyph}
                  </text>
                  <circle cx={tx} cy={ty} r="13" fill="#131826" stroke={chordStroke} strokeWidth="2" />
                  <text
                    x={tx}
                    y={ty + 4}
                    textAnchor="middle"
                    className="fill-champagne-200 text-[10px] font-mono font-semibold"
                  >
                    {SIGN_META[targetSign].glyph}
                  </text>
                  <circle
                    cx={wheelCx}
                    cy={wheelCy}
                    r="24"
                    fill="rgba(230,200,138,0.14)"
                    stroke="rgba(230,200,138,0.5)"
                    strokeWidth="1.5"
                  />
                  <text
                    x={wheelCx}
                    y={wheelCy + 4}
                    textAnchor="middle"
                    className="fill-champagne-100 text-xs font-mono font-bold transition-all duration-300"
                  >
                    {dayResonance.resonanceScore}%
                  </text>
                </svg>
              </div>

              <div className="sm:col-span-6 space-y-2 text-xs font-mono">
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2 transition-all duration-300">
                  <span className="block text-[10px] text-slate-400 uppercase">
                    {activeFocusLabel} &amp; Phase
                  </span>
                  <span className="text-champagne-100 font-semibold">
                    {activeFocusLabel} ({phaseLabel})
                  </span>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2 transition-all duration-300">
                  <span className="block text-[10px] text-slate-400 uppercase">
                    Orb &amp; Harmonic H{dayResonance.harmonicIndex}
                  </span>
                  <span className="text-champagne-200">
                    Orb {dayResonance.orbDeg} deg ({Math.round(dayResonance.orbRatio * 100)}% lock)
                  </span>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2 transition-all duration-300">
                  <span className="block text-[10px] text-slate-400 uppercase">
                    Span &amp; Rulers
                  </span>
                  <span className="text-amber-300">
                    {effectiveAngle} deg | {SIGN_META[primarySign].ruler} / {SIGN_META[targetSign].ruler}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="grid grid-cols-4 text-left text-xs font-mono text-slate-400 border-b border-white/[0.08] py-1">
                <span className="pr-2">Body</span>
                <span className="px-2">Sky Pos.</span>
                <span className="px-2">Shift</span>
                <span className="pl-2">Pulse</span>
              </div>

              <div className="divide-y divide-white/[0.05] text-xs text-slate-200">
                {telemetry.map((row, idx) => {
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
                        <div className="grid grid-cols-4 items-center py-1.5">
                          <span className="pr-2 font-medium text-champagne-100">{row.body}</span>
                          <span className="px-2 font-mono">{row.lon}</span>
                          <span className="px-2 text-champagne-300/90 font-mono">{row.motion}</span>
                          <span className="pl-2 text-slate-300">{row.house}</span>
                        </div>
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
                      revealedCount >= telemetry.length ? 'rotate-180' : ''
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
