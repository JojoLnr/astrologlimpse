import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Calendar,
  Compass,
  Heart,
  Lock,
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
    freq: number;
  }
> = {
  Aries: { index: 0, element: 'Fire', modality: 'Cardinal', ruler: 'Mars', freq: 2.4 },
  Taurus: { index: 1, element: 'Earth', modality: 'Fixed', ruler: 'Venus', freq: 1.5 },
  Gemini: { index: 2, element: 'Air', modality: 'Mutable', ruler: 'Mercury', freq: 3.1 },
  Cancer: { index: 3, element: 'Water', modality: 'Cardinal', ruler: 'Moon', freq: 1.8 },
  Leo: { index: 4, element: 'Fire', modality: 'Fixed', ruler: 'Sun', freq: 2.7 },
  Virgo: { index: 5, element: 'Earth', modality: 'Mutable', ruler: 'Mercury', freq: 2.1 },
  Libra: { index: 6, element: 'Air', modality: 'Cardinal', ruler: 'Venus', freq: 2.2 },
  Scorpio: { index: 7, element: 'Water', modality: 'Fixed', ruler: 'Pluto', freq: 2.9 },
  Sagittarius: { index: 8, element: 'Fire', modality: 'Mutable', ruler: 'Jupiter', freq: 2.6 },
  Capricorn: { index: 9, element: 'Earth', modality: 'Cardinal', ruler: 'Saturn', freq: 1.4 },
  Aquarius: { index: 10, element: 'Air', modality: 'Fixed', ruler: 'Uranus', freq: 3.3 },
  Pisces: { index: 11, element: 'Water', modality: 'Mutable', ruler: 'Neptune', freq: 1.9 },
};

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

function scoreMatch(primary: ZodiacSign, candidate: ZodiacSign, focus: FocusArea): number {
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
  return Math.max(45, Math.min(97, score));
}

