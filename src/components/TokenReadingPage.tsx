import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Clock,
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
  conclusion_json?: Record<string, unknown> | null;
  view_count?: number | null;
  first_viewed_at?: string | null;
  last_viewed_at?: string | null;
  pdf_downloaded_at?: string | null;
  created_at?: string | null;
}

interface CorePayload {
  id: string;
  edition_date?: string | null;
  zodiac_sign?: string | null;
  sections_json?: unknown;
  telemetry_json?: Record<string, unknown> | null;
  core_pdf_url?: string | null;
}

interface GetReadingByTokenResponse {
  reading: ReadingPayload;
  core: CorePayload | null;
}

interface NormalizedSection {
  title: string;
  body: string;
}

interface PdfPartItem {
  key: 'cover' | 'core' | 'conclusion';
  label: string;
  url: string;
}

interface ParsedPdfParts {
  coverUrl: string;
  coreUrl: string;
  conclUrl: string;
  parts: PdfPartItem[];
  primaryViewerUrl: string;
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
  { label: 'Waning', illum: 0.34 },
];

const HOUSE_RADAR_POINTS = [
  { label: '1st / 10th', value: 86 },
  { label: '7th / 4th', value: 74 },
  { label: '2nd / 8th', value: 65 },
];

const INTRO_SUBSCRIPTION_PRICE_ID =
  import.meta.env.VITE_STRIPE_SUBSCRIPTION_PRICE_ID ||
  'price_1U2UjIHtzNB13yyaN1rnf69N';

function normalizeSections(raw: unknown): NormalizedSection[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item, idx) => {
        if (typeof item === 'string') {
          return { title: `Section ${idx + 1}`, body: item };
        }
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          return {
            title: String(obj.title || obj.heading || `Section ${idx + 1}`),
            body: String(obj.body || obj.text || obj.content || obj.synthesis || ''),
          };
        }
        return null;
      })
      .filter((x): x is NormalizedSection => Boolean(x && (x.title || x.body)));
  }
  if (typeof raw === 'object') {
    return Object.entries(raw as Record<string, unknown>).map(([k, v]) => ({
      title: k,
      body: typeof v === 'string' ? v : JSON.stringify(v),
    }));
  }
  return [];
}

function buildFallbackBucketParts(reading?: ReadingPayload | null): {
  coverUrl: string;
  coreUrl: string;
  conclUrl: string;
} {
  const baseUrl = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const edDate = String(reading?.edition_date || '').trim();
  const signRaw = String(reading?.zodiac_sign || '').trim();
  const reqId = String(reading?.id || '').trim();

  if (!baseUrl || !edDate || !signRaw) {
    return { coverUrl: '', coreUrl: '', conclUrl: '' };
  }

  const signCap = signRaw.charAt(0).toUpperCase() + signRaw.slice(1).toLowerCase();
  const bucketRoot = `${baseUrl}/storage/v1/object/public/reading-pdfs`;

  return {
    coverUrl: reqId ? `${bucketRoot}/users/${edDate}/${reqId}_p01_cover.pdf` : '',
    coreUrl: `${bucketRoot}/cores/${edDate}/${signCap}_${edDate}_core10.pdf`,
    conclUrl: reqId ? `${bucketRoot}/users/${edDate}/${reqId}_p12_conclusion.pdf` : '',
  };
}

