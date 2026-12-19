import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Heart,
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
    baseDegree: number;
  }
> = {
  Aries: { index: 0, element: 'Fire', modality: 'Cardinal', ruler: 'Mars', baseDegree: 12.4 },
  Taurus: { index: 1, element: 'Earth', modality: 'Fixed', ruler: 'Venus', baseDegree: 41.8 },
  Gemini: { index: 2, element: 'Air', modality: 'Mutable', ruler: 'Mercury', baseDegree: 73.2 },
  Cancer: { index: 3, element: 'Water', modality: 'Cardinal', ruler: 'Moon', baseDegree: 102.6 },
  Leo: { index: 4, element: 'Fire', modality: 'Fixed', ruler: 'Sun', baseDegree: 134.1 },
  Virgo: { index: 5, element: 'Earth', modality: 'Mutable', ruler: 'Mercury', baseDegree: 165.7 },
  Libra: { index: 6, element: 'Air', modality: 'Cardinal', ruler: 'Venus', baseDegree: 196.3 },
  Scorpio: { index: 7, element: 'Water', modality: 'Fixed', ruler: 'Pluto', baseDegree: 227.9 },
  Sagittarius: { index: 8, element: 'Fire', modality: 'Mutable', ruler: 'Jupiter', baseDegree: 258.5 },
  Capricorn: { index: 9, element: 'Earth', modality: 'Cardinal', ruler: 'Saturn', baseDegree: 288.2 },
  Aquarius: { index: 10, element: 'Air', modality: 'Fixed', ruler: 'Uranus', baseDegree: 317.6 },
  Pisces: { index: 11, element: 'Water', modality: 'Mutable', ruler: 'Neptune', baseDegree: 348.4 },
};

