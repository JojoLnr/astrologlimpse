import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Compass,
  Download,
  ExternalLink,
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

    void loadReadingAndMembership();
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

  // In reading_requests: 'pending' = not yet sent; null/other = updated/sent
  const isPending = (reading?.status || '').trim().toLowerCase() === 'pending';
  const isReadingReady = useMemo(() => {
    if (!reading) return false;
    if (pdfUrl) return true;
    if (!isPending && reading.status !== undefined) return true;
    const normalizedStatus = (reading.status || '').trim().toLowerCase();
    return (
      normalizedStatus === 'ready' ||
      normalizedStatus === 'fulfilled' ||
      normalizedStatus === 'completed' ||
      sections.length > 0
    );
  }, [reading, pdfUrl, isPending, sections.length]);

  const handleDownloadPdf = async () => {
    if (!reading || !isReadingReady) return;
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
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8 border-b border-white/[0.08] pb-5 print:hidden">
          <button
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-xs font-mono tracking-[0.18em] text-champagne-300 uppercase hover:text-champagne-100 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </button>

          <div className="flex items-center gap-3">
            {!loading && !error && reading && isReadingReady && (
              <button
                onClick={() => void handleDownloadPdf()}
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
            {/* Status Section: Ready vs. On the Way */}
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
                  Your {reading.zodiac_sign} analytical report is{' '}
                  {isReadingReady ? 'ready' : 'on the way'}
                </h1>

                {isReadingReady ? (
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    Your report has been delivered and is ready to view or download below.
                  </p>
                ) : (
                  <>
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                      Our analysts and astrologers are examining your request against active planetary
                      positions, solar house sectors, and transit timing so your analytical report
                      gives you a clear, grounded answer. Reports usually take between 3 and 5 days
                      to complete.
                    </p>
                    <p className="text-sm text-champagne-200/90 leading-relaxed">
                      We are actively working on your report right now. Watch your email inbox so
                      you catch it as soon as it is delivered.
                    </p>
                  </>
                )}
              </div>

              <div className="rounded-2xl bg-black/50 border border-white/[0.08] p-5 space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                  What You Asked Us to Look Into
                </p>
                <p className="text-base sm:text-lg text-slate-100 font-serif leading-relaxed">
                  {focusText ? `"${focusText}"` : 'Your personal reading request'}
                </p>
              </div>

              {!isReadingReady && (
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
                      Because each report is carefully put together, completion normally takes between
                      3 and 5 days, and your link delivers straight to your inbox.
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Embedded PDF Viewer when ready & PDF URL exists */}
            {isReadingReady && pdfUrl && (
              <section className="rounded-3xl border border-champagne-400/30 bg-slate-900/75 backdrop-blur-xl p-5 sm:p-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                      Delivered PDF Report
                    </p>
                    <h2 className="text-xl sm:text-2xl font-serif text-champagne-50">
                      {reading.zodiac_sign} Celestial Dossier
                    </h2>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <a
                      href={pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-xs font-mono text-champagne-100 transition-colors"
                    >
                      <span>Open in New Tab</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      onClick={() => void handleDownloadPdf()}
                      disabled={pdfMarking}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-champagne-400 hover:bg-champagne-300 text-midnight-950 text-xs font-mono font-medium transition-colors disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </button>
                  </div>
                </div>

                <div className="w-full h-[78vh] min-h-[540px] rounded-2xl overflow-hidden border border-white/10 bg-black/70">
                  <iframe
                    src={`${pdfUrl}#toolbar=1&navpanes=0`}
                    title={`${reading.zodiac_sign} Reading PDF`}
                    className="w-full h-full border-0"
                  />
                </div>
              </section>
            )}

            {/* Optional JSON Sections fallback */}
            {isReadingReady && !pdfUrl && sections.length > 0 && (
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

            {/* Routine / Daily Horoscope Upsell */}
            {!isSubscriber && (
              <section className="rounded-3xl border border-champagne-400/40 bg-gradient-to-br from-slate-900/95 via-indigo-950/50 to-slate-900/95 p-6 sm:p-8 space-y-6 print:hidden">
                <div className="space-y-2 border-b border-white/[0.08] pb-5">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-champagne-400/15 border border-champagne-400/35 text-[11px] font-mono uppercase tracking-widest text-champagne-200">
                    <Sparkles className="w-3.5 h-3.5" />
                    Add This to Your Routine
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-serif text-champagne-50">
                    Follow Daily Celestial Shifts Between Full Reports
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Track planetary pace, lunar illumination, and key house focus each day.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Lunar Phase Stop */}
                  <div className="rounded-2xl bg-black/40 border border-white/[0.08] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono uppercase text-champagne-300">
                        Lunar Rhythm
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleLegend('lunar')}
                        className="inline-flex items-center gap-1 text-[10px] font-mono text-champagne-200"
                      >
                        <span>{openLegends.lunar ? 'Hide' : 'Note'}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            openLegends.lunar ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 text-center">
                      {LUNAR_PHASE_STOPS.map((stop) => (
                        <div
                          key={stop.label}
                          className="rounded-lg bg-white/[0.03] border border-white/[0.06] py-2 px-1"
                        >
                          <p className="text-[10px] font-mono text-slate-400">{stop.label}</p>
                          <p className="text-xs font-mono text-champagne-200">
                            {Math.round(stop.illum * 100)}%
                          </p>
                        </div>
                      ))}
                    </div>
                    {openLegends.lunar && (
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Tracks lunar illumination across phases so you can pace outward action vs.
                        review.
                      </p>
                    )}
                  </div>

                  {/* Planetary Pace */}
                  <div className="rounded-2xl bg-black/40 border border-white/[0.08] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono uppercase text-champagne-300">
                        Planetary Pace
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleLegend('pace')}
                        className="inline-flex items-center gap-1 text-[10px] font-mono text-champagne-200"
                      >
                        <span>{openLegends.pace ? 'Hide' : 'Note'}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            openLegends.pace ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>
                    <div className="space-y-2">
                      {PLANET_PACE_METRICS.map((m) => (
                        <div key={m.body} className="space-y-1">
                          <div className="flex justify-between text-[11px] font-mono text-slate-300">
                            <span>{m.body}</span>
                            <span>{m.rate}</span>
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
                    {openLegends.pace && (
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Faster bodies shift daily moods and short tasks; slower bodies shape
                        multi-week arcs.
                      </p>
                    )}
                  </div>

                  {/* House Balance */}
                  <div className="rounded-2xl bg-black/40 border border-white/[0.08] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono uppercase text-champagne-300">
                        House Emphasis
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleLegend('sectors')}
                        className="inline-flex items-center gap-1 text-[10px] font-mono text-champagne-200"
                      >
                        <span>{openLegends.sectors ? 'Hide' : 'Note'}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            openLegends.sectors ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>
                    <div className="flex items-center justify-center">
                      <svg viewBox="0 0 140 140" className="w-32 h-32">
                        <polygon
                          points={radarOuterCoords.map((c) => `${c.x},${c.y}`).join(' ')}
                          fill="none"
                          stroke="rgba(255,255,255,0.14)"
                          strokeWidth="1"
                        />
                        <polygon
                          points={radarDataPolygon}
                          fill="rgba(229,190,123,0.22)"
                          stroke="rgba(229,190,123,0.85)"
                          strokeWidth="1.5"
                        />
                        {radarOuterCoords.map((c, i) => (
                          <text
                            key={HOUSE_RADAR_POINTS[i].label}
                            x={c.lx}
                            y={c.ly}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            className="fill-slate-300 text-[9px] font-mono"
                          >
                            {HOUSE_RADAR_POINTS[i].label}
                          </text>
                        ))}
                      </svg>
                    </div>
                    {openLegends.sectors && (
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Highlights relative emphasis across self/direction (1st/10th), resources
                        (2nd/8th), and partnership/home (7th/4th).
                      </p>
                    )}
                  </div>
                </div>

                {checkoutError && (
                  <p className="text-xs font-mono text-rose-300">{checkoutError}</p>
                )}

                <button
                  type="button"
                  onClick={() => void handleUpgrade()}
                  disabled={checkoutLoading}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-champagne-400 hover:bg-champagne-300 text-midnight-950 text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {checkoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{ctaLabel}</span>
                </button>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
