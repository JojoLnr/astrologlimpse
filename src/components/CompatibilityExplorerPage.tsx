import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Compass,
  Heart,
  Loader2,
  Lock,
  Orbit,
  Send,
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
    blindSpots = `The catch with a Trine (120 deg) is not conflict, it is coasting. With little natural friction, both sides can avoid tough ${focusLower} conversations or assume the other person feels the same way without checking in.`;
  } else if (aspect.name.includes('Sextile')) {
    teaser = `${primary} (${m1.element}) and ${target} (${m2.element}) form a cooperative Sextile (60 deg). This angle sparks curiosity and momentum in ${focusLower}, with ${targetDateLabel} highlighting where small choices turn into bigger openings.`;
    strengths = `A Sextile rewards active engagement: ${m1.ruler} and ${m2.ruler} exchange ideas easily, keeping ${focusLower} playful, responsive, and adaptable when plans shift.`;
    blindSpots = `Unlike a square or opposition, a Sextile (60 deg) brings opportunity rather than tension. The blind spot is passive drift: if neither ${primary} nor ${target} initiates around ${targetDateLabel}, momentum fades.`;
  } else if (aspect.name.includes('Conjunction')) {
    teaser = `${primary} and ${target} fuse in a Conjunction (0 deg), amplifying ${m1.element} energy on both sides. By ${targetDateLabel}, ${focusLower} feels unmistakable, direct, and impossible to ignore.`;
    strengths = `Shared instincts and immediate recognition: both charts speak the same ${m1.element} language, making it easy to rally around the same priorities for ${focusLower}.`;
    blindSpots = `Too much of the same energy can turn into echo-chamber blind spots. Watch for overlapping stubbornness or mirroring each other's stress instead of balancing it.`;
  } else if (aspect.name.includes('Opposition')) {
    teaser = `${primary} (${m1.element}) and ${target} (${m2.element}) sit across the wheel in an Opposition (180 deg). Strong magnetic pull meets real perspective differences, especially in ${focusLower} around ${targetDateLabel}.`;
    strengths = `Complementary balance: what ${primary} overlooks, ${target} naturally sees. When handled consciously, this polarity creates lasting growth and undeniable chemistry.`;
    blindSpots = `Active push-pull friction: under an Opposition (180 deg), one person can feel like the accelerator while the other hits the brakes. Name boundaries clearly before resentment builds.`;
  } else if (aspect.name.includes('Square')) {
    teaser = `${primary} (${m1.element}) and ${target} (${m2.element}) lock into a Square (90 deg), driving high-energy friction and fast growth. Around ${targetDateLabel}, ${focusLower} highlights where pace and priorities collide.`;
    strengths = `Zero boredom and strong catalyst energy. Squares push both signs out of comfort zones and sharpen clarity on what actually matters in ${focusLower}.`;
    blindSpots = `High-friction escalation: ${m1.modality} and ${m2.modality} instincts can clash head-on during stressful moments. Pause before reacting so momentum builds the bond instead of wearing it down.`;
  } else {
    teaser = `${primary} (${m1.element}) and ${target} (${m2.element}) connect via a Quincunx (150 deg), an intriguing off-axis angle that requires creative adjustment in ${focusLower} near ${targetDateLabel}.`;
    strengths = `Because you do not default to the same script, staying curious keeps ${focusLower} fresh and teaches both charts unexpected perspective.`;
    blindSpots = `Subtle misalignment: expectations can miss each other by a few degrees. Frequent, plain-language check-ins prevent small misunderstandings from stacking up.`;
  }

  const windowPhrase = dayOffset === 0 ? 'today' : `on day +${dayOffset} (${targetDateLabel})`;
  timing =
    focus === 'Chemistry'
      ? `Momentum builds ${windowPhrase}: lead with direct, light-touch initiative rather than over-scripting the moment.`
      : focus === 'Communication'
        ? `Key window ${windowPhrase}: keep messages concise and verify intent once, as Mercury's pace favors clarity over assumption.`
        : `Long-view signal ${windowPhrase}: test practical follow-through on one small shared commitment before making bigger promises.`;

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
  const [astrologerQuestion, setAstrologerQuestion] = useState('');
  const [handoffStatus, setHandoffStatus] = useState<'idle' | 'submitting' | 'sent' | 'error'>('idle');
  const [handoffMessage, setHandoffMessage] = useState('');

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
    return Array.from({ length: 30 }, (_, idx) => {
      const dateObj = new Date(now + idx * 24 * 60 * 60 * 1000);
      const iso = dateObj.toISOString().slice(0, 10);
      const dayNum = dateObj.getUTCDate();
      const shortWeekday = dateObj.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
      const rawPulse =
        compatibilityScore +
        Math.sin((idx + SIGN_META[primarySign].index) * 0.65) * 18 +
        Math.cos((idx - SIGN_META[targetSign].index) * 0.4) * 10;
      const intensity = Math.max(25, Math.min(99, Math.round(rawPulse)));
      const isSurgeDay = intensity >= 82 || idx % 7 === 0;
      return { offset: idx, iso, dayNum, shortWeekday, intensity, isSurgeDay };
    });
  }, [compatibilityScore, primarySign, targetSign]);

  const activeDay = calendarDays[dayOffset] ?? calendarDays[0];
  const targetDateLabel = activeDay.iso;
  const transitPulse = activeDay.intensity;

  const narrative = useMemo(
    () => buildNarrative(primarySign, targetSign, focus, aspectInfo, targetDateLabel, dayOffset),
    [primarySign, targetSign, focus, aspectInfo, targetDateLabel, dayOffset],
  );

  const wavePath = useMemo(() => {
    const f1 = SIGN_META[primarySign].freq;
    const f2 = SIGN_META[targetSign].freq;
    const phase = dayOffset * 0.35;
    const points: string[] = [];
    for (let x = 0; x <= 320; x += 5) {
      const t = (x / 320) * Math.PI * 4;
      const amp = 14 + (transitPulse / 100) * 24;
      const y =
        64 +
        Math.sin(t * (f1 * 0.6) + phase) * (amp * 0.65) +
        Math.cos(t * (f2 * 0.5) - phase * 1.2) * (amp * 0.35);
      points.push(`${x === 0 ? 'M' : 'L'} ${x} ${y.toFixed(1)}`);
    }
    return points.join(' ');
  }, [primarySign, targetSign, dayOffset, transitPulse]);

  const harmonicPath = useMemo(() => {
    const f1 = SIGN_META[primarySign].freq;
    const phase = dayOffset * 0.55;
    const points: string[] = [];
    for (let x = 0; x <= 320; x += 5) {
      const t = (x / 320) * Math.PI * 4;
      const amp = 10 + ((100 - transitPulse) / 100) * 18;
      const y = 64 + Math.cos(t * (f1 * 0.85) - phase) * amp;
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

    return bodies.map((b, idx) => {
      const shiftedLon = b.startLon + dayOffset * b.rate;
      const deltaDeg = (dayOffset * b.rate).toFixed(1);
      const motionLabel =
        b.name === 'Mars' && dayOffset > 8
          ? `Retrograde watch (${deltaDeg} deg)`
          : dayOffset === 0
            ? 'Day 1 baseline'
            : `+${deltaDeg} deg shift`;

      const pulseSignal =
        b.name === 'Moon'
          ? `Arc ${((dayOffset * 13.18) % 360).toFixed(0)} deg`
          : b.name === 'Venus'
            ? `${focus} surge ${transitPulse}%`
            : `${SIGN_META[primarySign].ruler} / ${SIGN_META[targetSign].ruler} vector #${idx + 1}`;

      return {
        body: b.name,
        lon: formatDegInSign(shiftedLon),
        motion: motionLabel,
        house: pulseSignal,
      };
    });
  }, [dayOffset, primarySign, targetSign, focus, transitPulse]);

  const handleAstrologerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isUnlocked) {
      setPaywallOpen(true);
      return;
    }

    if (!astrologerQuestion.trim()) {
      setHandoffStatus('error');
      setHandoffMessage('Please enter a question for the astrologer before sending.');
      return;
    }

    setHandoffStatus('submitting');
    setHandoffMessage('');

    window.setTimeout(() => {
      setHandoffStatus('sent');
      setHandoffMessage(
        `Sent ${primarySign} vs. ${targetSign} (${aspectInfo.name}, ${targetDateLabel}) to your astrologer queue.`,
      );
      setAstrologerQuestion('');
    }, 350);
  };

  return (
    <div className="relative min-h-screen text-slate-100 bg-midnight-950 overflow-hidden pb-20">
      <StarryBackground />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[420px] bg-champagne-400/[0.04] rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-8">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-5">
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
              <span className="text-xs text-slate-400 hidden sm:inline">
                Guest preview active
              </span>
            )}
            <button
              type="button"
              onClick={onNavigateDashboard}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-champagne-200 hover:border-champagne-400/35 transition-all"
            >
              <Compass className="w-3.5 h-3.5 text-champagne-300" />
              Dashboard
            </button>
          </div>
        </header>

        {/* Hero */}
        <section className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-champagne-400/[0.08] border border-champagne-400/20">
            <Orbit className="w-3.5 h-3.5 text-champagne-300" />
            <span className="text-xs font-mono uppercase tracking-[0.2em] text-champagne-200">
              Compatibility and Sky Explorer
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-serif font-light text-champagne-50 tracking-tight">
            Synastry and Transit Telemetry Instrument
          </h1>
          <p className="text-slate-400 text-sm sm:text-base font-light">
            Compare two signs, compute a best-match sign, and scan a 30-day transit calendar.
          </p>
        </section>

        {/* Controls + Telemetry Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Mode Switcher, Inputs & 30-Day Calendar */}
          <div className="lg:col-span-6 rounded-2xl border border-white/[0.09] bg-gradient-to-br from-midnight-800/80 to-midnight-900/80 backdrop-blur-xl p-6 space-y-5">
            <div className="flex rounded-xl bg-white/[0.03] border border-white/[0.08] p-1">
              <button
                type="button"
                onClick={() => setMode('pair')}
                className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-medium truncate transition-all ${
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
                className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-medium truncate transition-all ${
                  mode === 'best_match'
                    ? 'bg-champagne-300 text-midnight-950 font-semibold'
                    : 'text-slate-300 hover:text-champagne-100'
                }`}
              >
                Best-Match Sign
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                  Your Sign
                </label>
                <select
                  value={primarySign}
                  onChange={(e) => setPrimarySign(e.target.value as ZodiacSign)}
                  className="w-full rounded-xl bg-midnight-950/80 border border-white/[0.12] px-3.5 py-2.5 text-sm text-champagne-50 focus:outline-none focus:border-champagne-400/50"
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
                  <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                    Partner / Second Sign
                  </label>
                  <select
                    value={partnerSign}
                    onChange={(e) => setPartnerSign(e.target.value as ZodiacSign)}
                    className="w-full rounded-xl bg-midnight-950/80 border border-white/[0.12] px-3.5 py-2.5 text-sm text-champagne-50 focus:outline-none focus:border-champagne-400/50"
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
                  <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                    Calculated Best Match
                  </label>
                  <div className="w-full rounded-xl bg-champagne-400/[0.08] border border-champagne-400/25 px-3.5 py-2.5 text-sm font-medium text-champagne-200 truncate">
                    {targetSign} ({SIGN_META[targetSign].element}, {SIGN_META[targetSign].modality})
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                  Your Birth Date (Optional)
                </label>
                <input
                  type="date"
                  value={primaryBirthDate}
                  onChange={(e) => setPrimaryBirthDate(e.target.value)}
                  className="w-full rounded-xl bg-midnight-950/80 border border-white/[0.12] px-3.5 py-2 text-sm text-slate-200 focus:outline-none focus:border-champagne-400/50"
                />
              </div>
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                  {mode === 'pair' ? 'Partner Birth Date (Optional)' : 'Focus Dimension'}
                </label>
                {mode === 'pair' ? (
                  <input
                    type="date"
                    value={partnerBirthDate}
                    onChange={(e) => setPartnerBirthDate(e.target.value)}
                    className="w-full rounded-xl bg-midnight-950/80 border border-white/[0.12] px-3.5 py-2 text-sm text-slate-200 focus:outline-none focus:border-champagne-400/50"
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
                        className={`min-w-0 py-2 px-2 rounded-lg text-xs font-medium truncate border transition-all ${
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
                <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1.5">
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
                      className={`min-w-0 py-2 px-3 rounded-xl text-xs font-medium truncate border transition-all ${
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

            {/* 30-Day Transit Calendar */}
            <div className="pt-2 border-t border-white/[0.07] space-y-2.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 text-slate-400 uppercase tracking-wider">
                  <Calendar className="w-3.5 h-3.5 text-champagne-300" />
                  30-Day Transit Calendar
                </span>
                <span className="text-champagne-300">
                  {targetDateLabel} (Day {dayOffset + 1}/30)
                </span>
              </div>

              <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
                {calendarDays.map((d) => {
                  const isSelected = d.offset === dayOffset;
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => setDayOffset(d.offset)}
                      title={`${d.iso} (${d.shortWeekday}) - Pulse ${d.intensity}%`}
                      className={`relative py-1.5 px-1 rounded-lg border text-center transition-all ${
                        isSelected
                          ? 'bg-champagne-300 text-midnight-950 border-champagne-200 font-semibold shadow-sm'
                          : d.isSurgeDay
                            ? 'bg-champagne-400/10 border-champagne-400/30 text-champagne-100 hover:border-champagne-300/60'
                            : 'bg-midnight-950/70 border-white/[0.08] text-slate-300 hover:border-white/[0.2]'
                      }`}
                    >
                      <span className="block text-[9px] font-mono opacity-75 leading-none">
                        {d.shortWeekday}
                      </span>
                      <span className="block text-xs font-mono leading-tight mt-0.5">
                        {d.dayNum}
                      </span>
                      {d.isSurgeDay && !isSelected && (
                        <span className="block w-1 h-1 rounded-full bg-amber-300 mx-auto mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400">
                Highlighted dots mark high-shift or weekly inflection days across the next 30 days.
              </p>
            </div>
          </div>

          {/* Right: Harmonic Wave Telemetry + Planetary Table */}
          <div className="lg:col-span-6 rounded-2xl border border-white/[0.09] bg-gradient-to-br from-midnight-800/80 to-midnight-900/80 backdrop-blur-xl p-6 flex flex-col justify-between space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-champagne-300">
                  Live Harmonic Telemetry: {targetDateLabel} (Day +{dayOffset})
                </p>
                <h2 className="text-xl font-serif text-champagne-50 mt-0.5">
                  {primarySign} vs. {targetSign}
                </h2>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-mono bg-champagne-400/10 border border-champagne-400/25 text-champagne-200 whitespace-nowrap">
                {aspectInfo.name}
              </span>
            </div>

            {/* Striking Harmonic Wave & Convergence Visualizer */}
            <div className="rounded-xl bg-midnight-950/75 border border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-champagne-200">
                  {primarySign} ({SIGN_META[primarySign].ruler}) + {targetSign} ({SIGN_META[targetSign].ruler}) Interference
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Activity className="w-3.5 h-3.5" />
                  Pulse {transitPulse}%
                </span>
              </div>

              <svg viewBox="0 0 320 128" className="w-full h-28 overflow-visible">
                <defs>
                  <linearGradient id="primaryWaveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#c4a374" stopOpacity="0.35" />
                    <stop offset="50%" stopColor="#f5ede0" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.85" />
                  </linearGradient>
                </defs>
                <line
                  x1="0"
                  y1="64"
                  x2="320"
                  y2="64"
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
                  cx={((dayOffset / 29) * 280 + 20).toFixed(1)}
                  cy="64"
                  r={4 + (transitPulse / 100) * 5}
                  fill="#f5ede0"
                  opacity="0.9"
                />
              </svg>

              <div className="grid grid-cols-3 gap-2 pt-1 text-xs font-mono">
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-2.5 py-1.5">
                  <span className="block text-[10px] text-slate-400">Resonance</span>
                  <span className="text-champagne-200">{compatibilityScore}%</span>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-2.5 py-1.5">
                  <span className="block text-[10px] text-slate-400">Signal Mode</span>
                  <span className="text-champagne-200">{aspectInfo.tension}</span>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-2.5 py-1.5">
                  <span className="block text-[10px] text-slate-400">Day Pulse</span>
                  <span className="text-amber-300">{transitPulse}%</span>
                </div>
              </div>
            </div>

            {/* Active Planets Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400 font-mono">
                    <th className="py-1.5 pr-2">Body</th>
                    <th className="py-1.5 px-2">Sky Pos.</th>
                    <th className="py-1.5 px-2">Shift</th>
                    <th className="py-1.5 pl-2">Transit Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-slate-200">
                  {telemetry.map((row) => (
                    <tr key={row.body}>
                      <td className="py-1.5 pr-2 font-medium text-champagne-100">{row.body}</td>
                      <td className="py-1.5 px-2 font-mono">{row.lon}</td>
                      <td className="py-1.5 px-2 text-champagne-300/90 font-mono">{row.motion}</td>
                      <td className="py-1.5 pl-2 text-slate-300">{row.house}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Teaser + Paywall Gate / Unlocked Breakdown */}
        <section className="rounded-2xl border border-champagne-400/20 bg-gradient-to-br from-midnight-800/90 to-midnight-900/90 backdrop-blur-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-champagne-300">
                <Heart className="w-3.5 h-3.5" />
                Teaser and {aspectInfo.tension} Hook
              </div>
              <h3 className="text-2xl font-serif text-champagne-50">
                {primarySign} and {targetSign}: {focus} Snapshot
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">{narrative.teaser}</p>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-lg text-xs font-mono bg-champagne-400/10 border border-champagne-400/25 text-champagne-200">
                Angle: {aspectInfo.angleDelta} deg
              </span>
              <span className="px-3 py-1.5 rounded-lg text-xs font-mono bg-white/[0.04] border border-white/[0.1] text-slate-300">
                Signal: {aspectInfo.tension}
              </span>
            </div>
          </div>

          {!isUnlocked ? (
            <div className="rounded-xl border border-champagne-400/25 bg-midnight-950/75 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-champagne-300 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-champagne-50">
                    Full Synastry Strengths, Blind Spots and Timing Breakdown Locked
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    See what this alignment reveals about your connection, timing window, and next steps.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPaywallOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-champagne-300 to-champagne-400 text-midnight-950 text-xs font-semibold hover:from-champagne-200 hover:to-champagne-300 transition-all flex-shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Discover Full Reading
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="rounded-xl border border-white/[0.09] bg-white/[0.02] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono uppercase text-champagne-300">
                  <Unlock className="w-3.5 h-3.5" />
                  Core Strengths
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{narrative.strengths}</p>
              </div>

              <div className="rounded-xl border border-white/[0.09] bg-white/[0.02] p-4 space-y-2">
                <div className="text-xs font-mono uppercase text-champagne-300">
                  {aspectInfo.isHardAspect ? 'Friction and Watchouts' : 'Blind Spots to Watch'}
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{narrative.blindSpots}</p>
              </div>

              <div className="rounded-xl border border-white/[0.09] bg-white/[0.02] p-4 space-y-2">
                <div className="text-xs font-mono uppercase text-champagne-300">
                  Timing Window ({targetDateLabel})
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{narrative.timing}</p>
              </div>
            </div>
          )}
        </section>

        {/* Astrologer Handoff */}
        <section className="rounded-2xl border border-white/[0.09] bg-gradient-to-br from-midnight-800/75 to-midnight-900/75 backdrop-blur-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-serif text-champagne-50">Astrologer Handoff</h3>
              <p className="text-xs text-slate-400">
                Attach {primarySign} vs. {targetSign} ({aspectInfo.name}, window {targetDateLabel}) and
                ask a specific follow-up question.
              </p>
            </div>
            <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.1] text-champagne-200/90">
              {isUnlocked ? 'Included with access' : 'Locked until reading unlocked'}
            </span>
          </div>

          <form onSubmit={handleAstrologerSubmit} className="space-y-3">
            <textarea
              rows={3}
              disabled={!isUnlocked}
              value={astrologerQuestion}
              onChange={(e) => {
                setAstrologerQuestion(e.target.value);
                if (handoffStatus !== 'idle') setHandoffStatus('idle');
              }}
              placeholder={
                isUnlocked
                  ? 'What specific dynamic, date, or decision between these two charts do you want an astrologer to examine?'
                  : 'Unlock your reading first to send a custom question to an astrologer.'
              }
              className="w-full rounded-xl bg-midnight-950/80 border border-white/[0.12] p-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-champagne-400/50 disabled:opacity-50"
            />
            <div className="flex flex-wrap items-center justify-between gap-4">
              {isUnlocked && handoffStatus === 'sent' ? (
                <p className="inline-flex items-center gap-1.5 text-xs text-champagne-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {handoffMessage}
                </p>
              ) : isUnlocked && handoffStatus === 'error' ? (
                <p className="text-xs text-red-400">{handoffMessage}</p>
              ) : (
                <span className="text-xs text-slate-500">
                  {isUnlocked
                    ? 'Includes selected signs, birth dates (if entered), and transit date.'
                    : 'Unlock access to enable astrologer submission.'}
                </span>
              )}
              <button
                type="submit"
                disabled={isUnlocked && handoffStatus === 'submitting'}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.06] border border-champagne-400/30 text-xs font-medium text-champagne-100 hover:bg-white/[0.1] transition-all disabled:opacity-50"
              >
                {handoffStatus === 'submitting' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-champagne-300" />
                ) : isUnlocked ? (
                  <Send className="w-3.5 h-3.5 text-champagne-300" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-champagne-300" />
                )}
                {!isUnlocked
                  ? 'Unlock to Send'
                  : handoffStatus === 'submitting'
                    ? 'Sending...'
                    : 'Send to Astrologer'}
              </button>
            </div>
          </form>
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
