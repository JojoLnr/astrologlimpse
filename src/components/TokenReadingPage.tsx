import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Crown,
  ExternalLink,
  Home,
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
  onNavigateDaily?: () => void;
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

interface ParsedPdfParts {
  coverUrl: string;
  coreUrl: string;
  conclUrl: string;
  allUrls: string[];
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
  import.meta.env.VITE_STRIPE_SUBSCRIPTION_PRICE_ID || 'price_1U2UjIHtzNB13yyaN1rnf69N';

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

function resolvePdfParts(
  pdfUrl?: string | null,
  corePdfUrl?: string | null,
): ParsedPdfParts {
  const trimmed = String(pdfUrl || '').trim();
  const coreFallback = String(corePdfUrl || '').trim();

  if (trimmed.includes('||')) {
    const [rawCover = '', rawCore = '', rawConcl = ''] = trimmed
      .split('||')
      .map((s) => s.trim());
    const coverUrl = rawCover;
    const coreUrl = rawCore || coreFallback;
    const conclUrl = rawConcl;
    const allUrls = [coverUrl, coreUrl, conclUrl].filter(Boolean);
    return {
      coverUrl,
      coreUrl,
      conclUrl,
      allUrls,
      primaryViewerUrl: allUrls[0] || '',
    };
  }

  const singleUrl = trimmed || coreFallback;
  return {
    coverUrl: '',
    coreUrl: singleUrl,
    conclUrl: '',
    allUrls: singleUrl ? [singleUrl] : [],
    primaryViewerUrl: singleUrl,
  };
}

interface SmoothReportStageProps {
  url: string;
  label: string;
  pageCountHint: number;
}

function SmoothReportStage({ url, label, pageCountHint }: SmoothReportStageProps) {
  const [pageNo, setPageNo] = useState<number>(1);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPageNo(1);
  }, [url]);

  const goToPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, Math.min(nextPage, pageCountHint));
      setPageNo(clamped);
    },
    [pageCountHint],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        goToPage(pageNo - 1);
      } else if (e.key === 'ArrowRight') {
        goToPage(pageNo + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pageNo, goToPage]);

  const viewerSrc = useMemo(() => {
    const sep = url.includes('#') ? '&' : '#';
    return `${url}${sep}page=${pageNo}&toolbar=0&navpanes=0&scrollbar=0&view=FitH`;
  }, [url, pageNo]);

  return (
    <div className="space-y-4">
      <div
        ref={stageRef}
        className="relative rounded-2xl border border-white/[0.08] bg-[#070B14] overflow-hidden"
      >
        <iframe
          key={`${url}-p${pageNo}`}
          src={viewerSrc}
          title={`${label} — Page ${pageNo}`}
          className="w-full h-[720px] bg-[#070B14] border-0 block"
        />

        {pageCountHint > 1 && (
          <>
            <button
              type="button"
              onClick={() => goToPage(pageNo - 1)}
              disabled={pageNo <= 1}
              aria-label="Previous page"
              className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-midnight-950/90 border border-champagne-400/25 text-champagne-100 hover:border-champagne-400/50 disabled:opacity-30 transition-all absolute left-4 top-1/2 -translate-y-1/2 shadow-lg"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => goToPage(pageNo + 1)}
              disabled={pageNo >= pageCountHint}
              aria-label="Next page"
              className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-midnight-950/90 border border-champagne-400/25 text-champagne-100 hover:border-champagne-400/50 disabled:opacity-30 transition-all absolute right-4 top-1/2 -translate-y-1/2 shadow-lg"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {pageCountHint > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => goToPage(pageNo - 1)}
              disabled={pageNo <= 1}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.03] border border-white/[0.1] text-xs font-mono text-slate-200 hover:border-champagne-400/35 disabled:opacity-35 transition-all"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <span className="px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.06] text-xs font-mono text-champagne-200">
              Page {pageNo} / {pageCountHint}
            </span>
            <button
              type="button"
              onClick={() => goToPage(pageNo + 1)}
              disabled={pageNo >= pageCountHint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.03] border border-white/[0.1] text-xs font-mono text-slate-200 hover:border-champagne-400/35 disabled:opacity-35 transition-all"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-xs font-mono text-slate-400">
            Use Prev/Next or left/right arrow keys to step through pages
          </p>
        </div>
      )}
    </div>
  );
}

