import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { zodiacSigns } from '@/lib/zodiac';
import { ZodiacSymbol } from '@/components/ZodiacArt';
import { AccountSettings } from '@/components/AccountSettings';
import { PaywallModal } from '@/components/PaywallModal';
import { StarryBackground } from '@/components/StarryBackground';
import {
  Sparkles,
  Loader2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Compass,
  ArrowRight,
  Sun,
  Moon,
  Layers,
  Scale,
  ShieldCheck,
  FileText,
  Mail,
  BookOpen,
  Star,
  X,
} from 'lucide-react';

interface DashboardProps {
  onNavigateHome: () => void;
  onNavigateToReading?: (accessToken: string) => void;
}

interface UserReadingSummary {
  id: string;
  zodiac_sign: string;
  personal_focus?: string | null;
  status?: string | null;
  access_token?: string | null;
  created_at?: string | null;
}

type SlideFigureKind =
  | 'orbital_pace'
  | 'lunar_nodes'
  | 'transit_orbs'
  | 'house_axes'
  | 'lilith_drift';

interface ReportPreviewSlide {
  code: string;
  title: string;
  subtitle: string;
  figureKind: SlideFigureKind;
  figureTag: string;
  metrics: { label: string; value: string; pct: number; note?: string }[];
  insight: string;
  expectation: string;
}

const REPORT_PREVIEW_SLIDES: ReportPreviewSlide[] = [
  {
    code: '01 // SUN & ORBITAL PACE',
    title: 'Sun Sign Archetype & Daily Speed',
    subtitle: 'How elemental temperament and orbital velocity set your baseline rhythm',
    figureKind: 'orbital_pace',
    figureTag: 'DEGREE VELOCITY (°/DAY)',
    metrics: [
      { label: 'Mercury', value: '1.46°/d', pct: 78, note: 'Fast shift' },
      { label: 'Sun', value: '1.01°/d', pct: 54, note: 'Solar baseline' },
      { label: 'Venus', value: '0.57°/d', pct: 31, note: 'Steady value' },
      { label: 'Mars', value: '0.37°/d', pct: 20, note: 'Measured drive' },
    ],
    insight:
      'Astrologers track daily angular motion (°/day) to separate fast conversational shifts from steadier personal values. Pairing sign element with planetary speed shows whether today calls for quick outreach or deliberate follow-through.',
    expectation:
      'In your report, this section maps your sign’s core element, modality, and ruling planet speed so you know the natural tempo of your five-day window.',
  },
  {
    code: '02 // LUNAR & NODAL AXIS',
    title: '27.3-Day Lunar Tide & Nodal Direction',
    subtitle: 'Distinguishing short-term emotional waves from longer-term growth',
    figureKind: 'lunar_nodes',
    figureTag: 'TIDE & NODAL POLARITY',
    metrics: [
      { label: '27.3d Lunar Tide', value: '+14.2° N', pct: 82, note: 'Emotional crest' },
      { label: 'North Node Pull', value: 'House 11', pct: 67, note: 'Forward growth' },
      { label: 'South Node Pull', value: 'House 5', pct: 43, note: 'Familiar habit' },
    ],
    insight:
      'Lunar declination oscillates north and south across a 27.3-day cycle, while the Lunar Nodes mark longer-term directional pull. Looking at both together helps separate fleeting mood spikes from deeper life lessons.',
    expectation:
      'You get a clear visual read of emotional sensitivity alongside the nodal polarity shaping what deserves sustained energy versus what to release.',
  },
  {
    code: '03 // HOUSES & 5-DAY TRANSIT',
    title: 'Whole-Sign Sectors & Transit Progression',
    subtitle: 'Where active transits land across the 12 houses over five days',
    figureKind: 'transit_orbs',
    figureTag: 'ORB TIGHTENING (DAY 1 -> DAY 5)',
    metrics: [
      { label: 'Day 1', value: '5°42\' orb', pct: 28, note: 'Opening signal' },
      { label: 'Day 3', value: '4°18\' orb', pct: 62, note: 'Peak focus' },
      { label: 'Day 5', value: '2°54\' orb', pct: 91, note: 'Exact lock-in' },
    ],
    insight:
      'Whole-Sign houses divide the chart into twelve clean life arenas while aspect orbs measure how closely a transit’s timing window is tightening. Narrowing orbs signal moments where focus and conversations carry extra weight.',
    expectation:
      'Each five-day chart tracks degree and orb movement day by day so you can spot active windows for outreach, focused work, or quiet pacing.',
  },
  {
    code: '04 // CAREER & PARTNERSHIP AXES',
    title: '10th & 7th House Structural Balance',
    subtitle: 'Public standing, shared commitments, and relational accountability',
    figureKind: 'house_axes',
    figureTag: 'AXIS TENSION & WEIGHT',
    metrics: [
      { label: '10th House (Career)', value: '74% weight', pct: 74, note: 'Visible role' },
      { label: '7th House (Bond)', value: '88% weight', pct: 88, note: 'Mutual terms' },
      { label: 'Axis Opposition', value: '178°40\'', pct: 60, note: 'Balance check' },
    ],
    insight:
      'Career ambitions and one-on-one partnerships test different muscles: outward visibility and reputation versus reciprocity and clear boundaries. Viewing these axes analytically reveals where expectations need sober alignment.',
    expectation:
      'Your edition breaks down house cusps, rulers, and active tensions so you can weigh commitments calmly rather than reacting to pressure.',
  },
  {
    code: '05 // LILITH & SYNTHESIZED VERDICT',
    title: 'Raw Boundaries & Direct Answer',
    subtitle: 'Unfiltered signals and a grounded verdict tied to your question',
    figureKind: 'lilith_drift',
    figureTag: 'BOUNDARY & 5-DAY DRIFT',
    metrics: [
      { label: 'Lilith Boundary', value: 'High clarity', pct: 89, note: 'Non-negotiable' },
      { label: '5-Day Drift', value: '3°12\' shift', pct: 52, note: 'Gradual arc' },
      { label: 'Verdict Alignment', value: 'Actionable', pct: 81, note: 'Direct answer' },
    ],
    insight:
      'Black Moon Lilith highlights raw instincts and non-negotiable boundaries where comfort cannot come at the cost of self-respect. Combined with active transits, it anchors the synthesized answer to your personal inquiry.',
    expectation:
      'The final pages bring every chart signal together into a direct answer, supporting signals, timing cautions, and a practical five-day action step.',
  },
];

