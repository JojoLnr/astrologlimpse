import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Compass,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { createCheckoutSession } from '@/lib/stripe';
import { StarryBackground } from '@/components/StarryBackground';

interface TokenReadingPageProps {
  accessToken: string;
  onNavigateHome: () => void;
  onNavigateDashboard: () => void;
}

interface ReadingPayload {
  id: string;
  zodiac_sign: string;
  personal_focus?: string | null;
  user_query?: string | null;
  edition_date?: string | null;
  status?: string | null;
  pdf_url?: string | null;
  pdf_downloaded_at?: string | null;
  created_at?: string | null;
}

interface CorePayload {
  id: string;
  edition_date?: string | null;
  zodiac_sign?: string | null;
  sections_json?: unknown;
  core_pdf_url?: string | null;
}

interface GetReadingByTokenResponse {
  reading: ReadingPayload;
  core: CorePayload | null;
}

const PLANET_PACE_METRICS = [
  { body: 'Moon', rate: '13.2 deg/day', posPct: 92 },
  { body: 'Mercury', rate: '1.4 deg/day', posPct: 58 },
  { body: 'Venus', rate: '0.7 deg/day', posPct: 36 },
  { body: 'Saturn', rate: '0.1 deg/day', posPct: 14 },
];

const LUNAR_PHASE_STOPS = [
  { label: 'New', illum: 0.14 },
  { label: 'Waxing', illum: 0.45 },
  { label: 'Full', illum: 0.92 },
  { label: 'Waning', illum: 0.58 },
];

const HOUSE_RADAR_POINTS = [
  { label: '1st/10th', value: 0.82 },
  { label: '2nd/8th', value: 0.67 },
  { label: '7th/4th', value: 0.75 },
];

function formatValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val, null, 2) ?? '';
  } catch {
    return '';
  }
}

function normalizeSections(value: unknown): Array<{ title: string; body: string }> {
  let parsed: unknown = value;
  if (typeof parsed === 'string') {
    const rawString = parsed;
    try {
      parsed = JSON.parse(rawString);
    } catch {
      return rawString ? [{ title: 'Core Reading', body: rawString }] : [];
    }
  }

  if (Array.isArray(parsed)) {
    return parsed.map((item, idx) => {
      const fallbackTitle = `Section ${idx + 1}`;
      if (typeof item === 'string') {
        return { title: fallbackTitle, body: item };
      }
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const obj = item as Record<string, unknown>;
        const rawTitle =
          formatValue(obj.title) || formatValue(obj.heading) || formatValue(obj.name);
        const rawBody =
          formatValue(obj.body) ||
          formatValue(obj.content) ||
          formatValue(obj.text) ||
          formatValue(obj.summary) ||
          formatValue(obj);
        return {
          title: rawTitle || fallbackTitle,
          body: rawBody,
        };
      }
      return { title: fallbackTitle, body: formatValue(item) };
    });
  }

  if (parsed && typeof parsed === 'object') {
    return Object.entries(parsed as Record<string, unknown>).map(([key, val]) => ({
      title: key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      body: formatValue(val),
    }));
  }

  return [];
}

const INTRO_SUBSCRIPTION_PRICE_ID: string = String(
  import.meta.env.VITE_STRIPE_MONTHLY_PRICE_ID ||
    import.meta.env.VITE_STRIPE_SUBSCRIPTION_PRICE_ID ||
    'price_1U2UjIHtzNB13yyaN1rnf69N',
);

