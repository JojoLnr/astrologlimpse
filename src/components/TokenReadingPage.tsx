import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Download,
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

const PLANET_PACE_BARS = [
  { body: 'Moon', detail: '13.2 deg/day, emotional shift', pct: 92 },
  { body: 'Mercury', detail: '1.4 deg/day, decisions and talk', pct: 74 },
  { body: 'Venus', detail: '0.7 deg/day, attraction and value', pct: 56 },
  { body: 'Saturn', detail: '0.1 deg/day, structure and limits', pct: 34 },
];

const LUNAR_PHASE_STOPS = [
  { label: 'New', illum: 0.14 },
  { label: 'Waxing', illum: 0.45 },
  { label: 'Full', illum: 0.92 },
  { label: 'Waning', illum: 0.58 },
];

const HOUSE_INFLUENCE_ZONES = [
  { zone: 'Self & Direction', house: '1st / 10th', weight: 82 },
  { zone: 'Value & Resources', house: '2nd / 8th', weight: 67 },
  { zone: 'Bonds & Timing', house: '7th / 4th', weight: 75 },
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
        const rawTitle = formatValue(obj.title) || formatValue(obj.heading) || formatValue(obj.name);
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
    'price_67890_sub_id',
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
  const [showFloatingCta, setShowFloatingCta] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      const winHeight = window.innerHeight;
      const nearBottom = scrollY + winHeight > docHeight - 360;
      setShowFloatingCta(scrollY > 240 && !nearBottom);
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

  const isReadingAvailable = useMemo(() => {
    if (!reading) return false;
    const status = (reading.status || '').toLowerCase();
    return (
      status === 'ready' ||
      status === 'fulfilled' ||
      status === 'completed' ||
      sections.length > 0 ||
      Boolean(payload?.core?.core_pdf_url)
    );
  }, [reading, sections.length, payload?.core?.core_pdf_url]);

  const handleDownloadPdf = async () => {
    if (!reading || !isReadingAvailable) return;
    setPdfMarking(true);

    try {
      await supabase.rpc('mark_reading_pdf_downloaded', {
        p_access_token: accessToken.trim(),
      });

      if (payload?.core?.core_pdf_url) {
        const link = document.createElement('a');
        link.href = payload.core.core_pdf_url;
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
            {/* 1. Descriptive Reading Request & 10-Page Report Preparation Section */}
            <section className="rounded-3xl border border-champagne-400/30 bg-slate-900/70 backdrop-blur-xl p-6 sm:p-10 space-y-6">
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
                  Your {reading.zodiac_sign} reading is {isReadingAvailable ? 'ready' : 'on the way'}
                </h1>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  To give a thorough answer to what you asked, your report is being built as a full ten-page reading. Our astrologers and analysts are looking into the stars, checking planetary positions and house alignments, and putting together a clear breakdown for you.
                </p>
                <p className="text-sm text-champagne-200/90 leading-relaxed">
                  {isReadingAvailable
                    ? 'Your completed reading is available below and ready for download.'
                    : 'We are actively working on it right now. Make sure to check your email inbox so you do not miss it once it is delivered.'}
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-4 space-y-1">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-champagne-300">
                    Report Length
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Ten detailed pages covering sign dynamics, planetary transits, and timing windows.
                  </p>
                </div>
                <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-4 space-y-1">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-champagne-300">
                    Sky Review
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Careful examination of active celestial placements and how they connect to your question.
                  </p>
                </div>
                <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-4 space-y-1">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-champagne-300">
                    Delivery
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Sent straight to your email as soon as your reading is finalized.
                  </p>
                </div>
              </div>
            </section>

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

            {/* 2. Separate Additional Offer + Example of a Daily Reading */}
            {!isSubscriber && (
              <section className="rounded-3xl border border-champagne-400/40 bg-gradient-to-br from-slate-900/95 via-indigo-950/50 to-slate-900/95 p-6 sm:p-8 space-y-7 print:hidden">
                {/* Clear Additional Offer Banner */}
                <div className="space-y-3 border-b border-white/[0.08] pb-6">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-champagne-400/15 border border-champagne-400/35 text-[11px] font-mono uppercase tracking-widest text-champagne-200">
                    <Sparkles className="w-3.5 h-3.5" />
                    Additional Offer
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-serif text-champagne-50 leading-tight">
                    A new query every week, a daily horoscope, and one ten-page report per week
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Beyond your initial reading, this separate membership lets you submit a fresh personal question every week, receive a daily horoscope for your sign, and get one full ten-page report each week. Here is what your daily horoscope would look like:
                  </p>
                </div>

                {/* Example of a Daily Reading Header + Date */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-1">
                    <span className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                      Sample Dispatch
                    </span>
                    <h3 className="text-2xl font-serif text-champagne-50">
                      Example of a Daily Reading
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-champagne-200">
                    Monday, November 12, 2024
                  </span>
                </div>

                {/* Three Figures Inside the Daily Reading Example */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Figure 1: Lunar Illumination Arc */}
                  <div className="rounded-2xl bg-[#070b14] border border-champagne-400/25 p-4 space-y-3">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>Lunar Phase</span>
                      <span className="text-champagne-200">Moon Cycle</span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 py-1">
                      {LUNAR_PHASE_STOPS.map((stop) => (
                        <div
                          key={stop.label}
                          className="flex flex-col items-center gap-1.5 rounded-lg bg-white/[0.02] border border-white/[0.06] py-2 px-1"
                        >
                          <svg viewBox="0 0 44 44" className="w-8 h-8">
                            <circle
                              cx="22"
                              cy="22"
                              r="17"
                              fill="rgba(15, 23, 42, 0.9)"
                              stroke="rgba(229, 190, 123, 0.45)"
                              strokeWidth="1.2"
                            />
                            <path
                              d={
                                stop.illum > 0.75
                                  ? 'M 22 5 A 17 17 0 1 1 21.9 5 Z'
                                  : `M 22 5 A 17 17 0 0 1 22 39 A ${Math.max(
                                      2,
                                      Math.abs(stop.illum * 2 - 1) * 17,
                                    )} 17 0 0 ${stop.illum >= 0.5 ? 1 : 0} 22 5 Z`
                              }
                              fill="#e5be7b"
                            />
                          </svg>
                          <span className="text-[9px] font-mono text-champagne-200">
                            {stop.label}
                          </span>
                          <span className="text-[9px] font-mono text-slate-400">
                            {Math.round(stop.illum * 100)}%
                          </span>
                        </div>
                      ))}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      Shows how lunar brightness progresses across phases to track daily mood shifts.
                    </p>
                  </div>

                  {/* Figure 2: Daily Planetary Pace */}
                  <div className="rounded-2xl bg-[#070b14] border border-champagne-400/25 p-4 space-y-3">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>Orbital Speed</span>
                      <span className="text-champagne-200">Daily Pace</span>
                    </div>

                    <div className="space-y-2.5">
                      {PLANET_PACE_BARS.map((item) => (
                        <div key={item.body} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono text-champagne-200 font-medium">
                              {item.body}
                            </span>
                            <span className="text-[10px] text-slate-400 truncate">
                              {item.detail}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-champagne-400/60 to-champagne-200"
                              style={{ width: `${item.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      Compares fast daily movers like the Moon and Mercury against steadier planets like Venus and Saturn.
                    </p>
                  </div>

                  {/* Figure 3: House Sector Focus */}
                  <div className="rounded-2xl bg-[#070b14] border border-champagne-400/25 p-4 space-y-3">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>House Weight</span>
                      <span className="text-champagne-200">Active Sectors</span>
                    </div>

                    <div className="space-y-2.5">
                      {HOUSE_INFLUENCE_ZONES.map((z) => (
                        <div key={z.zone} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono text-champagne-200 font-medium">
                              {z.zone}
                            </span>
                            <span className="text-[10px] text-slate-400">{z.house}</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-indigo-400/70 to-champagne-300"
                              style={{ width: `${z.weight}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      Highlights which life areas carry stronger emphasis during the day's sky alignment.
                    </p>
                  </div>
                </div>

                {/* Longer, More Descriptive Conclusion */}
                <div className="space-y-2.5 rounded-2xl bg-black/45 border border-white/[0.08] p-5 sm:p-6">
                  <h4 className="text-xl font-serif text-champagne-100">
                    Steady Ground Before You Push Forward
                  </h4>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Looking at the lunar phase progression, the daily pace of the Moon, Mercury, Venus, and Saturn, and the active house weights shown in the figures, we know that today you may experience a mix of shifting emotional cues and a need for deliberate pacing. When faster bodies move ahead while steadier planets hold a firmer line, taking one practical step at a time helps you keep your focus clear, avoid rushed decisions, and make steady progress that lasts.
                  </p>
                </div>

                {checkoutError && (
                  <p className="text-xs font-mono text-red-300">{checkoutError}</p>
                )}

                {/* Subscribe CTA with Highlighted Keywords */}
                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <p className="text-sm font-serif text-slate-200">
                    Get <span className="text-champagne-300 font-medium">a new weekly query</span>,{' '}
                    <span className="text-champagne-300 font-medium">your daily horoscope</span>, and{' '}
                    <span className="text-champagne-300 font-medium">one 10-page report every week</span>.
                  </p>

                  <button
                    onClick={handleUpgrade}
                    disabled={checkoutLoading}
                    className="shrink-0 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider hover:bg-champagne-300 transition-all disabled:opacity-50"
                  >
                    {checkoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Subscribe to my daily horoscope
                  </button>
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Follow-Along CTA Button While Scrolling */}
      {!loading && !error && reading && !isSubscriber && showFloatingCta && (
        <div className="fixed bottom-5 right-5 z-30 print:hidden">
          <button
            onClick={handleUpgrade}
            disabled={checkoutLoading}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider shadow-[0_10px_30px_rgba(0,0,0,0.65)] hover:bg-champagne-300 transition-all disabled:opacity-50"
          >
            {checkoutLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            Subscribe to my daily horoscope
          </button>
        </div>
      )}
    </div>
  );
}