const READER_REVIEWS = [
  {
    author: 'Sarah M.',
    sign: 'Capricorn',
    quote:
      'I finally understood why my career felt stalled. Seeing the timing window instead of vague personality filler made it practical right away.',
  },
  {
    author: 'Marcus V.',
    sign: 'Scorpio',
    quote:
      'The way it separated longer-term pressure from short-term emotional noise gave me a calmer read on a tough relationship crossroads.',
  },
  {
    author: 'Priya D.',
    sign: 'Libra',
    quote:
      'Clear structure, no fluff. Having a direct answer tied to my actual question—plus the timing notes—made the report easy to return to.',
  },
];

const WHAT_YOU_GET_TODAY = [
  {
    icon: FileText,
    title: 'Personal Inquiry Cover & Calibration',
    description:
      'Frames your exact question alongside your zodiac sign and five-day telemetry horizon.',
  },
  {
    icon: Sun,
    title: 'Sun Sign Archetype & Orbital Speeds',
    description:
      'Elemental temperament, ruling planet motion, and daily degree-per-day pacing charts.',
  },
  {
    icon: Moon,
    title: '27.3-Day Lunar Tide & Nodal Axis',
    description:
      'Tracks lunar oscillation and North/South Node house dynamics across emotional and long-term arcs.',
  },
  {
    icon: Layers,
    title: 'Whole-Sign Houses & 5-Day Transits',
    description:
      'Maps active house sectors and five-day transit degree/orb shifts so timing windows stay concrete.',
  },
  {
    icon: Scale,
    title: '10th & 7th House Dynamics',
    description:
      'Examines career standing, partnership polarity, and outer-planet influences with practical clarity.',
  },
  {
    icon: ShieldCheck,
    title: 'Boundaries & Synthesized Verdict',
    description:
      'Pairs boundary signals and five-day drift with a direct answer, cautions, and next-step guidance.',
  },
];