export function TokenReadingPage({
  accessToken,
  onNavigateHome,
  onNavigateDashboard,
}: TokenReadingPageProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payload, setPayload] = useState<GetReadingByTokenResponse | null>(null);
  const [pdfMarking, setPdfMarking] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [isSubscriber, setIsSubscriber] = useState(false);
  const [pastFirstSection, setPastFirstSection] = useState(false);
  const [openLegends, setOpenLegends] = useState<{
    lunar: boolean;
    pace: boolean;
    sectors: boolean;
  }>({
    lunar: false,
    pace: false,
    sectors: false,
  });

  const firstSectionRef = useRef<HTMLElement | null>(null);

  const toggleLegend = (key: 'lunar' | 'pace' | 'sectors') => {
    setOpenLegends((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    const handleScroll = () => {
      if (firstSectionRef.current) {
        const rect = firstSectionRef.current.getBoundingClientRect();
        setPastFirstSection(rect.bottom < window.innerHeight * 0.55);
      }
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadReadingAndMembership() {
      setLoading(true);
      setError('');

      const cleanToken = accessToken.trim();
      if (!cleanToken || cleanToken.length < 16) {
        if (active) {
          setError('Invalid or missing reading access token.');
          setLoading(false);
        }
        return;
      }

      const { data, error: rpcError } = await supabase.rpc('get_reading_by_token', {
        p_access_token: cleanToken,
      });

      if (!active) return;

      if (rpcError) {
        setError(rpcError.message || 'Failed to load reading.');
        setLoading(false);
        return;
      }

      const parsed = data as GetReadingByTokenResponse | null;
      if (!parsed?.reading) {
        setError('No reading found for this access link.');
        setLoading(false);
        return;
      }

      setPayload(parsed);

      const { data: userData } = await supabase.auth.getUser();
      const authUser = userData?.user;

      if (authUser && active) {
        const { data: profileRow } = await supabase
          .from('profiles')
          .select('subscription_status, weekly_unlocked_until')
          .eq('id', authUser.id)
          .maybeSingle();

        const hasMonthly = profileRow?.subscription_status === 'monthly';
        const hasWeekly =
          Boolean(profileRow?.weekly_unlocked_until) &&
          new Date(String(profileRow?.weekly_unlocked_until)) > new Date();

        if (active) {
          setIsSubscriber(Boolean(hasMonthly || hasWeekly));
        }
      }

      if (active) {
        setLoading(false);
      }
    }

    loadReadingAndMembership();
    return () => {
      active = false;
    };
  }, [accessToken]);

  const sections = useMemo(
    () =>
      normalizeSections(payload?.core?.sections_json).filter(
        (sec) => sec.title.trim().toLowerCase() !== 'daily core overview',
      ),
    [payload],
  );
  const reading = payload?.reading;
  const focusText = (reading?.personal_focus || reading?.user_query || '').trim();
  const pdfUrl = (reading?.pdf_url || payload?.core?.core_pdf_url || '').trim();

  const isReadingAvailable = useMemo(() => {
    if (!reading) return false;
    const status = (reading.status || '').toLowerCase();
    return (
      Boolean(pdfUrl) ||
      status === 'ready' ||
      status === 'fulfilled' ||
      status === 'completed' ||
      sections.length > 0
    );
  }, [reading, pdfUrl, sections.length]);

  const handleDownloadPdf = async () => {
    if (!reading || !isReadingAvailable) return;
    setPdfMarking(true);

    try {
      await supabase.rpc('mark_reading_pdf_downloaded', {
        p_access_token: accessToken.trim(),
      });

      if (pdfUrl) {
        const link = document.createElement('a');
        link.href = pdfUrl;
        link.download = `${reading.zodiac_sign.toLowerCase()}-reading.pdf`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        window.print();
      }
    } finally {
      setPdfMarking(false);
    }
  };

  const handleUpgrade = async () => {
    setCheckoutLoading(true);
    setCheckoutError('');
    try {
      const url = await createCheckoutSession(INTRO_SUBSCRIPTION_PRICE_ID, {
        mode: 'subscription',
        readingToken: String(accessToken || '').trim(),
      });
      window.location.href = url;
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to start checkout.');
      setCheckoutLoading(false);
    }
  };

  const ctaLabel = pastFirstSection
    ? 'Subscribe to my daily horoscope'
    : 'Get a daily horoscope too';

  const radarOuterCoords = HOUSE_RADAR_POINTS.map((_, idx) => {
    const angle = (-90 + idx * 120) * (Math.PI / 180);
    return {
      x: 70 + 44 * Math.cos(angle),
      y: 70 + 44 * Math.sin(angle),
      midX: 70 + 22 * Math.cos(angle),
      midY: 70 + 22 * Math.sin(angle),
      lx: 70 + 57 * Math.cos(angle),
      ly: 70 + 57 * Math.sin(angle),
    };
  });

  const radarDataPolygon = HOUSE_RADAR_POINTS.map((pt, idx) => {
    const angle = (-90 + idx * 120) * (Math.PI / 180);
    const r = 44 * pt.value;
    return `${(70 + r * Math.cos(angle)).toFixed(1)},${(70 + r * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');

  return (
    <div className="relative min-h-screen text-slate-100 bg-[#04060b] selection:bg-champagne-400/20 overflow-hidden">
      <StarryBackground />

      <main className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-10 pb-28">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8 border-b border-white/[0.08] pb-5 print:hidden">
          <button
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-xs font-mono tracking-[0.18em] text-champagne-300 uppercase hover:text-champagne-100 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </button>

          <div className="flex items-center gap-3">
            {!loading && !error && reading && isReadingAvailable && (
              <button
                onClick={handleDownloadPdf}
                disabled={pdfMarking}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-champagne-400/15 border border-champagne-400/35 text-xs font-mono text-champagne-100 hover:bg-champagne-400/25 transition-all disabled:opacity-50"
              >
                {pdfMarking ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Download PDF
              </button>
            )}

            <button
              onClick={onNavigateDashboard}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08] text-xs font-mono text-slate-300 hover:bg-white/[0.06] transition-all"
            >
              <Compass className="w-3.5 h-3.5 text-champagne-300" />
              Dashboard
            </button>
          </div>
        </div>

        {loading && (
          <div className="rounded-3xl border border-white/[0.08] bg-slate-900/60 p-12 text-center">
            <Loader2 className="w-7 h-7 animate-spin text-champagne-300 mx-auto mb-3" />
            <p className="text-sm font-mono text-slate-300">Loading your reading page...</p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-3xl border border-red-400/25 bg-red-950/20 p-10 text-center">
            <p className="text-base font-serif text-champagne-100 mb-2">Reading Unavailable</p>
            <p className="text-xs font-mono text-red-300 mb-6">{error}</p>
            <button
              onClick={onNavigateDashboard}
              className="px-5 py-2.5 rounded-xl bg-champagne-400/15 border border-champagne-400/30 text-xs font-mono text-champagne-100"
            >
              Go to Dashboard
            </button>
          </div>
        )}

        {!loading && !error && reading && (
          <div className="space-y-8">
            <section
              ref={firstSectionRef}
              className="rounded-3xl border border-champagne-400/30 bg-slate-900/70 backdrop-blur-xl p-6 sm:p-10 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-champagne-400/15 border border-champagne-400/35 text-[11px] font-mono uppercase tracking-widest text-champagne-200">
                  <Sparkles className="w-3.5 h-3.5" />
                  {reading.zodiac_sign} Reading
                </span>

                {reading.edition_date && (
                  <span className="text-xs font-mono text-slate-400">
                    Edition: {reading.edition_date}
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                <h1 className="text-3xl sm:text-4xl font-serif font-light text-champagne-50">
                  Your {reading.zodiac_sign} 10-page analytical report is{' '}
                  {isReadingAvailable ? 'ready' : 'on the way'}
                </h1>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Our analysts and astrologers are examining your request against active planetary
                  positions, solar house sectors, and transit timing so your 10-page analytical
                  report gives you a clear, grounded answer. Reports usually take between 3 and 5 days
                  to complete.
                </p>
                <p className="text-sm text-champagne-200/90 leading-relaxed">
                  {isReadingAvailable
                    ? 'Your completed analytical report is available below and ready to download.'
                    : 'We are actively working on your report right now. Watch your email inbox so you catch it as soon as it is delivered.'}
                </p>
              </div>

              <div className="rounded-2xl bg-black/50 border border-white/[0.08] p-5 space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                  What You Asked Us to Look Into
                </p>
                <p className="text-base sm:text-lg text-slate-100 font-serif leading-relaxed">
                  {focusText ? `"${focusText}"` : 'Your personal reading request'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-4 space-y-1.5">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-champagne-300">
                    How We Prepare Your Analysis
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    We review sign-level celestial alignments, house emphasis, and multi-day
                    planetary motion, then connect those findings directly to what you asked.
                  </p>
                </div>
                <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-4 space-y-1.5">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-champagne-300">
                    Turnaround Window
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Because each report is carefully put together, completion normally takes between 3
                    and 5 days, and your link delivers straight to your inbox.
                  </p>
                </div>
              </div>
            </section>

            {/* Embedded PDF Viewer when Ready */}
            {isReadingAvailable && pdfUrl && (
              <section className="rounded-3xl border border-champagne-400/25 bg-slate-900/65 p-5 sm:p-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-champagne-200">
                    <FileText className="w-4 h-4 text-champagne-300" />
                    <span>Completed Analytical Report (PDF)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-champagne-100 hover:bg-white/[0.08] transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-champagne-300" />
                      Open PDF
                    </a>
                    <button
                      onClick={handleDownloadPdf}
                      disabled={pdfMarking}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-champagne-400 text-slate-950 text-xs font-mono font-semibold hover:bg-champagne-300 transition-colors disabled:opacity-50"
                    >
                      {pdfMarking ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      Download PDF
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl overflow-hidden border border-white/[0.1] bg-black/60">
                  <iframe
                    src={pdfUrl}
                    title={`${reading.zodiac_sign} Celestial Reading PDF`}
                    className="w-full h-[78vh] min-h-[540px]"
                  />
                </div>
              </section>
            )}

            {/* Ready Reading Sections (only when ready & present) */}
            {isReadingAvailable && sections.length > 0 && (
              <section className="space-y-4">
                {sections.map((sec, idx) => (
                  <article
                    key={`${sec.title}-${idx}`}
                    className="rounded-2xl border border-white/[0.08] bg-slate-900/50 p-6"
                  >
                    <h2 className="text-xl font-serif text-champagne-100 mb-2.5">{sec.title}</h2>
                    <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                      {sec.body}
                    </p>
                  </article>
                ))}
              </section>
            )}

            {/* Non-Subscriber Daily Horoscope Preview & Offer */}
            {!isSubscriber && (
              <section className="rounded-3xl border border-champagne-400/25 bg-slate-900/60 p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                      Daily Horoscope Preview
                    </p>
                    <h3 className="text-2xl font-serif text-champagne-50 mt-1">
                      Inside a Daily Reading
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-champagne-200">
                    Monday, November 12, 2024
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                  {/* Figure 1: Lunar Phase Progression */}
                  <div className="rounded-2xl bg-gradient-to-b from-[#0b1020] to-[#060912] border border-champagne-400/30 p-4 space-y-3 shadow-[inset_0_1px_0_rgba(247,226,184,0.12)]">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>Lunar Phase</span>
                      <span className="text-champagne-200">Illumination</span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 py-1">
                      {LUNAR_PHASE_STOPS.map((stop) => (
                        <div
                          key={stop.label}
                          className="flex flex-col items-center gap-1.5 rounded-xl bg-white/[0.03] border border-champagne-400/15 py-2.5 px-1"
                        >
                          <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible">
                            <defs>
                              <radialGradient
                                id={`moonGlow-${stop.label}`}
                                cx="50%"
                                cy="50%"
                                r="55%"
                              >
                                <stop offset="0%" stopColor="rgba(247, 226, 184, 0.28)" />
                                <stop offset="100%" stopColor="rgba(247, 226, 184, 0)" />
                              </radialGradient>
                            </defs>
                            <circle cx="22" cy="22" r="21" fill={`url(#moonGlow-${stop.label})`} />
                            <circle
                              cx="22"
                              cy="22"
                              r="14"
                              fill="#141b2d"
                              stroke="rgba(247, 226, 184, 0.45)"
                              strokeWidth="1.2"
                            />
                            <circle
                              cx={22 + (1 - stop.illum) * 10}
                              cy="22"
                              r={13.5 * Math.sqrt(stop.illum)}
                              fill="#f7e2b8"
                            />
                          </svg>
                          <span className="text-[10px] font-mono text-slate-200">{stop.label}</span>
                          <span className="text-[9px] font-mono text-champagne-300/80">
                            {Math.round(stop.illum * 100)}%
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-1 border-t border-white/[0.06] flex flex-col items-center">
                      <button
                        type="button"
                        onClick={() => toggleLegend('lunar')}
                        aria-expanded={openLegends.lunar}
                        className="group inline-flex flex-col items-center gap-0.5 py-1 text-[10px] font-mono text-champagne-200/90 hover:text-champagne-100 transition-colors"
                      >
                        <span>{openLegends.lunar ? 'Hide note' : 'Read note'}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-champagne-300 drop-shadow-[0_0_6px_rgba(229,190,123,0.65)] transition-transform duration-300 ease-out ${
                            openLegends.lunar ? 'rotate-180' : 'animate-pulse'
                          }`}
                        />
                      </button>
                      <div
                        className={`grid w-full transition-[grid-template-rows] duration-500 ease-out ${
                          openLegends.lunar ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <p
                            className={`pt-1.5 text-xs text-slate-300 leading-relaxed text-left transition-all duration-500 ease-out ${
                              openLegends.lunar
                                ? 'opacity-100 translate-y-0 delay-75'
                                : 'opacity-0 -translate-y-2'
                            }`}
                          >
                            The sunlit portion of the Moon changes from New (14%) to Waxing (45%),
                            Full (92%), and Waning (58%). We look at it because lunar illumination
                            reflects how emotional sensitivity builds, peaks, and settles over a
                            cycle, helping you read daily mood shifts in context.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Figure 2: Ecliptic Degree-Per-Day Ruler */}
                  <div className="rounded-2xl bg-gradient-to-b from-[#0b1020] to-[#060912] border border-champagne-400/30 p-4 space-y-3 shadow-[inset_0_1px_0_rgba(247,226,184,0.12)]">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>Ecliptic Motion</span>
                      <span className="text-champagne-200">Deg / Day</span>
                    </div>

                    <div className="space-y-3 py-1">
                      {PLANET_PACE_METRICS.map((m) => (
                        <div key={m.body} className="space-y-1">
                          <div className="flex justify-between text-[11px] font-mono">
                            <span className="text-slate-300">{m.body}</span>
                            <span className="text-champagne-200">{m.rate}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full bg-champagne-400/80 rounded-full"
                              style={{ width: `${m.posPct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="pt-1 border-t border-white/[0.06] flex flex-col items-center">
                      <button
                        type="button"
                        onClick={() => toggleLegend('pace')}
                        aria-expanded={openLegends.pace}
                        className="group inline-flex flex-col items-center gap-0.5 py-1 text-[10px] font-mono text-champagne-200/90 hover:text-champagne-100 transition-colors"
                      >
                        <span>{openLegends.pace ? 'Hide note' : 'Read note'}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-champagne-300 drop-shadow-[0_0_6px_rgba(229,190,123,0.65)] transition-transform duration-300 ease-out ${
                            openLegends.pace ? 'rotate-180' : 'animate-pulse'
                          }`}
                        />
                      </button>
                      <div
                        className={`grid w-full transition-[grid-template-rows] duration-500 ease-out ${
                          openLegends.pace ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <p
                            className={`pt-1.5 text-xs text-slate-300 leading-relaxed text-left transition-all duration-500 ease-out ${
                              openLegends.pace
                                ? 'opacity-100 translate-y-0 delay-75'
                                : 'opacity-0 -translate-y-2'
                            }`}
                          >
                            This scale compares how many degrees each body travels per day across the
                            zodiac belt, from the fast Moon (13.2 deg/day) down to steady Saturn
                            (0.1 deg/day). We look at these speeds to separate quick day-to-day
                            reactions from slower, longer-lasting shifts in focus and commitment.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Figure 3: House Sector Emphasis Radar */}
                  <div className="rounded-2xl bg-gradient-to-b from-[#0b1020] to-[#060912] border border-champagne-400/30 p-4 space-y-3 shadow-[inset_0_1px_0_rgba(247,226,184,0.12)]">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>Sector Weight</span>
                      <span className="text-champagne-200">Solar Houses</span>
                    </div>

                    <div className="flex justify-center py-0.5">
                      <svg viewBox="0 0 140 140" className="w-36 h-36 overflow-visible">
                        <polygon
                          points={radarOuterCoords.map((c) => `${c.x},${c.y}`).join(' ')}
                          fill="rgba(247, 226, 184, 0.04)"
                          stroke="rgba(247, 226, 184, 0.25)"
                          strokeWidth="1"
                        />
                        <polygon
                          points={radarOuterCoords.map((c) => `${c.midX},${c.midY}`).join(' ')}
                          fill="none"
                          stroke="rgba(247, 226, 184, 0.14)"
                          strokeWidth="0.8"
                        />
                        {radarOuterCoords.map((c, idx) => (
                          <line
                            key={idx}
                            x1="70"
                            y1="70"
                            x2={c.x}
                            y2={c.y}
                            stroke="rgba(247, 226, 184, 0.2)"
                            strokeWidth="0.8"
                          />
                        ))}
                        <polygon
                          points={radarDataPolygon}
                          fill="rgba(247, 226, 184, 0.22)"
                          stroke="#f7e2b8"
                          strokeWidth="1.5"
                        />
                        {HOUSE_RADAR_POINTS.map((pt, idx) => {
                          const angle = (-90 + idx * 120) * (Math.PI / 180);
                          const r = 44 * pt.value;
                          const px = 70 + r * Math.cos(angle);
                          const py = 70 + r * Math.sin(angle);
                          const c = radarOuterCoords[idx];
                          return (
                            <g key={pt.label}>
                              <circle cx={px} cy={py} r="2.8" fill="#fff1d0" />
                              <text
                                x={c.lx}
                                y={c.ly}
                                textAnchor="middle"
                                dominantBaseline="central"
                                className="fill-champagne-200 text-[8.5px] font-mono"
                              >
                                {pt.label} {Math.round(pt.value * 100)}%
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    <div className="pt-1 border-t border-white/[0.06] flex flex-col items-center">
                      <button
                        type="button"
                        onClick={() => toggleLegend('sectors')}
                        aria-expanded={openLegends.sectors}
                        className="group inline-flex flex-col items-center gap-0.5 py-1 text-[10px] font-mono text-champagne-200/90 hover:text-champagne-100 transition-colors"
                      >
                        <span>{openLegends.sectors ? 'Hide note' : 'Read note'}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-champagne-300 drop-shadow-[0_0_6px_rgba(229,190,123,0.65)] transition-transform duration-300 ease-out ${
                            openLegends.sectors ? 'rotate-180' : 'animate-pulse'
                          }`}
                        />
                      </button>
                      <div
                        className={`grid w-full transition-[grid-template-rows] duration-500 ease-out ${
                          openLegends.sectors ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <p
                            className={`pt-1.5 text-xs text-slate-300 leading-relaxed text-left transition-all duration-500 ease-out ${
                              openLegends.sectors
                                ? 'opacity-100 translate-y-0 delay-75'
                                : 'opacity-0 -translate-y-2'
                            }`}
                          >
                            Whole-sign solar sectors map active transit emphasis across core life
                            areas—identity and public standing (1st/10th), shared resources and
                            depth (2nd/8th), and partnership and home (7th/4th).
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 rounded-2xl bg-black/45 border border-white/[0.08] p-5 sm:p-6">
                  <h4 className="text-xl font-serif text-champagne-100">
                    Steady Ground Before You Push Forward
                  </h4>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Looking at lunar illumination across{' '}
                    <span className="text-champagne-300 font-medium">14% to 92%</span>, daily
                    motion for the Moon{' '}
                    <span className="text-champagne-300 font-medium">(13.2 deg/day)</span>, Mercury{' '}
                    <span className="text-champagne-300 font-medium">(1.4 deg/day)</span>, Venus{' '}
                    <span className="text-champagne-300 font-medium">(0.7 deg/day)</span>, and
                    Saturn <span className="text-champagne-300 font-medium">(0.1 deg/day)</span>,
                    and house emphasis across 1st/10th{' '}
                    <span className="text-champagne-300 font-medium">(82%)</span>, 7th/4th{' '}
                    <span className="text-champagne-300 font-medium">(75%)</span>, and 2nd/8th{' '}
                    <span className="text-champagne-300 font-medium">(67%)</span>, today brings quick
                    emotional cues balanced by steady long-term structure, rewarding calm, measured
                    steps.
                  </p>
                </div>

                {checkoutError && (
                  <p className="text-xs font-mono text-red-300">{checkoutError}</p>
                )}

                <p className="text-sm font-serif text-slate-300">
                  Get a new query every week, a daily horoscope, and one 10-page report per week.
                </p>
              </section>
            )}
          </div>
        )}
      </main>

      {!loading && !error && reading && !isSubscriber && (
        <div className="fixed bottom-5 right-5 z-30 print:hidden">
          <button
            onClick={handleUpgrade}
            disabled={checkoutLoading}
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full bg-champagne-400 text-slate-950 font-mono text-xs font-semibold shadow-xl hover:bg-champagne-300 transition-all disabled:opacity-50"
          >
            {checkoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            {ctaLabel}
          </button>
        </div>
      )}
    </div>
  );
}