function computeBestMatch(primary: ZodiacSign, focus: FocusArea): ZodiacSign {
  let bestSign: ZodiacSign = primary;
  let bestScore = -1;

  for (const sign of SIGNS) {
    if (sign === primary) continue;
    const s = scoreMatch(primary, sign, focus);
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
) {
  const m1 = SIGN_META[primary];
  const m2 = SIGN_META[target];
  const focusLower = focus.toLowerCase();

  let teaser = '';
  let strengths = '';
  let blindSpots = '';
  let timing = '';

  if (aspect.name.includes('Trine')) {
    teaser = `${primary} (${m1.element}) and ${target} (${m2.element}) share an effortless Trine (120 deg). Around ${targetDateLabel}, natural rapport makes ${focusLower} feel intuitive, especially when ${m1.ruler} and ${m2.ruler} reinforce the same goal.`;
    strengths = `Because a Trine links compatible ${m1.element} and ${m2.element} energies, ${primary} and ${target} fall into a comfortable rhythm quickly. ${focus} flows without needing to over-explain every move.`;
    blindSpots = `The catch with a Trine (120 deg) is coasting. With little natural friction, both sides can avoid tough ${focusLower} conversations or assume alignment without checking in.`;
  } else if (aspect.name.includes('Sextile')) {
    teaser = `${primary} (${m1.element}) and ${target} (${m2.element}) form a cooperative Sextile (60 deg). This angle sparks curiosity and momentum in ${focusLower}, with ${targetDateLabel} highlighting where small choices turn into bigger openings.`;
    strengths = `A Sextile rewards active engagement: ${m1.ruler} and ${m2.ruler} exchange ideas easily, keeping ${focusLower} playful, responsive, and adaptable.`;
    blindSpots = `The blind spot is passive drift: if neither ${primary} nor ${target} initiates around ${targetDateLabel}, momentum fades.`;
  } else if (aspect.name.includes('Conjunction')) {
    teaser = `${primary} and ${target} fuse in a Conjunction (0 deg), amplifying ${m1.element} energy on both sides. By ${targetDateLabel}, ${focusLower} feels unmistakable and direct.`;
    strengths = `Shared instincts and immediate recognition: both charts speak the same ${m1.element} language.`;
    blindSpots = `Too much of the same energy can turn into echo-chamber blind spots or mirrored stress.`;
  } else if (aspect.name.includes('Opposition')) {
    teaser = `${primary} (${m1.element}) and ${target} (${m2.element}) sit across the wheel in an Opposition (180 deg). Strong magnetic pull meets real perspective differences around ${targetDateLabel}.`;
    strengths = `Complementary balance: what ${primary} overlooks, ${target} naturally sees.`;
    blindSpots = `Active push-pull friction: name boundaries clearly before resentment builds.`;
  } else if (aspect.name.includes('Square')) {
    teaser = `${primary} (${m1.element}) and ${target} (${m2.element}) lock into a Square (90 deg), driving high-energy friction and fast growth around ${targetDateLabel}.`;
    strengths = `Strong catalyst energy that sharpens clarity on what matters in ${focusLower}.`;
    blindSpots = `High-friction escalation: pause before reacting so momentum builds the bond.`;
  } else {
    teaser = `${primary} (${m1.element}) and ${target} (${m2.element}) connect via a Quincunx (150 deg), an off-axis angle requiring creative adjustment near ${targetDateLabel}.`;
    strengths = `Staying curious keeps ${focusLower} fresh and brings unexpected perspective.`;
    blindSpots = `Subtle misalignment: quick, plain-language check-ins prevent small misses.`;
  }

  const windowPhrase = dayOffset === 0 ? 'today' : `on day +${dayOffset} (${targetDateLabel})`;
  timing =
    focus === 'Chemistry'
      ? `Momentum builds ${windowPhrase}: lead with direct, light-touch initiative.`
      : focus === 'Communication'
        ? `Key window ${windowPhrase}: keep messages concise and verify intent once.`
        : `Long-view signal ${windowPhrase}: test practical follow-through on one small commitment.`;

  return { teaser, strengths, blindSpots, timing };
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
  const [paywallOpen, setPaywallOpen] = useState(false);

  const isUnlocked =
    profile?.subscription_status === 'monthly' ||
    Boolean(profile?.weekly_unlocked_until && new Date(profile.weekly_unlocked_until) > new Date());

  const targetSign = useMemo(
    () => (mode === 'pair' ? partnerSign : computeBestMatch(primarySign, focus)),
    [mode, primarySign, partnerSign, focus],
  );

  const compatibilityScore = useMemo(
    () => scoreMatch(primarySign, targetSign, focus),
    [primarySign, targetSign, focus],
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
        Math.sin((idx + SIGN_META[primarySign].index) * 0.7) * 16 +
        Math.cos((idx - SIGN_META[targetSign].index) * 0.45) * 9;
      const intensity = Math.max(30, Math.min(99, Math.round(rawPulse)));
      return { offset: idx, iso, dayNum, shortWeekday, intensity };
    });
  }, [compatibilityScore, primarySign, targetSign]);

  const safeOffset = Math.max(0, Math.min(dayOffset, calendarDays.length - 1));
  const activeDay = calendarDays[safeOffset];
  const targetDateLabel = activeDay.iso;
  const transitPulse = activeDay.intensity;

  const narrative = useMemo(
    () => buildNarrative(primarySign, targetSign, focus, aspectInfo, targetDateLabel, dayOffset),
    [primarySign, targetSign, focus, aspectInfo, targetDateLabel, dayOffset],
  );

  const wavePath = useMemo(() => {
    const f1 = SIGN_META[primarySign].freq;
    const f2 = SIGN_META[targetSign].freq;
    const phase = dayOffset * 0.4;
    const points: string[] = [];
    for (let x = 0; x <= 320; x += 5) {
      const t = (x / 320) * Math.PI * 4;
      const amp = 14 + (transitPulse / 100) * 24;
      const y =
        60 +
        Math.sin(t * (f1 * 0.6) + phase) * (amp * 0.65) +
        Math.cos(t * (f2 * 0.5) - phase * 1.2) * (amp * 0.35);
      points.push(`${x === 0 ? 'M' : 'L'} ${x} ${y.toFixed(1)}`);
    }
    return points.join(' ');
  }, [primarySign, targetSign, dayOffset, transitPulse]);

  const harmonicPath = useMemo(() => {
    const f1 = SIGN_META[primarySign].freq;
    const phase = dayOffset * 0.6;
    const points: string[] = [];
    for (let x = 0; x <= 320; x += 5) {
      const t = (x / 320) * Math.PI * 4;
      const amp = 10 + ((100 - transitPulse) / 100) * 18;
      const y = 60 + Math.cos(t * (f1 * 0.85) - phase) * amp;
      points.push(`${x === 0 ? 'M' : 'L'} ${x} ${y.toFixed(1)}`);
    }
    return points.join(' ');
  }, [primarySign, dayOffset, transitPulse]);

  const telemetry = useMemo(() => {
    const pairSeed = (SIGN_META[primarySign].index * 7 + SIGN_META[targetSign].index * 11) % 360;
    const bodies = [
      { name: 'Sun', startLon: 267.4 + pairSeed * 0.05, rate: 1.01 },
      { name: 'Moon', startLon: 38.2 + pairSeed * 0.25, rate: 13.18 },
      { name: 'Mercury', startLon: 259.1 + pairSeed * 0.08, rate: 1.25 },
      { name: 'Venus', startLon: 224.6 + pairSeed * 0.07, rate: 1.12 },
      { name: 'Mars', startLon: 158.3 + pairSeed * 0.04, rate: 0.42 },
    ];

    return bodies.map((b) => {
      const shiftedLon = b.startLon + dayOffset * b.rate;
      const deltaDeg = (dayOffset * b.rate).toFixed(1);
      return {
        body: b.name,
        lon: formatDegInSign(shiftedLon),
        motion: dayOffset === 0 ? 'Day 1' : `+${deltaDeg} deg`,
        house: `${focus} ${transitPulse}%`,
      };
    });
  }, [dayOffset, primarySign, targetSign, focus, transitPulse]);

  return (
    <div className="relative min-h-screen text-slate-100 bg-midnight-950 overflow-x-hidden pb-14">
      <StarryBackground />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[360px] bg-champagne-400/[0.04] rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        {/* Top bar */}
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

        {/* Compact Hero */}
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

        {/* Controls + Telemetry Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Mode Switcher, Inputs & 7-Day Calendar */}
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
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                  Your Sign
                </label>
                <select
                  value={primarySign}
                  onChange={(e) => setPrimarySign(e.target.value as ZodiacSign)}
                  className="w-full rounded-xl bg-midnight-950/80 border border-white/[0.12] px-3 py-2 text-sm text-champagne-50 focus:outline-none focus:border-champagne-400/50"
                >
                  {SIGNS.map((s) => (
                    <option key={s} value={s}>
                      {s} ({SIGN_META[s].element})
                    </option>
                  ))}
                </select>
              </div>

              {mode === 'pair' ? (
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                    Partner / Second Sign
                  </label>
                  <select
                    value={partnerSign}
                    onChange={(e) => setPartnerSign(e.target.value as ZodiacSign)}
                    className="w-full rounded-xl bg-midnight-950/80 border border-white/[0.12] px-3 py-2 text-sm text-champagne-50 focus:outline-none focus:border-champagne-400/50"
                  >
                    {SIGNS.map((s) => (
                      <option key={s} value={s}>
                        {s} ({SIGN_META[s].element})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                    Calculated Best Match
                  </label>
                  <div className="w-full rounded-xl bg-champagne-400/[0.08] border border-champagne-400/25 px-3 py-2 text-sm font-medium text-champagne-200">
                    {targetSign} ({SIGN_META[targetSign].element}, {SIGN_META[targetSign].modality})
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                  Your Birth Date (Optional)
                </label>
                <input
                  type="date"
                  value={primaryBirthDate}
                  onChange={(e) => setPrimaryBirthDate(e.target.value)}
                  className="w-full rounded-xl bg-midnight-950/80 border border-white/[0.12] px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-champagne-400/50"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                  {mode === 'pair' ? 'Partner Birth Date (Optional)' : 'Focus Dimension'}
                </label>
                {mode === 'pair' ? (
                  <input
                    type="date"
                    value={partnerBirthDate}
                    onChange={(e) => setPartnerBirthDate(e.target.value)}
                    className="w-full rounded-xl bg-midnight-950/80 border border-white/[0.12] px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-champagne-400/50"
                  />
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { key: 'Chemistry', label: 'Chemistry' },
                        { key: 'Communication', label: 'Chat' },
                        { key: 'Long-Term', label: 'Long-Term' },
                      ] as { key: FocusArea; label: string }[]
                    ).map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setFocus(item.key)}
                        className={`min-w-0 py-2 px-2 rounded-lg text-xs font-medium border transition-all ${
                          focus === item.key
                            ? 'bg-champagne-400/15 border-champagne-400/40 text-champagne-100'
                            : 'bg-white/[0.02] border-white/[0.08] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {mode === 'pair' && (
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                  Focus Area
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: 'Chemistry', label: 'Chemistry' },
                      { key: 'Communication', label: 'Chat' },
                      { key: 'Long-Term', label: 'Long-Term' },
                    ] as { key: FocusArea; label: string }[]
                  ).map((item) => (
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
            )}

            {/* 7-Day Transit Calendar */}
            <div className="pt-2 border-t border-white/[0.07] space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 text-slate-400 uppercase tracking-wider">
                  <Calendar className="w-3.5 h-3.5 text-champagne-300" />
                  7-Day Calendar
                </span>
                <span className="text-champagne-300">
                  {targetDateLabel} (Day {dayOffset + 1}/7)
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarDays.map((d) => {
                  const isSelected = d.offset === dayOffset;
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

          {/* Right: Harmonic Wave Telemetry + Planetary Table */}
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

            <div className="rounded-xl bg-midnight-950/75 border border-white/[0.08] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-champagne-200">
                  {primarySign} ({SIGN_META[primarySign].ruler}) + {targetSign} ({SIGN_META[targetSign].ruler})
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Activity className="w-3.5 h-3.5" />
                  {transitPulse}%
                </span>
              </div>

              <svg viewBox="0 0 320 120" className="w-full h-24 overflow-visible">
                <defs>
                  <linearGradient id="primaryWaveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#c4a374" stopOpacity="0.35" />
                    <stop offset="50%" stopColor="#f5ede0" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.85" />
                  </linearGradient>
                </defs>
                <line
                  x1="0"
                  y1="60"
                  x2="320"
                  y2="60"
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray="4 4"
                />
                <path
                  d={harmonicPath}
                  fill="none"
                  stroke="rgba(196,163,116,0.35)"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                />
                <path
                  d={wavePath}
                  fill="none"
                  stroke="url(#primaryWaveGrad)"
                  strokeWidth="2.5"
                />
                <circle
                  cx={((dayOffset / 6) * 280 + 20).toFixed(1)}
                  cy="60"
                  r={4 + (transitPulse / 100) * 5}
                  fill="#f5ede0"
                  opacity="0.9"
                />
              </svg>

              <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-2 py-1">
                  <span className="block text-[10px] text-slate-400">Resonance</span>
                  <span className="text-champagne-200">{compatibilityScore}%</span>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-2 py-1">
                  <span className="block text-[10px] text-slate-400">Signal</span>
                  <span className="text-champagne-200">{aspectInfo.tension}</span>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-2 py-1">
                  <span className="block text-[10px] text-slate-400">Day Pulse</span>
                  <span className="text-amber-300">{transitPulse}%</span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400 font-mono">
                    <th className="py-1 pr-2">Body</th>
                    <th className="py-1 px-2">Sky Pos.</th>
                    <th className="py-1 px-2">Shift</th>
                    <th className="py-1 pl-2">Pulse</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-slate-200">
                  {telemetry.map((row) => (
                    <tr key={row.body}>
                      <td className="py-1 pr-2 font-medium text-champagne-100">{row.body}</td>
                      <td className="py-1 px-2 font-mono">{row.lon}</td>
                      <td className="py-1 px-2 text-champagne-300/90 font-mono">{row.motion}</td>
                      <td className="py-1 pl-2 text-slate-300">{row.house}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Teaser + Gate / Unlocked Breakdown */}
        <section className="rounded-2xl border border-champagne-400/20 bg-gradient-to-br from-midnight-800/90 to-midnight-900/90 backdrop-blur-xl p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-champagne-300">
                <Heart className="w-3.5 h-3.5" />
                {aspectInfo.tension} Hook
              </div>
              <h3 className="text-xl sm:text-2xl font-serif text-champagne-50">
                {primarySign} and {targetSign}: {focus} Snapshot
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">{narrative.teaser}</p>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg text-xs font-mono bg-champagne-400/10 border border-champagne-400/25 text-champagne-200">
                {aspectInfo.angleDelta} deg
              </span>
              <span className="px-2.5 py-1 rounded-lg text-xs font-mono bg-white/[0.04] border border-white/[0.1] text-slate-300">
                {aspectInfo.tension}
              </span>
            </div>
          </div>

          {!isUnlocked ? (
            <div className="rounded-xl border border-champagne-400/25 bg-midnight-950/75 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-champagne-300 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-champagne-50">
                    Full Strengths, Blind Spots and Timing Locked
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Open the payment options to see your full breakdown and membership details.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPaywallOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-champagne-300 to-champagne-400 text-midnight-950 text-xs font-semibold hover:from-champagne-200 hover:to-champagne-300 transition-all flex-shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                What does this mean?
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
        readingToken={`compat_${primarySign.toLowerCase()}_${targetSign.toLowerCase()}_${dayOffset}d`}
      />
    </div>
  );
}
