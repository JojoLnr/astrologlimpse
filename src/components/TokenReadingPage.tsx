import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  Crown,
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

const FIXED_EXAMPLE_DAILY_HOROSCOPE = {
  sign: 'Aries',
  headline: 'Steady Ground Before You Push Forward',
  skyLine: 'Moon in Taurus • Mercury Direct • What does that mean for you?',
  body: 'This is a fixed sample daily horoscope preview. Instead of rushing a quick answer, focus on one practical step you can finish today and keep your commitments clear.',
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

      // Check if logged-in user has an active subscription / weekly unlock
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

      // If subscribed, load daily horoscope from pre-generated pool for the reading's sign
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

      <main className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-10 pb-24">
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
            {/* Prominent Offer + Coupled Daily Horoscope Section */}
            <section className="rounded-3xl border border-champagne-400/45 bg-gradient-to-br from-slate-900/95 via-indigo-950/50 to-slate-900/95 p-6 sm:p-8 shadow-[0_0_45px_rgba(196,163,116,0.14)] print:hidden">
              {!isSubscriber ? (
                <div className="space-y-6">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="space-y-2">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-champagne-400/15 border border-champagne-400/30 text-[11px] font-mono uppercase tracking-widest text-champagne-200">
                        <Crown className="w-3.5 h-3.5 text-champagne-300" />
                        Special Access
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-serif text-champagne-50 leading-tight">
                        $1 for 30 days, get your personalized daily horoscope
                      </h2>
                      <p className="text-[11px] font-mono text-slate-400">
                        then $10/month, cancel anytime
                      </p>
                    </div>

                    <button
                      onClick={handleUpgrade}
                      disabled={checkoutLoading}
                      className="shrink-0 inline-flex items-center justify-center gap-2 px-6 py-4 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider hover:bg-champagne-300 transition-all disabled:opacity-50"
                    >
                      {checkoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      Get Started for $1
                    </button>
                  </div>

                  {checkoutError && (
                    <p className="text-xs font-mono text-red-300">{checkoutError}</p>
                  )}

                  {/* Fixed Non-Changing Example Daily Horoscope for Non-Subscribers */}
                  <div className="rounded-2xl bg-black/45 border border-white/[0.08] p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                        Daily Horoscope Example • {FIXED_EXAMPLE_DAILY_HOROSCOPE.sign}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {FIXED_EXAMPLE_DAILY_HOROSCOPE.skyLine}
                      </span>
                    </div>
                    <h3 className="text-lg font-serif text-champagne-100">
                      {FIXED_EXAMPLE_DAILY_HOROSCOPE.headline}
                    </h3>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {FIXED_EXAMPLE_DAILY_HOROSCOPE.body}
                    </p>
                  </div>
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
          </div>
        )}
      </main>
    </div>
  );
}