const trackLeadConversion = () => {
  if (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag === 'function'
  ) {
    (window as unknown as { gtag: (...args: unknown[]) => void }).gtag('event', 'conversion', {
      send_to: 'AW-718364257/20VjCLvyo5sdEOG8xdYC',
    });
  }
};

function SlideTelemetryFigure({ slide }: { slide: ReportPreviewSlide }) {
  if (slide.figureKind === 'lunar_nodes') {
    return (
      <div className="rounded-2xl bg-black/50 border border-champagne-400/20 p-5 space-y-4">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>{slide.figureTag}</span>
          <span className="text-champagne-200">27.3d Cycle</span>
        </div>

        {/* Wave curve visual */}
        <svg viewBox="0 0 280 68" className="w-full h-16 overflow-visible">
          <line x1="0" y1="34" x2="280" y2="34" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
          <path
            d="M 0 34 C 35 6, 70 6, 105 34 C 140 62, 175 62, 210 34 C 245 6, 265 14, 280 24"
            fill="none"
            stroke="rgba(229,190,123,0.85)"
            strokeWidth="2.2"
          />
          <circle cx="88" cy="14" r="4" fill="#f3d69d" />
          <circle cx="192" cy="54" r="4" fill="#93c5fd" />
        </svg>

        <div className="grid grid-cols-3 gap-2 text-center">
          {slide.metrics.map((m) => (
            <div key={m.label} className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-2.5">
              <p className="text-[10px] font-mono text-slate-400 truncate">{m.label}</p>
              <p className="text-xs font-mono text-champagne-200 mt-0.5">{m.value}</p>
              {m.note && <p className="text-[10px] text-slate-500 mt-0.5">{m.note}</p>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (slide.figureKind === 'transit_orbs') {
    return (
      <div className="rounded-2xl bg-black/50 border border-champagne-400/20 p-5 space-y-4">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>{slide.figureTag}</span>
          <span className="text-champagne-200">5-Day Window</span>
        </div>

        <div className="grid grid-cols-3 gap-3 items-end h-28 pt-3 px-2">
          {slide.metrics.map((m) => (
            <div key={m.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
              <span className="text-[11px] font-mono text-champagne-200">{m.value}</span>
              <div className="w-full rounded-t-lg bg-white/[0.05] border border-white/[0.08] flex items-end overflow-hidden h-16">
                <div
                  className="w-full rounded-t-md bg-gradient-to-t from-champagne-500/50 to-champagne-200 transition-all duration-300"
                  style={{ height: `${m.pct}%` }}
                />
              </div>
              <span className="text-[11px] font-mono text-slate-300">{m.label}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (slide.figureKind === 'house_axes') {
    return (
      <div className="rounded-2xl bg-black/50 border border-champagne-400/20 p-5 space-y-3.5">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>{slide.figureTag}</span>
          <span className="text-champagne-200">Whole-Sign Axis</span>
        </div>

        <div className="space-y-3">
          {slide.metrics.map((m, i) => (
            <div
              key={m.label}
              className="rounded-xl bg-white/[0.025] border border-white/[0.06] p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-champagne-100">{m.label}</span>
                <span className="text-champagne-300">{m.value}</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    i === 0
                      ? 'bg-amber-300/80'
                      : i === 1
                        ? 'bg-champagne-300'
                        : 'bg-sky-300/75'
                  }`}
                  style={{ width: `${m.pct}%` }}
                />
              </div>
              {m.note && <p className="text-[11px] text-slate-400">{m.note}</p>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (slide.figureKind === 'lilith_drift') {
    return (
      <div className="rounded-2xl bg-black/50 border border-champagne-400/20 p-5 space-y-3.5">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>{slide.figureTag}</span>
          <span className="text-champagne-200">Synthesis</span>
        </div>

        <div className="space-y-2.5">
          {slide.metrics.map((m) => (
            <div
              key={m.label}
              className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] border border-white/[0.06] px-3.5 py-2.5"
            >
              <div>
                <p className="text-xs font-mono text-champagne-100">{m.label}</p>
                {m.note && <p className="text-[11px] text-slate-400">{m.note}</p>}
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-champagne-400/10 border border-champagne-400/25 text-xs font-mono text-champagne-200 shrink-0">
                {m.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Default: orbital_pace
  return (
    <div className="rounded-2xl bg-black/50 border border-champagne-400/20 p-5 space-y-3.5">
      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
        <span>{slide.figureTag}</span>
        <span className="text-champagne-200">Daily Pace</span>
      </div>

      <div className="space-y-2.5">
        {slide.metrics.map((m) => (
          <div key={m.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-champagne-100">
                {m.label}
                {m.note ? <span className="text-slate-500 ml-2">· {m.note}</span> : null}
              </span>
              <span className="text-champagne-300">{m.value}</span>
            </div>
            <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-champagne-400/60 to-champagne-200"
                style={{ width: `${m.pct}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Dashboard({ onNavigateHome, onNavigateToReading }: DashboardProps) {
  const { user, profile, loading, refreshProfile, signInWithGoogle } = useAuth();
  const [selectedSign, setSelectedSign] = useState<string>('');
  const [personalFocus, setPersonalFocus] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedToken, setSubmittedToken] = useState<string | null>(null);
  const [latestReading, setLatestReading] = useState<UserReadingSummary | null>(null);
  const [hasExistingRequest, setHasExistingRequest] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [signDropdownOpen, setSignDropdownOpen] = useState(false);
  const [genError, setGenError] = useState('');
  const [authRedirecting, setAuthRedirecting] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const dailyReadingRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/dashboard') {
      if (window.location.hash && window.location.hash.includes('access_token')) {
        window.history.replaceState(null, '', '/dashboard');
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadLatestUserReading() {
      if (!user) {
        if (active) {
          setLatestReading(null);
          setHasExistingRequest(false);
        }
        return;
      }

      const { data: readingRow } = await supabase
        .from('user_readings')
        .select('id, zodiac_sign, personal_focus, status, access_token, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!active) return;

      if (readingRow) {
        setLatestReading(readingRow as UserReadingSummary);
        setHasExistingRequest(true);
        if (readingRow.zodiac_sign) {
          setSelectedSign(readingRow.zodiac_sign);
        }
        if (readingRow.access_token) {
          setSubmittedToken(readingRow.access_token);
        }
        return;
      }

      const { data: legacyRequest } = await supabase
        .from('reading_requests')
        .select('id, zodiac_sign, personal_focus, status, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (active && legacyRequest) {
        setLatestReading(legacyRequest as UserReadingSummary);
        setHasExistingRequest(true);
        if (legacyRequest.zodiac_sign) {
          setSelectedSign(legacyRequest.zodiac_sign);
        }
      }
    }

    void loadLatestUserReading();
    return () => {
      active = false;
    };
  }, [user]);

  const executeReadingSubmission = useCallback(
    async (signValue: string, focusValue: string) => {
      if (!user) return;
      setSubmitting(true);
      setGenError('');
      try {
        const generatedToken =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID().replace(/-/g, '')
            : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;

        const { data, error } = await supabase
          .from('user_readings')
          .insert({
            user_id: user.id,
            email: user.email,
            zodiac_sign: signValue,
            personal_focus: focusValue.trim(),
            status: 'pending',
            access_token: generatedToken,
          })
          .select('id, zodiac_sign, personal_focus, status, access_token, created_at')
          .single();

        if (error) {
          throw error;
        }

        const tokenToUse = data?.access_token || generatedToken;
        setLatestReading(data as UserReadingSummary);
        setHasExistingRequest(true);
        setSubmittedToken(tokenToUse);
        await refreshProfile();
      } catch (err) {
        setGenError(err instanceof Error ? err.message : 'Unable to submit your reading request.');
      } finally {
        setSubmitting(false);
      }
    },
    [user, refreshProfile],
  );

  useEffect(() => {
    if (!user || !profile) return;
    const pendingSign = sessionStorage.getItem('pending_reading_sign');
    const pendingFocus = sessionStorage.getItem('pending_reading_focus');
    if (pendingSign && pendingFocus) {
      sessionStorage.removeItem('pending_reading_sign');
      sessionStorage.removeItem('pending_reading_focus');
      setSelectedSign(pendingSign);
      setPersonalFocus(pendingFocus);
      void executeReadingSubmission(pendingSign, pendingFocus);
    }
  }, [user, profile, executeReadingSubmission]);

  const readingAlreadyRequested = Boolean(
    user && (hasExistingRequest || submittedToken || latestReading?.id),
  );
  const activeToken = submittedToken || latestReading?.access_token || null;

  const openReadingPage = (token: string | null) => {
    const clean = (token || '').trim();
    if (clean) {
      if (onNavigateToReading) {
        onNavigateToReading(clean);
        return;
      }
      if (typeof window !== 'undefined') {
        window.history.pushState(null, '', `/reading/${encodeURIComponent(clean)}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
      return;
    }
    dailyReadingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleExploreDailyReading = () => {
    dailyReadingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSignIn = async (savePendingRequest = false) => {
    setGenError('');
    setAuthRedirecting(true);
    if (savePendingRequest && selectedSign && personalFocus.trim()) {
      sessionStorage.setItem('pending_reading_sign', selectedSign);
      sessionStorage.setItem('pending_reading_focus', personalFocus.trim());
    }
    trackLeadConversion();
    const { error } = await signInWithGoogle();
    if (error) {
      setGenError(error);
      setAuthRedirecting(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenError('');

    if (!selectedSign) {
      setGenError('Please choose your zodiac sign first.');
      return;
    }

    if (!personalFocus.trim()) {
      setGenError('Please share what you would like us to look into.');
      return;
    }

    if (!user) {
      await handleSignIn(true);
      return;
    }

    await executeReadingSubmission(selectedSign, personalFocus);
  };

  const scrollToSlide = (index: number) => {
    const wrapped =
      ((index % REPORT_PREVIEW_SLIDES.length) + REPORT_PREVIEW_SLIDES.length) %
      REPORT_PREVIEW_SLIDES.length;
    setActiveSlide(wrapped);
    if (carouselRef.current) {
      const el = carouselRef.current;
      el.scrollTo({
        left: (el.scrollWidth / REPORT_PREVIEW_SLIDES.length) * wrapped,
        behavior: 'smooth',
      });
    }
  };

  const handleCarouselScroll = () => {
    if (!carouselRef.current) return;
    const el = carouselRef.current;
    const slideWidth = el.scrollWidth / REPORT_PREVIEW_SLIDES.length;
    if (slideWidth > 0) {
      const idx = Math.round(el.scrollLeft / slideWidth);
      if (idx !== activeSlide && idx >= 0 && idx < REPORT_PREVIEW_SLIDES.length) {
        setActiveSlide(idx);
      }
    }
  };

  const chosenSignObj = zodiacSigns.find(
    (z) => z.name.toLowerCase() === selectedSign.toLowerCase(),
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#04060b] text-slate-100 flex items-center justify-center relative overflow-hidden">
        <StarryBackground />
        <Loader2 className="w-8 h-8 animate-spin text-champagne-300 relative z-10" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#04060b] text-slate-100 selection:bg-champagne-400/20 overflow-x-hidden">
      <StarryBackground />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-14">
        {/* Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-champagne-300 hover:text-champagne-100 transition-colors"
          >
            <Compass className="w-4 h-4" />
            Astrologlimpse
          </button>

          <div className="flex items-center gap-3">
            {user ? (
              <>
                {profile?.subscription_status === 'none' && (
                  <button
                    type="button"
                    onClick={() => setShowPaywall(true)}
                    className="px-3.5 py-2 rounded-xl bg-champagne-400/15 border border-champagne-400/35 text-xs font-mono text-champagne-100 hover:bg-champagne-400/25 transition-all"
                  >
                    Daily Pass
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAccountModal((prev) => !prev)}
                  className="px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-mono text-slate-300 hover:bg-white/[0.08] transition-all"
                >
                  {showAccountModal ? 'Hide Account' : 'Account'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleSignIn(false)}
                disabled={authRedirecting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-champagne-400/15 border border-champagne-400/35 text-xs font-mono text-champagne-100 hover:bg-champagne-400/25 transition-all disabled:opacity-50"
              >
                {authRedirecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Sign In with Google
              </button>
            )}
          </div>
        </header>

        {showAccountModal && user && (
          <div className="relative rounded-2xl">
            <button
              type="button"
              onClick={() => setShowAccountModal(false)}
              aria-label="Close account settings"
              className="absolute top-5 right-5 z-10 p-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-slate-400 hover:text-champagne-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <AccountSettings />
          </div>
        )}

        {/* 1. Primary Focal Point: "On the Way" Card vs. Request Form */}
        {readingAlreadyRequested ? (
          <section className="rounded-3xl border border-champagne-400/30 bg-slate-900/75 backdrop-blur-xl p-6 sm:p-10 shadow-2xl space-y-6">
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-champagne-400/15 border border-champagne-400/35 text-[11px] font-mono uppercase tracking-widest text-champagne-200">
                <Mail className="w-3.5 h-3.5" />
                Reading On the Way
              </span>
              <h1 className="text-3xl sm:text-4xl font-serif font-light text-champagne-50">
                Your Reading Is on the Way
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                You should have received an email already, and your full report will be there soon. In the meantime, feel free to explore the daily reading if you want to.
              </p>
            </div>

            {latestReading?.personal_focus && (
              <div className="rounded-2xl bg-black/45 border border-white/[0.08] p-4 space-y-1">
                <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                  {latestReading.zodiac_sign ? `${latestReading.zodiac_sign} Request` : 'Your Request'}
                </p>
                <p className="text-sm text-slate-200">{latestReading.personal_focus}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={() => openReadingPage(activeToken)}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider transition-all duration-200 hover:-translate-y-0.5 hover:bg-champagne-300 hover:shadow-[0_10px_28px_rgba(229,190,123,0.28)] active:translate-y-0"
              >
                Open My Reading Page
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleExploreDailyReading}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white/[0.04] border border-champagne-400/30 text-xs font-mono uppercase tracking-wider text-champagne-100 hover:bg-champagne-400/15 transition-all"
              >
                <BookOpen className="w-4 h-4 text-champagne-300" />
                Explore Daily Reading
              </button>
            </div>
          </section>
        ) : (
          <section className="rounded-3xl border border-champagne-400/30 bg-slate-900/75 backdrop-blur-xl p-6 sm:p-10 shadow-2xl space-y-6">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-champagne-400/15 border border-champagne-400/35 text-[11px] font-mono uppercase tracking-widest text-champagne-200">
                <Sparkles className="w-3.5 h-3.5" />
                Personal Reading Request
              </span>
              <h1 className="text-3xl sm:text-4xl font-serif font-light text-champagne-50">
                Enter Your Question &amp; Sign Up for Your Reading
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                Choose your zodiac sign and share what is weighing on your mind. When you are ready, sign in with Google to submit your request and open your personal reading page.
              </p>
            </div>

            <form onSubmit={handleSubmitRequest} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Sign Dropdown */}
                <div className="relative sm:col-span-1">
                  <label className="block text-[11px] font-mono uppercase tracking-widest text-champagne-300 mb-2">
                    Zodiac Sign
                  </label>
                  <button
                    type="button"
                    onClick={() => setSignDropdownOpen((o) => !o)}
                    className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-black/50 border border-white/[0.1] text-sm font-serif text-champagne-50 hover:border-champagne-400/40 transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      {chosenSignObj ? (
                        <>
                          <ZodiacSymbol sign={chosenSignObj} className="w-4 h-4 text-champagne-300" />
                          {chosenSignObj.name}
                        </>
                      ) : (
                        <span className="text-slate-400">Select sign</span>
                      )}
                    </span>
                    <ChevronDown className="w-4 h-4 text-champagne-300" />
                  </button>

                  {signDropdownOpen && (
                    <div className="absolute z-20 mt-1.5 w-full max-h-60 overflow-y-auto rounded-xl bg-slate-950 border border-champagne-400/25 shadow-2xl py-1">
                      {zodiacSigns.map((sign) => (
                        <button
                          key={sign.name}
                          type="button"
                          onClick={() => {
                            setSelectedSign(sign.name);
                            setSignDropdownOpen(false);
                          }}
                          className="w-full flex items-center justify-between px-4 py-2 text-left text-sm font-serif text-slate-200 hover:bg-champagne-400/10 hover:text-champagne-100"
                        >
                          <span className="flex items-center gap-2.5">
                            <ZodiacSymbol sign={sign} className="w-4 h-4 text-champagne-300" />
                            {sign.name}
                          </span>
                          {selectedSign === sign.name && (
                            <Check className="w-4 h-4 text-champagne-300" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Personal Focus / Question */}
                <div className="sm:col-span-2">
                  <label
                    htmlFor="dashboard-personal-focus"
                    className="block text-[11px] font-mono uppercase tracking-widest text-champagne-300 mb-2"
                  >
                    Your Question or Situation
                  </label>
                  <textarea
                    id="dashboard-personal-focus"
                    rows={3}
                    value={personalFocus}
                    onChange={(e) => setPersonalFocus(e.target.value)}
                    placeholder="Tell us what you want us to examine, such as a relationship crossroads, career decision, or turning point..."
                    className="w-full rounded-xl bg-black/50 border border-white/[0.1] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-champagne-400/50 transition-colors"
                  />
                </div>
              </div>

              {genError && (
                <p className="text-xs font-mono text-red-300">{genError}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <button
                  type="submit"
                  disabled={submitting || authRedirecting}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider transition-all duration-200 hover:-translate-y-0.5 hover:bg-champagne-300 hover:shadow-[0_10px_28px_rgba(229,190,123,0.28)] active:translate-y-0 disabled:opacity-50"
                >
                  {(submitting || authRedirecting) && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  Sign Up &amp; Request Reading
                  <ArrowRight className="w-4 h-4" />
                </button>

                {activeToken && (
                  <button
                    type="button"
                    onClick={() => openReadingPage(activeToken)}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-champagne-400/15 border border-champagne-400/40 text-xs font-mono uppercase tracking-wider text-champagne-100 hover:bg-champagne-400/25 transition-all"
                  >
                    Open My Reading Page
                    <ArrowRight className="w-4 h-4 text-champagne-300" />
                  </button>
                )}
              </div>
            </form>
          </section>
        )}

        {/* 2. Horizontal Slide Showcase with Subtle Edge Scroll Buttons */}
        <section ref={dailyReadingRef} id="daily-reading" className="space-y-5">
          <div className="space-y-1.5">
            <span className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
              Inside the Analytical Report &amp; Daily Reading
            </span>
            <h2 className="text-2xl sm:text-3xl font-serif font-light text-champagne-50">
              What the Report Looks Like &amp; How Celestial Signals Are Read
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              Slide across five analytical sample views modeled on our report structure to see how planetary pacing, lunar tides, house axes, and boundary signals are weighed.
            </p>
          </div>

          <div className="relative">
            {/* Subtle Left Edge Button */}
            <button
              type="button"
              onClick={() => scrollToSlide(activeSlide - 1)}
              aria-label="Previous report page"
              className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-slate-950/75 border border-white/[0.12] text-champagne-200/80 hover:text-champagne-100 hover:border-champagne-400/40 hover:bg-slate-900/90 transition-all absolute left-2 top-1/2 -translate-y-1/2 z-20 backdrop-blur-md"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Subtle Right Edge Button */}
            <button
              type="button"
              onClick={() => scrollToSlide(activeSlide + 1)}
              aria-label="Next report page"
              className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-slate-950/75 border border-white/[0.12] text-champagne-200/80 hover:text-champagne-100 hover:border-champagne-400/40 hover:bg-slate-900/90 transition-all absolute right-2 top-1/2 -translate-y-1/2 z-20 backdrop-blur-md"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div
              ref={carouselRef}
              onScroll={handleCarouselScroll}
              className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth gap-5 pb-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {REPORT_PREVIEW_SLIDES.map((slide, idx) => (
                <article
                  key={slide.code}
                  className="snap-start shrink-0 w-full rounded-3xl border border-champagne-400/25 bg-gradient-to-br from-slate-900/90 via-[#0b1020]/90 to-slate-950/95 p-6 sm:px-14 sm:py-8 space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-4">
                    <span className="text-xs font-mono uppercase tracking-widest text-champagne-300">
                      {slide.code}
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      Page {idx + 1} of {REPORT_PREVIEW_SLIDES.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                    <SlideTelemetryFigure slide={slide} />

                    <div className="space-y-3">
                      <h3 className="text-2xl font-serif text-champagne-50">{slide.title}</h3>
                      <p className="text-xs font-mono uppercase tracking-wider text-champagne-300/90">
                        {slide.subtitle}
                      </p>
                      <p className="text-sm text-slate-300 leading-relaxed">{slide.insight}</p>
                      <p className="text-sm text-champagne-100/90 leading-relaxed">
                        {slide.expectation}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>

          {/* Mobile Controls + Slide Dots */}
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => scrollToSlide(activeSlide - 1)}
              aria-label="Previous slide"
              className="sm:hidden p-2 rounded-full bg-white/[0.04] border border-white/[0.1] text-champagne-200/80"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-2">
              {REPORT_PREVIEW_SLIDES.map((slide, idx) => (
                <button
                  key={slide.code}
                  type="button"
                  onClick={() => scrollToSlide(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-2 rounded-full transition-all duration-200 ${
                    activeSlide === idx
                      ? 'w-7 bg-champagne-300'
                      : 'w-2 bg-white/20 hover:bg-white/40'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => scrollToSlide(activeSlide + 1)}
              aria-label="Next slide"
              className="sm:hidden p-2 rounded-full bg-white/[0.04] border border-white/[0.1] text-champagne-200/80"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* 3. Reader Reviews (Placed Above "What You Get Today") */}
        <section className="rounded-3xl border border-white/[0.08] bg-slate-900/55 p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <span className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
              Reader Notes
            </span>
            <h2 className="text-2xl sm:text-3xl font-serif font-light text-champagne-50">
              What Readers Say
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {READER_REVIEWS.map((rev) => (
              <div
                key={rev.author}
                className="rounded-2xl bg-black/40 border border-white/[0.07] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1 text-champagne-300">
                    <Star className="w-3.5 h-3.5 fill-champagne-300" />
                    <Star className="w-3.5 h-3.5 fill-champagne-300" />
                    <Star className="w-3.5 h-3.5 fill-champagne-300" />
                    <Star className="w-3.5 h-3.5 fill-champagne-300" />
                    <Star className="w-3.5 h-3.5 fill-champagne-300" />
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    “{rev.quote}”
                  </p>
                </div>

                <div className="text-[11px] font-mono text-champagne-200/90">
                  {rev.author} · <span className="text-slate-400">{rev.sign}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. What You Get Today */}
        <section className="rounded-3xl border border-white/[0.08] bg-slate-900/60 p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <span className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
              Edition Structure
            </span>
            <h2 className="text-2xl sm:text-3xl font-serif font-light text-champagne-50">
              What You Get Today
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              Each personalized five-day celestial telemetry report pairs structured astronomical indicators with a direct reading tailored to what you asked.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {WHAT_YOU_GET_TODAY.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl bg-black/40 border border-white/[0.07] p-5 space-y-2"
                >
                  <div className="w-9 h-9 rounded-xl bg-champagne-400/10 border border-champagne-400/25 flex items-center justify-center text-champagne-300">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-serif text-champagne-100">{item.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.description}</p>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <PaywallModal open={showPaywall} onClose={() => setShowPaywall(false)} />
    </div>
  );
}