function resolvePdfParts(
  reading?: ReadingPayload | null,
  fallbackCoreUrl?: string | null,
): ParsedPdfParts {
  const trimmed = (reading?.pdf_url || '').trim();
  const coreFallback = (fallbackCoreUrl || '').trim();
  const status = (reading?.status || '').toLowerCase();
  const isFulfilled =
    status === 'ready' || status === 'fulfilled' || status === 'completed';

  let coverUrl = '';
  let coreUrl = '';
  let conclUrl = '';

  if (trimmed.includes('||')) {
    const [rawCover = '', rawCore = '', rawConcl = ''] = trimmed
      .split('||')
      .map((part) => part.trim());
    coverUrl = rawCover;
    coreUrl = rawCore || coreFallback;
    conclUrl = rawConcl;
  } else if (trimmed) {
    coreUrl = trimmed;
  } else if (coreFallback) {
    coreUrl = coreFallback;
  }

  if (!coverUrl && !coreUrl && !conclUrl && isFulfilled) {
    const inferred = buildFallbackBucketParts(reading);
    coverUrl = inferred.coverUrl;
    coreUrl = inferred.coreUrl;
    conclUrl = inferred.conclUrl;
  }

  const parts: PdfPartItem[] = [
    ...(coverUrl ? [{ key: 'cover' as const, label: 'Page 1 Cover', url: coverUrl }] : []),
    ...(coreUrl ? [{ key: 'core' as const, label: '10-Page Core', url: coreUrl }] : []),
    ...(conclUrl
      ? [{ key: 'conclusion' as const, label: 'Page 12 Conclusion', url: conclUrl }]
      : []),
  ];

  const primaryViewerUrl = coverUrl || coreUrl || conclUrl || '';

  return {
    coverUrl,
    coreUrl,
    conclUrl,
    parts,
    primaryViewerUrl,
  };
}