function getAspectBetween(a: ZodiacSign, b: ZodiacSign): {
  name: string;
  angleDelta: number;
  tension: 'Spark' | 'Friction' | 'Flow';
} {
  const idxA = SIGN_META[a].index;
  const idxB = SIGN_META[b].index;
  const rawSteps = Math.abs(idxA - idxB);
  const steps = Math.min(rawSteps, 12 - rawSteps);
  const angleDelta = steps * 30;

  if (steps === 0) return { name: 'Conjunction (0°)', angleDelta, tension: 'Spark' };
  if (steps === 4) return { name: 'Trine (120°)', angleDelta, tension: 'Flow' };
  if (steps === 2) return { name: 'Sextile (60°)', angleDelta, tension: 'Spark' };
  if (steps === 6) return { name: 'Opposition (180°)', angleDelta, tension: 'Friction' };
  if (steps === 3) return { name: 'Square (90°)', angleDelta, tension: 'Friction' };
  return { name: 'Quincunx / Semi-Sextile', angleDelta, tension: 'Spark' };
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
    if (m1.element === 'Fire' || m2.element === 'Fire' || m1.element === 'Water' || m2.element === 'Water') {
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
  return `${deg}° ${SIGNS[signIdx]}`;
}

export function CompatibilityExplorerPage({
  onNavigateHome,
  onNavigateDashboard,
}: CompatibilityExplorerPageProps) {
  const { user, profile } = useAuth();

  const [mode, setMode] = useState<ExplorerMode>('pair');
  const [primarySign, setPrimarySign] = useState<ZodiacSign>('Leo');
  const [partnerSign, setPartnerSign] = useState<ZodiacSign>('Aquarius');
  const [primaryBirthDate, setPrimaryBirthDate] = useState<string>('');
  const [partnerBirthDate, setPartnerBirthDate] = useState<string>('');
  const [focus, setFocus] = useState<FocusArea>('Chemistry');
  const [dayOffset, setDayOffset] = useState<number>(0);

  const [paywallOpen, setPaywallOpen] = useState(false);
  const [unlockedLocally, setUnlockedLocally] = useState(false);
  const [astrologerQuestion, setAstrologerQuestion] = useState('');
  const [astrologerSent, setAstrologerSent] = useState(false);

  const isUnlocked =
    unlockedLocally ||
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

  const targetDateLabel = useMemo(() => {
    const d = new Date(Date.now() + dayOffset * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  }, [dayOffset]);

  const telemetry = useMemo(() => {
    const sunLon = 267.4 + dayOffset * 1.01;
    const moonLon = 38.2 + dayOffset * 13.18;
    const mercuryLon = 259.1 + dayOffset * 1.25;
    const venusLon = 224.6 + dayOffset * 1.12;
    const marsLon = 158.3 + dayOffset * 0.42;

    return [
      { body: 'Sun', lon: formatDegInSign(sunLon), motion: 'Direct', house: '5th / 7th Link' },
      { body: 'Moon', lon: formatDegInSign(moonLon), motion: 'Fast Shift', house: '1st / 11th Link' },
      { body: 'Mercury', lon: formatDegInSign(mercuryLon), motion: 'Direct', house: '3rd / 9th Link' },
      { body: 'Venus', lon: formatDegInSign(venusLon), motion: 'Direct', house: '4th / 8th Link' },
      { body: 'Mars', lon: formatDegInSign(marsLon), motion: dayOffset > 8 ? 'Rx Watch' : 'Direct', house: '6th / 12th Link' },
    ];
  }, [dayOffset]);

  const handleAstrologerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!astrologerQuestion.trim()) return;
    setAstrologerSent(true);
    setAstrologerQuestion('');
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
              Compatibility &amp; Sky Explorer
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-serif font-light text-champagne-50 tracking-tight">
            Synastry &amp; Transit Telemetry Instrument
          </h1>
          <p className="text-slate-400 text-sm sm:text-base font-light">
            Compare two signs, compute a deterministic best-match sign, and scrub upcoming sky shifts.
          </p>
        </section>

        {/* Controls + Telemetry Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Mode Switcher & Inputs */}
          <div className="lg:col-span-6 rounded-2xl border border-white/[0.09] bg-gradient-to-br from-midnight-800/80 to-midnight-900/80 backdrop-blur-xl p-6 space-y-5">
            <div className="flex rounded-xl bg-white/[0.03] border border-white/[0.08] p-1">
              <button
                type="button"
                onClick={() => setMode('pair')}
                className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-medium transition-all ${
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
                className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-medium transition-all ${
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
                  <div className="w-full rounded-xl bg-champagne-400/[0.08] border border-champagne-400/25 px-3.5 py-2.5 text-sm font-medium text-champagne-200">
                    {targetSign} ({SIGN_META[targetSign].element} · {SIGN_META[targetSign].modality})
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
                    {(['Chemistry', 'Communication', 'Long-Term'] as FocusArea[]).map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setFocus(item)}
                        className={`py-2 px-2 rounded-lg text-xs border transition-all ${
                          focus === item
                            ? 'bg-champagne-400/15 border-champagne-400/40 text-champagne-100'
                            : 'bg-white/[0.02] border-white/[0.08] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {item}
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
                  {(['Chemistry', 'Communication', 'Long-Term'] as FocusArea[]).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setFocus(item)}
                      className={`py-2 px-3 rounded-xl text-xs border transition-all ${
                        focus === item
                          ? 'bg-champagne-400/15 border-champagne-400/40 text-champagne-100'
                          : 'bg-white/[0.02] border-white/[0.08] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Date / Window Scrubber */}
            <div className="pt-2 border-t border-white/[0.07] space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400 uppercase tracking-wider">Transit Window Scrubber</span>
                <span className="text-champagne-300">
                  {targetDateLabel} ({dayOffset === 0 ? 'Today' : `+${dayOffset}d`})
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={21}
                value={dayOffset}
                onChange={(e) => setDayOffset(Number(e.target.value))}
                className="w-full accent-amber-300 cursor-pointer"
              />
            </div>
          </div>

          {/* Right: Live Planetary & Chart Telemetry */}
          <div className="lg:col-span-6 rounded-2xl border border-white/[0.09] bg-gradient-to-br from-midnight-800/80 to-midnight-900/80 backdrop-blur-xl p-6 flex flex-col justify-between space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-champagne-300">
                  Live Chart Telemetry
                </p>
                <h2 className="text-xl font-serif text-champagne-50 mt-0.5">
                  {primarySign} × {targetSign}
                </h2>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-mono bg-champagne-400/10 border border-champagne-400/25 text-champagne-200">
                {aspectInfo.name}
              </span>
            </div>

            {/* Compact Wheel & Aspect Readout */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center rounded-xl bg-midnight-950/60 border border-white/[0.07] p-4">
              <svg viewBox="0 0 160 160" className="w-36 h-36 mx-auto">
                <circle
                  cx="80"
                  cy="80"
                  r="68"
                  fill="none"
                  stroke="rgba(212,184,150,0.22)"
                  strokeWidth="1.5"
                />
                <circle
                  cx="80"
                  cy="80"
                  r="44"
                  fill="none"
                  stroke="rgba(212,184,150,0.12)"
                  strokeDasharray="3 3"
                />
                <line
                  x1="80"
                  y1="12"
                  x2="80"
                  y2="148"
                  stroke="rgba(255,255,255,0.08)"
                />
                <line
                  x1="12"
                  y1="80"
                  x2="148"
                  y2="80"
                  stroke="rgba(255,255,255,0.08)"
                />
                {/* Primary node */}
                {(() => {
                  const radA = (SIGN_META[primarySign].baseDegree * Math.PI) / 180;
                  const radB = (SIGN_META[targetSign].baseDegree * Math.PI) / 180;
                  const x1 = 80 + 56 * Math.cos(radA);
                  const y1 = 80 + 56 * Math.sin(radA);
                  const x2 = 80 + 56 * Math.cos(radB);
                  const y2 = 80 + 56 * Math.sin(radB);
                  return (
                    <>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#d4b896"
                        strokeWidth="1.5"
                        strokeDasharray="2 2"
                      />
                      <circle cx={x1} cy={y1} r="5" fill="#f5ede0" />
                      <circle cx={x2} cy={y2} r="5" fill="#c4a374" />
                    </>
                  );
                })()}
              </svg>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-slate-300">
                  <span>Primary Ruler:</span>
                  <span className="font-mono text-champagne-200">{SIGN_META[primarySign].ruler}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Match Ruler:</span>
                  <span className="font-mono text-champagne-200">{SIGN_META[targetSign].ruler}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Primary Signal:</span>
                  <span className="font-mono text-champagne-200">{aspectInfo.tension}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Resonance Index:</span>
                  <span className="font-mono text-champagne-300">{compatibilityScore}%</span>
                </div>
              </div>
            </div>

            {/* Active Planets Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400 font-mono">
                    <th className="py-1.5 pr-2">Body</th>
                    <th className="py-1.5 px-2">Degree</th>
                    <th className="py-1.5 px-2">Motion</th>
                    <th className="py-1.5 pl-2">Axis Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-slate-200">
                  {telemetry.map((row) => (
                    <tr key={row.body}>
                      <td className="py-1.5 pr-2 font-medium text-champagne-100">{row.body}</td>
                      <td className="py-1.5 px-2 font-mono">{row.lon}</td>
                      <td className="py-1.5 px-2 text-slate-400">{row.motion}</td>
                      <td className="py-1.5 pl-2 text-slate-300">{row.house}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Teaser + Spark/Friction Hook + Paywall / Unlocked Breakdown */}
        <section className="rounded-2xl border border-champagne-400/20 bg-gradient-to-br from-midnight-800/90 to-midnight-900/90 backdrop-blur-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-champagne-300">
                <Heart className="w-3.5 h-3.5" />
                Teaser &amp; Spark / Friction Hook
              </div>
              <h3 className="text-2xl font-serif text-champagne-50">
                {primarySign} &amp; {targetSign} — {focus} Snapshot
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                {primarySign} ({SIGN_META[primarySign].element}) meets {targetSign} (
                {SIGN_META[targetSign].element}) under a {aspectInfo.name} dynamic. Spark builds
                around {SIGN_META[primarySign].ruler} and {SIGN_META[targetSign].ruler}, while
                timing shifts around {targetDateLabel} test how pace and expectations align.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-lg text-xs font-mono bg-champagne-400/10 border border-champagne-400/25 text-champagne-200">
                Spark: {aspectInfo.tension === 'Friction' ? 'High Contrast' : 'Immediate'}
              </span>
              <span className="px-3 py-1.5 rounded-lg text-xs font-mono bg-white/[0.04] border border-white/[0.1] text-slate-300">
                Friction: {aspectInfo.tension === 'Friction' ? 'Active Pace Gap' : 'Measured'}
              </span>
            </div>
          </div>

          {!isUnlocked ? (
            <div className="rounded-xl border border-white/[0.1] bg-midnight-950/70 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-champagne-300 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-champagne-50">
                    Full Synastry Strengths, Blind Spots &amp; Timing Breakdown Locked
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Unlock this compatibility breakdown for $4.99 one-time, or start a monthly subscription with a 7-day trial ($9.99/mo after) for weekly reports and daily horoscopes.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setPaywallOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-champagne-300 to-champagne-400 text-midnight-950 text-xs font-semibold hover:from-champagne-200 hover:to-champagne-300 transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Unlock Full Analysis
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="rounded-xl border border-white/[0.09] bg-white/[0.02] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono uppercase text-champagne-300">
                  <Unlock className="w-3.5 h-3.5" />
                  Core Strengths
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {primarySign} brings {SIGN_META[primarySign].modality} initiative while {targetSign}{' '}
                  anchors {focus.toLowerCase()} through {SIGN_META[targetSign].ruler} coordination.
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.09] bg-white/[0.02] p-4 space-y-2">
                <div className="text-xs font-mono uppercase text-champagne-300">
                  Blind Spots &amp; Friction
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Watch {aspectInfo.name} tension around decision speed and emotional reassurance—name
                  expectations early rather than assuming alignment.
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.09] bg-white/[0.02] p-4 space-y-2">
                <div className="text-xs font-mono uppercase text-champagne-300">
                  Timing Window ({targetDateLabel})
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Transit momentum over the next {Math.max(1, dayOffset || 7)} days favors clear
                  check-ins before outer-planet shifts peak.
                </p>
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
                Attach {primarySign} × {targetSign} ({aspectInfo.name}, window {targetDateLabel}) and
                ask a specific follow-up question.
              </p>
            </div>
            {!user && (
              <span className="text-xs text-champagne-300/90">
                Tip: Sign in on Dashboard to tie requests to your account.
              </span>
            )}
          </div>

          <form onSubmit={handleAstrologerSubmit} className="space-y-3">
            <textarea
              rows={3}
              value={astrologerQuestion}
              onChange={(e) => {
                setAstrologerQuestion(e.target.value);
                setAstrologerSent(false);
              }}
              placeholder="What specific dynamic, date, or decision between these two charts do you want an astrologer to examine?"
              className="w-full rounded-xl bg-midnight-950/80 border border-white/[0.12] p-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-champagne-400/50"
            />
            <div className="flex items-center justify-between gap-4">
              {astrologerSent ? (
                <p className="text-xs text-champagne-300">
                  Handoff note queued with {primarySign} × {targetSign} ({targetDateLabel}).
                </p>
              ) : (
                <span className="text-xs text-slate-500">
                  Includes selected signs, birth dates (if entered), and transit date.
                </span>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.06] border border-champagne-400/30 text-xs font-medium text-champagne-100 hover:bg-white/[0.1] transition-all"
              >
                <Send className="w-3.5 h-3.5 text-champagne-300" />
                Send to Astrologer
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