export function TokenReadingPage({
  accessToken,
  onNavigateHome,
  onNavigateDashboard,
  onNavigateDaily,
}: TokenReadingPageProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payload, setPayload] = useState<GetReadingByTokenResponse | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [isSubscriber, setIsSubscriber] = useState(false);
  const [pastFirstSection, setPastFirstSection] = useState(false);
  const [activeViewerPart, setActiveViewerPart] = useState<'cover' | 'core' | 'concl'>(
    'cover',
  );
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

  const checkUserSubscription = useCallback(async (userId?: string | null) => {
    if (!userId) {
      setIsSubscriber(false);
      return;
    }
    const { data: profile } = await supabase
      .from('profiles')
      .select('subscription_status, weekly_unlocked_until')
      .eq('id', userId)
      .maybeSingle();

    const statusVal = String(profile?.subscription_status || '').toLowerCase();
    const hasMonthly =
      statusVal === 'active' || statusVal === 'trialing' || statusVal === 'monthly';
    const hasWeekly = Boolean(
      profile?.weekly_unlocked_until &&
        new Date(String(profile.weekly_unlocked_until)).getTime() > Date.now(),
    );
    setIsSubscriber(Boolean(hasMonthly || hasWeekly));
  }, []);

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
        setError(
          'We could not find a reading for this link. Check the URL or visit your dashboard.',
        );
        setLoading(false);
        return;
      }

      setPayload(data as GetReadingByTokenResponse);

      const { data: authData } = await supabase.auth.getUser();
      if (active) {
        await checkUserSubscription(authData?.user?.id ?? null);
      }

      if (active) {
        setLoading(false);
      }
    }

    void loadReadingAndMembership();

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        void checkUserSubscription(session?.user?.id ?? null);
      }
    });

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, [accessToken, payload, checkUserSubscription]);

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
    () => resolvePdfParts(reading?.pdf_url, payload?.core?.core_pdf_url),
    [reading?.pdf_url, payload?.core?.core_pdf_url],
  );

  useEffect(() => {
    if (pdfParts.coverUrl) {
      setActiveViewerPart('cover');
    } else if (pdfParts.coreUrl) {
      setActiveViewerPart('core');
    } else if (pdfParts.conclUrl) {
      setActiveViewerPart('concl');
    }
  }, [pdfParts.coverUrl, pdfParts.coreUrl, pdfParts.conclUrl]);

  const activePartUrl = useMemo(() => {
    if (activeViewerPart === 'cover' && pdfParts.coverUrl) return pdfParts.coverUrl;
    if (activeViewerPart === 'core' && pdfParts.coreUrl) return pdfParts.coreUrl;
    if (activeViewerPart === 'concl' && pdfParts.conclUrl) return pdfParts.conclUrl;
    return pdfParts.primaryViewerUrl;
  }, [activeViewerPart, pdfParts]);

  const activePartLabel = useMemo(() => {
    if (activeViewerPart === 'cover') return 'Page 1 Cover';
    if (activeViewerPart === 'core') return '10-Page Core';
    if (activeViewerPart === 'concl') return 'Page 12 Conclusion';
    return 'Report';
  }, [activeViewerPart]);

  const activePageCountHint = useMemo(() => {
    if (activeViewerPart === 'core') return 10;
    if (activeViewerPart === 'cover' || activeViewerPart === 'concl') return 1;
    return 12;
  }, [activeViewerPart]);

  const isReadingAvailable = useMemo(() => {
    if (!reading) return false;
    const status = (reading.status || '').toLowerCase();
    return (
      status === 'ready' ||
      status === 'fulfilled' ||
      status === 'completed' ||
      sections.length > 0 ||
      pdfParts.allUrls.length > 0
    );
  }, [reading, sections.length, pdfParts.allUrls.length]);

  const handleUpgrade = async () => {
    if (isSubscriber) {
      if (onNavigateDaily) {
        onNavigateDaily();
      } else {
        onNavigateDashboard();
      }
      return;
    }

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

  if (loading) {
    return (
      <div className="relative min-h-screen text-slate-100 flex items-center justify-center p-4">
        <StarryBackground />
        <div className="relative z-10 flex flex-col items-center gap-3 text-slate-300">
          <Loader2 className="w-7 h-7 animate-spin text-champagne-300" />
          <p className="text-sm font-mono tracking-wide">Loading your cosmic reading...</p>
        </div>
      </div>
    );
  }

  if (error || !reading) {
    return (
      <div className="relative min-h-screen text-slate-100 flex items-center justify-center p-4">
        <StarryBackground />
        <div className="relative z-10 max-w-md w-full rounded-3xl border border-white/[0.1] bg-slate-900/80 backdrop-blur-xl p-8 text-center space-y-5">
          <Compass className="w-10 h-10 text-champagne-300 mx-auto" />
          <h1 className="text-2xl font-serif text-champagne-50">Reading Link Unavailable</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            {error || 'This reading link could not be loaded.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={onNavigateDashboard}
              className="px-5 py-2.5 rounded-xl bg-champagne-300 text-midnight-950 text-xs font-mono uppercase tracking-wider font-semibold hover:bg-champagne-200 transition-colors"
            >
              Go to Dashboard
            </button>
            <button
              type="button"
              onClick={onNavigateHome}
              className="px-5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-slate-200 text-xs font-mono uppercase tracking-wider hover:bg-white/[0.08] transition-colors"
            >
              Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const conclusionData =
    reading.conclusion_json && typeof reading.conclusion_json === 'object'
      ? reading.conclusion_json
      : null;

  return (
    <div className="relative min-h-screen text-slate-100 pb-24">
      <StarryBackground />

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
        {/* Top Navigation: Left goes to Dashboard, Right goes to Home */}
        <header className="flex items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
          <button
            type="button"
            onClick={onNavigateDashboard}
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-slate-300 hover:text-champagne-200 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-champagne-300" />
            Dashboard
          </button>

          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.03] border border-white/[0.1] text-xs font-mono text-slate-200 hover:border-champagne-400/35 hover:text-champagne-100 transition-all"
          >
            <Home className="w-3.5 h-3.5 text-champagne-300" />
            Home
          </button>
        </header>

        {/* Main Reading Header Card */}
        <section
          ref={firstSectionRef}
          className="rounded-3xl border border-white/[0.08] bg-slate-900/65 backdrop-blur-xl p-6 sm:p-8 space-y-4"
        >
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono uppercase tracking-widest text-champagne-300">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              {signLabel}
            </span>
            {reading.edition_date && (
              <>
                <span className="text-slate-600">•</span>
                <span className="text-slate-300">EDITION {reading.edition_date}</span>
              </>
            )}
          </div>

          <div>
            {isReadingAvailable ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono bg-emerald-500/10 border border-emerald-400/25 text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Reading Ready
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono bg-amber-500/10 border border-amber-400/25 text-amber-300">
                <Clock className="w-3.5 h-3.5" />
                In Preparation
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-serif text-champagne-50 tracking-tight">
            {isReadingAvailable
              ? `Your ${signLabel} reading is ready`
              : `Your ${signLabel} reading is being prepared`}
          </h1>

          <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
            {isReadingAvailable
              ? 'Step through your report pages below or switch between your cover, 10-page core, and conclusion.'
              : 'Your celestial telemetry is being synthesized. Check back shortly or open your dashboard.'}
          </p>

          {focusText && (
            <div className="rounded-2xl bg-black/35 border border-white/[0.06] px-4 py-3">
              <p className="text-[11px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                Your Question / Focus
              </p>
              <p className="text-sm text-champagne-50">{focusText}</p>
            </div>
          )}
        </section>

        {/* Report Viewer */}
        {activePartUrl && (
          <section className="rounded-3xl border border-white/[0.08] bg-slate-900/65 backdrop-blur-xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                  Analytical Report
                </p>
                <h2 className="text-xl sm:text-2xl font-serif text-champagne-50 mt-0.5">
                  {signLabel} Report Viewer
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {pdfParts.coverUrl && (
                  <button
                    type="button"
                    onClick={() => setActiveViewerPart('cover')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-mono transition-all border ${
                      activeViewerPart === 'cover'
                        ? 'bg-champagne-400/20 border-champagne-400/45 text-champagne-100'
                        : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Page 1 Cover
                  </button>
                )}
                {pdfParts.coreUrl && (
                  <button
                    type="button"
                    onClick={() => setActiveViewerPart('core')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-mono transition-all border ${
                      activeViewerPart === 'core'
                        ? 'bg-champagne-400/20 border-champagne-400/45 text-champagne-100'
                        : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    10-Page Core
                  </button>
                )}
                {pdfParts.conclUrl && (
                  <button
                    type="button"
                    onClick={() => setActiveViewerPart('concl')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-mono transition-all border ${
                      activeViewerPart === 'concl'
                        ? 'bg-champagne-400/20 border-champagne-400/45 text-champagne-100'
                        : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Page 12 Conclusion
                  </button>
                )}
                <a
                  href={activePartUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-slate-200 hover:border-champagne-400/35 transition-all"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-champagne-300" />
                  Open PDF
                </a>
              </div>
            </div>

            <SmoothReportStage
              url={activePartUrl}
              label={activePartLabel}
              pageCountHint={activePageCountHint}
            />
          </section>
        )}

        {/* Text Sections if present */}
        {sections.length > 0 && (
          <section className="space-y-4">
            {sections.map((sec, idx) => (
              <div
                key={`${sec.title}-${idx}`}
                className="rounded-3xl border border-white/[0.08] bg-slate-900/65 backdrop-blur-xl p-6 sm:p-7 space-y-2.5"
              >
                <h3 className="text-lg font-serif text-champagne-50">{sec.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                  {sec.body}
                </p>
              </div>
            ))}
          </section>
        )}

        {/* Conclusion JSON if present */}
        {conclusionData && (
          <section className="rounded-3xl border border-champagne-400/20 bg-slate-900/70 backdrop-blur-xl p-6 sm:p-8 space-y-4">
            <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
              Oracle Conclusion
            </p>
            {typeof conclusionData.alignment_banner === 'string' &&
              conclusionData.alignment_banner && (
                <p className="text-xs font-mono uppercase tracking-wider text-sky-300">
                  {conclusionData.alignment_banner}
                </p>
              )}
            {typeof conclusionData.direct_answer === 'string' &&
              conclusionData.direct_answer && (
                <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-line">
                  {conclusionData.direct_answer}
                </p>
              )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-xs text-slate-300">
              {typeof conclusionData.tailwinds === 'string' &&
                conclusionData.tailwinds && (
                  <div className="rounded-2xl bg-black/35 border border-white/[0.06] p-4">
                    <p className="font-mono uppercase tracking-wider text-emerald-300 mb-1">
                      Supporting Signals
                    </p>
                    <p className="leading-relaxed">{conclusionData.tailwinds}</p>
                  </div>
                )}
              {typeof conclusionData.cautions === 'string' &&
                conclusionData.cautions && (
                  <div className="rounded-2xl bg-black/35 border border-white/[0.06] p-4">
                    <p className="font-mono uppercase tracking-wider text-amber-300 mb-1">
                      Timing &amp; Cautions
                    </p>
                    <p className="leading-relaxed">{conclusionData.cautions}</p>
                  </div>
                )}
              {typeof conclusionData.action_step === 'string' &&
                conclusionData.action_step && (
                  <div className="rounded-2xl bg-black/35 border border-white/[0.06] p-4">
                    <p className="font-mono uppercase tracking-wider text-champagne-300 mb-1">
                      5-Day Action
                    </p>
                    <p className="leading-relaxed">{conclusionData.action_step}</p>
                  </div>
                )}
            </div>
          </section>
        )}

        {/* Sky Rhythm & Timing Notes */}
        <section className="rounded-3xl border border-white/[0.08] bg-slate-900/65 backdrop-blur-xl p-6 sm:p-8 space-y-5">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
              Daily Reading
            </p>
            <h2 className="text-xl sm:text-2xl font-serif text-champagne-50 mt-0.5">
              Sky Rhythm &amp; Timing Notes
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Lunar Phase Arc */}
            <div className="rounded-2xl bg-black/35 border border-white/[0.06] p-4 flex flex-col justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-widest text-slate-400 mb-3">
                  Lunar Phase Arc
                </p>
                <div className="grid grid-cols-4 gap-2 text-center">
                  {LUNAR_PHASE_STOPS.map((stop) => (
                    <div key={stop.label} className="space-y-1.5">
                      <div className="w-10 h-10 rounded-full border border-white/[0.1] bg-slate-900/90 flex items-center justify-center mx-auto text-[11px] font-mono text-champagne-200">
                        {Math.round(stop.illum * 100)}%
                      </div>
                      <p className="text-[11px] text-slate-400">{stop.label}</p>
                    </div>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleLegend('lunar')}
                className="flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 pt-2 border-t border-white/[0.05]"
              >
                <span>Why we track this</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${openLegends.lunar ? 'rotate-180' : ''}`}
                />
              </button>
              {openLegends.lunar && (
                <p className="text-xs text-slate-400 leading-relaxed">
                  Lunar illumination marks emotional receptivity and pacing across the cycle.
                </p>
              )}
            </div>

            {/* Planetary Pace */}
            <div className="rounded-2xl bg-black/35 border border-white/[0.06] p-4 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <p className="text-[11px] font-mono uppercase tracking-widest text-slate-400">
                  Planetary Pace
                </p>
                {PLANET_PACE_METRICS.map((m) => (
                  <div key={m.body} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-200">{m.body}</span>
                      <span className="font-mono text-slate-400">{m.rate}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-champagne-300/80"
                        style={{ width: `${m.posPct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => toggleLegend('pace')}
                className="flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 pt-2 border-t border-white/[0.05]"
              >
                <span>How to read speed</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${openLegends.pace ? 'rotate-180' : ''}`}
                />
              </button>
              {openLegends.pace && (
                <p className="text-xs text-slate-400 leading-relaxed">
                  Faster daily motion signals shifting day-to-day mood; slower motion marks structural themes.
                </p>
              )}
            </div>

            {/* House Axis Emphasis */}
            <div className="rounded-2xl bg-black/35 border border-white/[0.06] p-4 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <p className="text-[11px] font-mono uppercase tracking-widest text-slate-400">
                  House Axis Emphasis
                </p>
                {HOUSE_RADAR_POINTS.map((h) => (
                  <div key={h.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-200">{h.label}</span>
                      <span className="font-mono text-sky-300">{h.value}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-sky-400/80"
                        style={{ width: `${h.value}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => toggleLegend('sectors')}
                className="flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 pt-2 border-t border-white/[0.05]"
              >
                <span>Life areas covered</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${openLegends.sectors ? 'rotate-180' : ''}`}
                />
              </button>
              {openLegends.sectors && (
                <p className="text-xs text-slate-400 leading-relaxed">
                  1st/10th covers identity and career; 7th/4th covers partnerships and home; 2nd/8th covers resources and depth.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Single Subscription Card */}
        <section className="rounded-3xl border border-white/[0.08] bg-slate-900/65 backdrop-blur-xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {isSubscriber ? (
            <>
              <div className="space-y-1">
                <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                  Daily Horoscope Pass Active
                </p>
                <h2 className="text-lg sm:text-xl font-serif text-champagne-50">
                  Your daily horoscope access is already active
                </h2>
                <p className="text-xs sm:text-sm text-slate-300">
                  Open today&apos;s {signLabel} horoscope or manage your plan in your dashboard.
                </p>
              </div>
              <button
                type="button"
                onClick={handleUpgrade}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-champagne-300 text-midnight-950 text-xs font-mono font-semibold hover:bg-champagne-200 transition-colors shrink-0"
              >
                <Crown className="w-4 h-4" />
                Open Daily Horoscope
              </button>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                  Ongoing Guidance
                </p>
                <h2 className="text-lg sm:text-xl font-serif text-champagne-50">
                  Stay aligned with daily horoscopes &amp; timing
                </h2>
                <p className="text-xs sm:text-sm text-slate-300">
                  Start with $1 for 30 days, then $10/month. Cancel anytime from your account.
                </p>
              </div>
              <button
                type="button"
                onClick={handleUpgrade}
                disabled={checkoutLoading}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-champagne-300 text-midnight-950 text-xs font-mono font-semibold hover:bg-champagne-200 transition-colors disabled:opacity-50 shrink-0"
              >
                {checkoutLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                Unlock Daily Guidance — $1 for 30 Days
              </button>
            </>
          )}
        </section>

        {checkoutError && (
          <p className="text-xs text-red-400 text-center">{checkoutError}</p>
        )}
      </div>

      {/* Floating button only for non-subscribers once scrolled past the first section */}
      {!isSubscriber && pastFirstSection && (
        <div className="fixed bottom-5 right-5 z-40">
          <button
            type="button"
            onClick={handleUpgrade}
            disabled={checkoutLoading}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-champagne-300 text-midnight-950 text-xs font-mono font-semibold shadow-2xl hover:bg-champagne-200 transition-all disabled:opacity-50"
          >
            {checkoutLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            Unlock Daily Guidance — $1 for 30 Days
          </button>
        </div>
      )}
    </div>
  );
}