export function TokenReadingPage({
  accessToken,
  onNavigateHome,
  onNavigateDashboard,
}: TokenReadingPageProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payload, setPayload] = useState<GetReadingByTokenResponse | null>(null);
  const [selectedPartUrl, setSelectedPartUrl] = useState<string>('');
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

  const fetchedTokenRef = useRef<string>('');
  const firstSectionRef = useRef<HTMLElement | null>(null);

  const toggleLegend = (key: 'lunar' | 'pace' | 'sectors') => {
    setOpenLegends((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    let active = true;
    const cleanToken = String(accessToken || '').trim();

    async function loadReadingAndMembership() {
      if (!cleanToken || cleanToken.length < 16) {
        if (active) {
          setError('Invalid or missing reading access token.');
          setLoading(false);
        }
        return;
      }

      if (fetchedTokenRef.current === cleanToken && payload) {
        setLoading(false);
        return;
      }
      fetchedTokenRef.current = cleanToken;

      setLoading(true);
      setError('');

      const { data, error: rpcError } = await supabase.rpc('get_reading_by_token', {
        p_access_token: cleanToken,
      });

      if (!active) return;

      if (rpcError || !data) {
        setError('We could not find a reading for this link. Check the URL or visit your dashboard.');
        setLoading(false);
        return;
      }

      setPayload(data as GetReadingByTokenResponse);

      const { data: authData } = await supabase.auth.getUser();
      const authUser = authData?.user;
      if (authUser && active) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('subscription_status, weekly_unlocked_until')
          .eq('id', authUser.id)
          .maybeSingle();

        const statusVal = String(profile?.subscription_status || '').toLowerCase();
        const hasMonthly =
          statusVal === 'active' || statusVal === 'trialing' || statusVal === 'monthly';
        const hasWeekly = Boolean(
          profile?.weekly_unlocked_until &&
            new Date(String(profile.weekly_unlocked_until)).getTime() > Date.now(),
        );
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
  }, [accessToken, payload]);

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
  }, [loading, payload]);

  const sections = useMemo(
    () =>
      normalizeSections(payload?.core?.sections_json).filter(
        (sec) => sec.title.trim().toLowerCase() !== 'daily core overview',
      ),
    [payload],
  );

  const reading = payload?.reading;
  const focusText = (reading?.personal_focus || reading?.user_query || '').trim();
  const pdfParts = useMemo(
    () => resolvePdfParts(reading, payload?.core?.core_pdf_url),
    [reading, payload?.core?.core_pdf_url],
  );

  const activeViewerUrl = useMemo(() => {
    if (selectedPartUrl && pdfParts.parts.some((p) => p.url === selectedPartUrl)) {
      return selectedPartUrl;
    }
    return pdfParts.primaryViewerUrl;
  }, [selectedPartUrl, pdfParts]);

  const isReadingAvailable = useMemo(() => {
    if (!reading) return false;
    const status = (reading.status || '').toLowerCase();
    return (
      status === 'ready' ||
      status === 'fulfilled' ||
      status === 'completed' ||
      sections.length > 0 ||
      pdfParts.parts.length > 0
    );
  }, [reading, sections.length, pdfParts.parts.length]);

  const handleDownloadPdf = async () => {
    if (!reading || !isReadingAvailable) return;
    setPdfMarking(true);

    try {
      await supabase.rpc('mark_reading_pdf_downloaded', {
        p_access_token: String(accessToken || '').trim(),
      });

      const targetUrl = activeViewerUrl || pdfParts.primaryViewerUrl;
      if (targetUrl) {
        const link = document.createElement('a');
        link.href = targetUrl;
        link.download = `${(reading.zodiac_sign || 'reading').toLowerCase()}-reading.pdf`;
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
      setCheckoutError(
        err instanceof Error ? err.message : 'Could not start checkout session.',
      );
      setCheckoutLoading(false);
    }
  };

  const signLabel = reading?.zodiac_sign ? reading.zodiac_sign : 'Your Sign';
  const ctaLabel = isSubscriber
    ? 'Go to Dashboard & Daily Horoscopes'
    : 'Unlock Daily Guidance — $1 for 30 Days';

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 relative overflow-hidden">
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
            <p className="text-sm font-mono text-slate-300">Loading your reading...</p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-3xl border border-rose-500/25 bg-rose-950/20 p-8 text-center space-y-4">
            <p className="text-base text-rose-200">{error}</p>
            <button
              onClick={onNavigateDashboard}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-champagne-400 text-slate-950 font-semibold text-sm"
            >
              Go to Dashboard
            </button>
          </div>
        )}

        {!loading && !error && reading && (
          <div className="space-y-8">
            <section
              ref={firstSectionRef}
              className="rounded-3xl border border-champagne-400/20 bg-gradient-to-b from-slate-900/90 to-[#0B101B]/95 p-6 sm:p-8 shadow-2xl"
            >
              <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono uppercase tracking-[0.16em] text-champagne-300 mb-3">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{signLabel}</span>
                {reading.edition_date && (
                  <>
                    <span className="text-slate-600">•</span>
                    <span>Edition {reading.edition_date}</span>
                  </>
                )}
                {typeof reading.view_count === 'number' && (
                  <>
                    <span className="text-slate-600">•</span>
                    <span>
                      {reading.view_count} {reading.view_count === 1 ? 'visit' : 'visits'}
                    </span>
                  </>
                )}
              </div>

              {isReadingAvailable ? (
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-emerald-300 text-xs font-mono">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Reading Ready
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-display text-white">
                    Your {signLabel} reading is ready
                  </h1>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    Your analytical report is available below. Switch between your personalized
                    cover, 10-page sign core, and tailored conclusion or open any part in a new
                    tab.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-400/25 text-amber-200 text-xs font-mono">
                    <Clock className="w-3.5 h-3.5" />
                    On The Way
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-display text-white">
                    Your {signLabel} reading is on the way
                  </h1>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    We prepare each reading thoughtfully and deliver it within{' '}
                    <strong className="text-champagne-200">3 to 5 days</strong>. As soon as it is
                    ready, it will appear right here and we will also send you an email link.
                  </p>
                </div>
              )}

              <div className="mt-6 grid sm:grid-cols-3 gap-4 pt-6 border-t border-white/[0.07]">
                <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-4">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                    What You Asked Us to Look Into
                  </p>
                  <p className="text-sm text-slate-100 leading-relaxed">
                    {focusText || 'General guidance and timing for your current cycle.'}
                  </p>
                </div>

                <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-4">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                    How We Prepare Your Analysis
                  </p>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    We review current planetary cycles, lunar rhythm, and house themes alongside
                    your {signLabel} focus.
                  </p>
                </div>

                <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-4">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                    Turnaround Window
                  </p>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Typical delivery is 3 to 5 days. Bookmark this page or check your dashboard any
                    time.
                  </p>
                </div>
              </div>
            </section>

            {isReadingAvailable && pdfParts.parts.length > 0 && (
              <section className="rounded-3xl border border-champagne-400/25 bg-slate-900/75 p-6 sm:p-8 space-y-4 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono uppercase tracking-[0.18em] text-champagne-300">
                      Analytical Report PDFs
                    </p>
                    <h2 className="text-xl font-display text-white mt-0.5">
                      {signLabel} Report Viewer
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {pdfParts.parts.map((part) => {
                      const isSelected = activeViewerUrl === part.url;
                      return (
                        <button
                          key={part.key}
                          type="button"
                          onClick={() => setSelectedPartUrl(part.url)}
                          className={`px-3 py-2 rounded-xl border text-xs font-mono transition-colors ${
                            isSelected
                              ? 'bg-champagne-400/20 border-champagne-300/60 text-champagne-100'
                              : 'bg-white/[0.04] border-white/[0.1] text-slate-300 hover:bg-white/[0.08]'
                          }`}
                        >
                          {part.label}
                        </button>
                      );
                    })}

                    {activeViewerUrl && (
                      <a
                        href={activeViewerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-slate-200 hover:bg-white/[0.08] transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-champagne-300" />
                        Open Tab
                      </a>
                    )}

                    <button
                      onClick={handleDownloadPdf}
                      disabled={pdfMarking}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-champagne-400 text-slate-950 font-semibold text-xs font-mono hover:bg-champagne-300 transition-colors disabled:opacity-50"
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

                {activeViewerUrl && (
                  <div className="rounded-2xl overflow-hidden border border-white/[0.1] bg-[#090D16]">
                    <iframe
                      key={activeViewerUrl}
                      src={activeViewerUrl}
                      title={`${signLabel} Astrology Report`}
                      className="w-full h-[78vh] min-h-[560px]"
                    />
                  </div>
                )}
              </section>
            )}

            <section className="rounded-3xl border border-white/[0.08] bg-slate-900/65 p-6 sm:p-8 space-y-6">
              <div>
                <p className="text-xs font-mono uppercase tracking-[0.18em] text-champagne-300">
                  Daily Reading
                </p>
                <h2 className="text-xl font-display text-white mt-1">
                  Sky Rhythm &amp; Timing Notes
                </h2>
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-white/[0.07] bg-[#0B101B]/80 p-4 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-mono uppercase tracking-wider text-champagne-300 mb-3">
                      Lunar Phase Arc
                    </p>
                    <div className="grid grid-cols-4 gap-2 text-center py-2">
                      {LUNAR_PHASE_STOPS.map((stop) => (
                        <div key={stop.label} className="space-y-1">
                          <div className="w-8 h-8 rounded-full mx-auto border border-champagne-300/40 bg-slate-900 flex items-center justify-center text-[10px] font-mono text-champagne-200">
                            {Math.round(stop.illum * 100)}%
                          </div>
                          <p className="text-[11px] text-slate-300">{stop.label}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => toggleLegend('lunar')}
                      className="w-full flex items-center justify-between text-xs font-mono text-champagne-300 hover:text-champagne-100"
                    >
                      <span>Why we track this</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-300 ${
                          openLegends.lunar ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <div
                      className={`grid transition-all duration-500 ease-out ${
                        openLegends.lunar ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <p className="pt-1.5 text-xs text-slate-300 leading-relaxed text-left">
                          Lunar illumination shows how emotional sensitivity and visibility shift across
                          the cycle so you can time outreach versus quiet rest.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.07] bg-[#0B101B]/80 p-4 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-mono uppercase tracking-wider text-champagne-300 mb-3">
                      Planetary Pace
                    </p>
                    <div className="space-y-2.5">
                      {PLANET_PACE_METRICS.map((m) => (
                        <div key={m.body} className="space-y-1">
                          <div className="flex justify-between text-xs font-mono">
                            <span className="text-slate-200">{m.body}</span>
                            <span className="text-champagne-200">{m.rate}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-champagne-400/80"
                              style={{ width: `${m.posPct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => toggleLegend('pace')}
                      className="w-full flex items-center justify-between text-xs font-mono text-champagne-300 hover:text-champagne-100"
                    >
                      <span>How to read speed</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-300 ${
                          openLegends.pace ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <div
                      className={`grid transition-all duration-500 ease-out ${
                        openLegends.pace ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <p className="pt-1.5 text-xs text-slate-300 leading-relaxed text-left">
                          Faster daily motion signals shifting day-to-day mood and conversations, while
                          slower bodies set longer-lasting background pressure.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.07] bg-[#0B101B]/80 p-4 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-mono uppercase tracking-wider text-champagne-300 mb-3">
                      House Axis Emphasis
                    </p>
                    <div className="space-y-2.5">
                      {HOUSE_RADAR_POINTS.map((pt) => (
                        <div key={pt.label} className="space-y-1">
                          <div className="flex justify-between text-xs font-mono">
                            <span className="text-slate-200">{pt.label}</span>
                            <span className="text-sky-300">{pt.value}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-sky-400/80"
                              style={{ width: `${pt.value}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => toggleLegend('sectors')}
                      className="w-full flex items-center justify-between text-xs font-mono text-champagne-300 hover:text-champagne-100"
                    >
                      <span>Life areas covered</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-300 ${
                          openLegends.sectors ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <div
                      className={`grid transition-all duration-500 ease-out ${
                        openLegends.sectors
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <p className="pt-1.5 text-xs text-slate-300 leading-relaxed text-left">
                          This web plots relative weight across three house pairs: 1st/10th (self and
                          direction), 7th/4th (relationships and home base), and 2nd/8th (resources
                          and shared value). We look at it to see which life areas carry stronger
                          emphasis so you know where your attention goes first.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-champagne-400/25 bg-gradient-to-r from-slate-900/95 via-[#11192C] to-slate-900/95 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
              <div className="space-y-1.5 max-w-xl">
                <p className="text-xs font-mono uppercase tracking-[0.18em] text-champagne-300">
                  Ongoing Guidance
                </p>
                <h2 className="text-xl font-display text-white">
                  {isSubscriber
                    ? 'Your daily guidance pass is active'
                    : 'Stay aligned with daily horoscopes & timing'}
                </h2>
                <p className="text-sm text-slate-300">
                  {isSubscriber
                    ? 'Open your dashboard to read daily updates and check your readings.'
                    : 'Start with $1 for 30 days, then $10/month. Cancel anytime from your account.'}
                </p>
                {checkoutError && <p className="text-xs text-rose-300 pt-1">{checkoutError}</p>}
              </div>

              <button
                onClick={isSubscriber ? onNavigateDashboard : handleUpgrade}
                disabled={checkoutLoading}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-champagne-400 text-slate-950 font-semibold text-sm hover:bg-champagne-300 transition-all shrink-0 disabled:opacity-50"
              >
                {checkoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {ctaLabel}
              </button>
            </section>
          </div>
        )}
      </main>

      {!loading && !error && reading && pastFirstSection && (
        <div className="fixed bottom-5 right-5 z-40 print:hidden">
          <button
            onClick={isSubscriber ? onNavigateDashboard : handleUpgrade}
            disabled={checkoutLoading}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-champagne-400 text-slate-950 font-semibold text-xs sm:text-sm shadow-2xl border border-champagne-200/50 hover:bg-champagne-300 transition-all disabled:opacity-50"
          >
            {checkoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{ctaLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
}
