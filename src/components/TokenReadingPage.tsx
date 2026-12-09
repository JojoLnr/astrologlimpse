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

interface DailyTemplateRow {
  title?: string | null;
  sky_strip_json?: unknown;
  payload_json?: unknown;
}

const HOUSE_SECTORS = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'H8', 'H9', 'H10', 'H11', 'H12'];
const HIGHLIGHTED_SECTORS = new Set([2, 3, 7]); // H3, H4, H8 active arc accents

const ARC_WAVE_PATH =
  'M 12 68 C 42 68, 52 22, 88 22 C 124 22, 134 62, 168 62 C 202 62, 214 18, 250 18 C 282 18, 296 54, 328 46';

const PAST_EXAMPLE_DAILY_READING = {
  dateLabel: 'Past Reading Example • Monday, November 12, 2024',
  headline: 'Steady Ground Before You Push Forward',
  skyLine: 'Past Sky Snapshot • Moon & Transit Rhythm',
  body: 'This is a past daily reading example from Monday, November 12, 2024. On days like this, following one practical step at a time builds stronger momentum than rushing ahead—and your own full daily reading maps today’s exact sky shift to your sign.',
};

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

function extractTemplateText(row: DailyTemplateRow | null): { title: string; body: string } | null {
  if (!row) return null;
  const fallbackTitle = row.title?.trim() || 'Daily Horoscope';

  if (row.payload_json && typeof row.payload_json === 'object' && !Array.isArray(row.payload_json)) {
    const payload = row.payload_json as Record<string, unknown>;
    const body =
      formatValue(payload.body) ||
      formatValue(payload.horoscope) ||
      formatValue(payload.text) ||
      formatValue(payload.summary) ||
      formatValue(payload);
    if (body) {
      return { title: fallbackTitle, body };
    }
  }

  if (typeof row.payload_json === 'string' && row.payload_json.trim()) {
    return { title: fallbackTitle, body: row.payload_json };
  }

  return null;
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
  const [memberHoroscope, setMemberHoroscope] = useState<{ title: string; body: string } | null>(null);
  const [showFloatingCta, setShowFloatingCta] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      const winHeight = window.innerHeight;
      const nearBottom = scrollY + winHeight > docHeight - 360;
      setShowFloatingCta(scrollY > 260 && !nearBottom);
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

      let activeSub = false;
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

        activeSub = Boolean(hasMonthly || hasWeekly);
        setIsSubscriber(activeSub);
      }

      if (activeSub && parsed.reading.zodiac_sign && active) {
        const dayOfYear = Math.floor(
          (Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000,
        );
        const slotIndex = (dayOfYear % 10) + 1;

        const { data: templateRow } = await supabase
          .from('horoscope_templates')
          .select('title, sky_strip_json, payload_json')
          .eq('zodiac_sign', parsed.reading.zodiac_sign)
          .eq('cadence', 'daily')
          .eq('slot_index', slotIndex)
          .maybeSingle();

        if (active) {
          setMemberHoroscope(extractTemplateText(templateRow as DailyTemplateRow | null));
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
            {/* 1. What the Daily Horoscope Is + What's Included */}
            <section className="rounded-3xl border border-champagne-400/45 bg-gradient-to-br from-slate-900/95 via-indigo-950/50 to-slate-900/95 p-6 sm:p-8 shadow-[0_0_45px_rgba(196,163,116,0.14)] print:hidden">
              {!isSubscriber ? (
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="space-y-2.5 max-w-2xl">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      What the Daily Horoscope Covers
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-serif text-champagne-50 leading-tight">
                      Your daily sky check-in built around {reading.zodiac_sign}
                    </h2>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Each day’s horoscope tracks key planetary shifts, highlights which life areas are most active for you, and gives a clear takeaway on timing and focus so you know how today’s sky applies to you.
                    </p>
                  </div>

                  <button
                    onClick={handleUpgrade}
                    disabled={checkoutLoading}
                    className="shrink-0 inline-flex items-center justify-center gap-2 px-6 py-4 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider hover:bg-champagne-300 transition-all disabled:opacity-50"
                  >
                    {checkoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Unlock Daily Horoscope
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest text-champagne-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      Daily Horoscope • {reading.zodiac_sign}
                    </span>
                    {reading.edition_date && (
                      <span className="text-xs font-mono text-slate-400">
                        {reading.edition_date}
                      </span>
                    )}
                  </div>

                  <h2 className="text-2xl font-serif text-champagne-50">
                    {memberHoroscope?.title || `${reading.zodiac_sign} Daily Horoscope`}
                  </h2>
                  <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                    {memberHoroscope?.body ||
                      `Your daily horoscope for ${reading.zodiac_sign} is active. Check back for today's sign update.`}
                  </p>
                </div>
              )}

              {checkoutError && (
                <p className="mt-3 text-xs font-mono text-red-300">{checkoutError}</p>
              )}
            </section>

            {/* 2. Standout "Reading Is on the Way" + Your Query */}
            <section className="rounded-3xl border border-champagne-400/30 bg-slate-900/70 backdrop-blur-xl p-6 sm:p-10 space-y-5">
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

              <div className="space-y-2">
                <h1 className="text-3xl sm:text-4xl font-serif font-light text-champagne-50">
                  {isReadingAvailable
                    ? `Your ${reading.zodiac_sign} reading is ready`
                    : `Your ${reading.zodiac_sign} reading is on the way`}
                </h1>
                <p className="text-sm sm:text-base text-champagne-200/95">
                  {isReadingAvailable
                    ? 'Your full reading is available below and ready to download.'
                    : 'We are preparing your reading now — check your inbox so you don’t miss it when it arrives.'}
                </p>
              </div>

              <div className="rounded-2xl bg-black/50 border border-white/[0.08] p-5 space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-widest text-slate-400">
                  Your Query
                </p>
                <p className="text-base sm:text-lg text-slate-100 font-serif leading-relaxed">
                  {focusText ? `“${focusText}”` : 'Your personal reading request'}
                </p>
              </div>
            </section>

            {/* 3. Plain-Language Explanations of the Figures */}
            <section className="rounded-3xl border border-champagne-400/20 bg-slate-900/55 p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-champagne-400/20 pb-3">
                <span className="text-xs font-mono uppercase tracking-widest text-champagne-200">
                  How We Read the Sky • {reading.zodiac_sign}
                </span>
                <span className="text-[11px] font-mono text-champagne-300/80">
                  Visual Guide
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                {/* Circular 12-House Wheel + What It Means */}
                <div className="rounded-2xl bg-[#070b14] border border-champagne-400/25 p-5 space-y-4">
                  <div className="flex flex-col items-center justify-center">
                    <svg viewBox="0 0 220 220" className="w-44 h-44 overflow-visible">
                      <circle
                        cx="110"
                        cy="110"
                        r="86"
                        fill="none"
                        stroke="rgba(226, 194, 138, 0.25)"
                        strokeWidth="1.2"
                      />
                      <circle
                        cx="110"
                        cy="110"
                        r="56"
                        fill="none"
                        stroke="rgba(226, 194, 138, 0.2)"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx="110"
                        cy="110"
                        r="24"
                        fill="rgba(226, 194, 138, 0.08)"
                        stroke="rgba(226, 194, 138, 0.45)"
                        strokeWidth="1.2"
                      />

                      {HOUSE_SECTORS.map((label, i) => {
                        const startAngle = (i * 30 - 90) * (Math.PI / 180);
                        const endAngle = ((i + 1) * 30 - 90) * (Math.PI / 180);
                        const midAngle = ((i + 0.5) * 30 - 90) * (Math.PI / 180);

                        const rOuter = HIGHLIGHTED_SECTORS.has(i) ? 84 : 72;
                        const rInner = 24;

                        const x1 = 110 + rInner * Math.cos(startAngle);
                        const y1 = 110 + rInner * Math.sin(startAngle);
                        const x2 = 110 + rOuter * Math.cos(startAngle);
                        const y2 = 110 + rOuter * Math.sin(startAngle);
                        const x3 = 110 + rOuter * Math.cos(endAngle);
                        const y3 = 110 + rOuter * Math.sin(endAngle);
                        const x4 = 110 + rInner * Math.cos(endAngle);
                        const y4 = 110 + rInner * Math.sin(endAngle);

                        const lx = 110 + 99 * Math.cos(midAngle);
                        const ly = 110 + 99 * Math.sin(midAngle);

                        const isActive = HIGHLIGHTED_SECTORS.has(i);

                        return (
                          <g key={label}>
                            <path
                              d={`M ${x1} ${y1} L ${x2} ${y2} A ${rOuter} ${rOuter} 0 0 1 ${x3} ${y3} L ${x4} ${y4} A ${rInner} ${rInner} 0 0 0 ${x1} ${y1} Z`}
                              fill={
                                isActive
                                  ? 'rgba(212, 168, 106, 0.34)'
                                  : 'rgba(148, 163, 184, 0.09)'
                              }
                              stroke={
                                isActive
                                  ? 'rgba(240, 208, 152, 0.85)'
                                  : 'rgba(148, 163, 184, 0.25)'
                              }
                              strokeWidth="0.9"
                            />
                            <text
                              x={lx}
                              y={ly}
                              textAnchor="middle"
                              dominantBaseline="central"
                              className="fill-slate-300 text-[8.5px] font-mono"
                            >
                              {label}
                            </text>
                          </g>
                        );
                      })}

                      <text
                        x="110"
                        y="110"
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="fill-champagne-200 text-[9.5px] font-mono font-semibold"
                      >
                        {reading.zodiac_sign.slice(0, 3).toUpperCase()}
                      </text>
                    </svg>
                  </div>

                  <div className="space-y-1.5 border-t border-white/[0.06] pt-3">
                    <p className="text-xs font-mono uppercase tracking-wider text-champagne-200">
                      What This Wheel Shows
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      This wheel divides the sky into 12 house sectors around your sign. By watching which sectors light up, you can see which parts of your life are carrying extra focus right now.
                    </p>
                  </div>
                </div>

                {/* Transit Amplitude Wave + What It Means */}
                <div className="rounded-2xl bg-[#070b14] border border-champagne-400/25 p-5 space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>Transit Amplitude Curve</span>
                      <span className="text-champagne-200">Movement & Peaks</span>
                    </div>

                    <svg viewBox="0 0 340 84" className="w-full h-24 overflow-visible">
                      <defs>
                        <linearGradient id="astroArcFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="rgba(212, 168, 106, 0.38)" />
                          <stop offset="100%" stopColor="rgba(212, 168, 106, 0.02)" />
                        </linearGradient>
                      </defs>
                      <line
                        x1="10"
                        y1="72"
                        x2="330"
                        y2="72"
                        stroke="rgba(148, 163, 184, 0.22)"
                        strokeWidth="1"
                      />
                      <path
                        d={`${ARC_WAVE_PATH} L 328 72 L 12 72 Z`}
                        fill="url(#astroArcFill)"
                      />
                      <path
                        d={ARC_WAVE_PATH}
                        fill="none"
                        stroke="#e5be7b"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                      <circle cx="88" cy="22" r="4" fill="#f7e2b8" />
                      <circle cx="250" cy="18" r="4" fill="#f7e2b8" />
                    </svg>
                  </div>

                  <div className="space-y-1.5 border-t border-white/[0.06] pt-3">
                    <p className="text-xs font-mono uppercase tracking-wider text-champagne-200">
                      What This Wave Shows
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      This wave traces how planetary movement builds and eases over time. Following the peaks and dips helps you spot when energy is building up versus when it’s better to pace yourself.
                    </p>
                  </div>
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

            {/* 4. Past-Date Daily Reading Example + Direct "You" CTA */}
            {!isSubscriber && (
              <section className="rounded-3xl border border-champagne-400/35 bg-gradient-to-br from-slate-900/95 via-indigo-950/45 to-slate-900/95 p-6 sm:p-8 space-y-6 print:hidden">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                      {PAST_EXAMPLE_DAILY_READING.dateLabel}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {PAST_EXAMPLE_DAILY_READING.skyLine}
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-serif text-champagne-50">
                    {PAST_EXAMPLE_DAILY_READING.headline}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {PAST_EXAMPLE_DAILY_READING.body}
                  </p>
                </div>

                <div className="pt-4 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <p className="text-sm font-serif text-champagne-100">
                    Want your own full daily reading for today’s sky? Unlock it for yourself now.
                  </p>

                  <button
                    onClick={handleUpgrade}
                    disabled={checkoutLoading}
                    className="shrink-0 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider hover:bg-champagne-300 transition-all disabled:opacity-50"
                  >
                    {checkoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Unlock Daily Horoscope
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
            Unlock Daily Horoscope
          </button>
        </div>
      )}
    </div>
  );
}
