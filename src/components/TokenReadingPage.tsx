import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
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

const FIXED_PREVIEW_METRICS = [
  { label: 'Lunar Phase Arc', reading: '78% Waxing Gibbous', widthPct: 78 },
  { label: 'Aspect Orb Precision', reading: '1.4° Exact Window', widthPct: 86 },
  { label: 'Solar Sector Resonance', reading: 'House V / IX Axis', widthPct: 68 },
  { label: 'Transit Velocity Index', reading: '0.94°/day Direct', widthPct: 74 },
];

const ORBITAL_WAVE_POINTS = [28, 44, 62, 51, 79, 88, 66, 73, 58, 84, 91, 76];

const SAMPLE_DAILY_HOROSCOPE_GLIMPSE = {
  headline: 'Measured Momentum & Clearer Timing',
  skyLine: 'Moon in Taurus • Mercury Direct • What does that mean for you?',
  body: 'A glimpse of how a daily dispatch reads: steady grounding favors practical follow-through over impulse. Full daily dispatches map each day’s primary sky shift to your sign’s active house rhythm.',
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

  const sections = useMemo(() => normalizeSections(payload?.core?.sections_json), [payload]);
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
            {/* Top Primary CTA (Option A) + Subscriber Daily Horoscope */}
            <section className="rounded-3xl border border-champagne-400/45 bg-gradient-to-br from-slate-900/95 via-indigo-950/50 to-slate-900/95 p-6 sm:p-8 shadow-[0_0_45px_rgba(196,163,116,0.14)] print:hidden">
              {!isSubscriber ? (
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      Daily Dispatch
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-serif text-champagne-50 leading-tight">
                      Receive your own tailored horoscope every day
                    </h2>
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

            {/* Reading Header & Request Description */}
            <section className="rounded-3xl border border-white/[0.08] bg-slate-900/65 backdrop-blur-xl p-6 sm:p-10">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-champagne-400/10 border border-champagne-400/25 text-[11px] font-mono uppercase tracking-widest text-champagne-200">
                  <Sparkles className="w-3.5 h-3.5" />
                  {reading.zodiac_sign}
                </span>

                {reading.edition_date && (
                  <span className="text-xs font-mono text-slate-400">
                    Edition: {reading.edition_date}
                  </span>
                )}
              </div>

              <h1 className="text-3xl sm:text-5xl font-serif font-light text-champagne-50 mb-4">
                {reading.zodiac_sign} Reading
              </h1>

              <div className="rounded-2xl bg-black/40 border border-white/[0.06] p-4 sm:p-5 space-y-2">
                <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                  {focusText
                    ? `This is the request you made: "${focusText}".`
                    : 'This is the celestial reading request you submitted.'}{' '}
                  {isReadingAvailable
                    ? 'Your reading is ready below.'
                    : 'It will be ready shortly.'}
                </p>
              </div>
            </section>

            {/* Analytical Celestial Matrix & Harmonic Curve (Adds depth & visual rhythm) */}
            <section className="rounded-3xl border border-white/[0.08] bg-slate-900/50 p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
                <span className="text-xs font-mono uppercase tracking-widest text-champagne-200">
                  Celestial Telemetry & Harmonic Curve • {reading.zodiac_sign}
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  Sample Signal Matrix
                </span>
              </div>

              <div className="rounded-2xl bg-black/45 border border-white/[0.06] p-4">
                <div className="flex items-end justify-between gap-1.5 sm:gap-2.5 h-24 pt-2">
                  {ORBITAL_WAVE_POINTS.map((val, idx) => (
                    <div
                      key={idx}
                      className="flex-1 flex flex-col items-center justify-end h-full gap-1.5"
                    >
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-indigo-500/40 via-champagne-400/75 to-champagne-200/90"
                        style={{ height: `${val}%` }}
                      />
                      <span className="text-[9px] font-mono text-slate-500 hidden sm:inline">
                        D{idx + 1}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {FIXED_PREVIEW_METRICS.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl bg-black/35 border border-white/[0.06] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <span className="text-slate-300">{item.label}</span>
                      <span className="text-champagne-200">{item.reading}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-champagne-400/80"
                        style={{ width: `${item.widthPct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                These figures illustrate how planetary motion and house alignment are mapped—subscribe to unlock the full daily interpretation and timing breakdown for your sign.
              </p>
            </section>

            {/* Shared Sign Reading Sections */}
            {isReadingAvailable ? (
              <section className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-champagne-300">
                  <BookOpen className="w-4 h-4" />
                  Your Reading
                </div>

                {sections.length > 0 ? (
                  sections.map((sec, idx) => (
                    <article
                      key={`${sec.title}-${idx}`}
                      className="rounded-2xl border border-white/[0.08] bg-slate-900/50 p-6"
                    >
                      <h3 className="text-xl font-serif text-champagne-100 mb-2.5">{sec.title}</h3>
                      <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                        {sec.body}
                      </p>
                    </article>
                  ))
                ) : (
                  <div className="rounded-2xl border border-white/[0.08] bg-slate-900/50 p-6 text-sm font-mono text-slate-400">
                    Reading sections are available for download above.
                  </div>
                )}
              </section>
            ) : (
              <section className="rounded-3xl border border-white/[0.08] bg-slate-900/45 p-6 sm:p-8 text-center">
                <p className="text-base font-serif text-champagne-100 mb-1.5">
                  Reading In Preparation
                </p>
                <p className="text-xs sm:text-sm font-mono text-slate-400">
                  This is the request you made{focusText ? `: "${focusText}"` : ''}. It will be ready shortly.
                </p>
              </section>
            )}

            {/* Bottom Daily Horoscope Glimpse + Second CTA for Non-Subscribers */}
            {!isSubscriber && (
              <section className="rounded-3xl border border-champagne-400/35 bg-gradient-to-br from-slate-900/95 via-indigo-950/45 to-slate-900/95 p-6 sm:p-8 space-y-6 print:hidden">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                      Daily Horoscope Glimpse • {reading.zodiac_sign}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {SAMPLE_DAILY_HOROSCOPE_GLIMPSE.skyLine}
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-serif text-champagne-50">
                    {SAMPLE_DAILY_HOROSCOPE_GLIMPSE.headline}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {SAMPLE_DAILY_HOROSCOPE_GLIMPSE.body}
                  </p>
                </div>

                <div className="pt-4 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <p className="text-sm font-serif text-champagne-100">
                    Ready to get your tailored daily horoscope every day?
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
