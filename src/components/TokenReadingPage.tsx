import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Home,
  Loader2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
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

interface ParsedPdfParts {
  coverUrl: string;
  coreUrl: string;
  conclUrl: string;
  allUrls: string[];
  primaryViewerUrl: string;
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

interface SinglePageReportStageProps {
  url: string;
  label: string;
  pageCountHint: number;
}

function SinglePageReportStage({ url, label, pageCountHint }: SinglePageReportStageProps) {
  const [pageNo, setPageNo] = useState<number>(1);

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
    return `${url}${sep}page=${pageNo}&toolbar=0&navpanes=0&scrollbar=0&view=Fit`;
  }, [url, pageNo]);

  return (
    <div className="space-y-4">
      <div className="relative rounded-2xl border border-white/[0.08] bg-[#070B14] overflow-hidden flex items-center justify-center">
        <iframe
          key={`${url}-p${pageNo}`}
          src={viewerSrc}
          title={`${label} — Page ${pageNo}`}
          className="w-full max-w-[680px] h-[860px] bg-[#070B14] border-0 block mx-auto"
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
        <div className="flex items-center justify-center gap-2">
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
      )}
    </div>
  );
}

export function TokenReadingPage({
  accessToken,
  onNavigateHome,
  onNavigateDashboard,
}: TokenReadingPageProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payload, setPayload] = useState<GetReadingByTokenResponse | null>(null);
  const [activeViewerPart, setActiveViewerPart] = useState<'cover' | 'core' | 'concl'>(
    'cover',
  );

  const fetchedTokenRef = useRef<string>('');

  useEffect(() => {
    let active = true;
    const cleanToken = String(accessToken || '').trim();

    async function loadReading() {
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
      setLoading(false);
    }

    void loadReading();
    return () => {
      active = false;
    };
  }, [accessToken, payload]);

  const reading = payload?.reading;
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

  if (error || !reading || !activePartUrl) {
    return (
      <div className="relative min-h-screen text-slate-100 flex items-center justify-center p-4">
        <StarryBackground />
        <div className="relative z-10 max-w-md w-full rounded-3xl border border-white/[0.1] bg-slate-900/80 backdrop-blur-xl p-8 text-center space-y-5">
          <Compass className="w-10 h-10 text-champagne-300 mx-auto" />
          <h1 className="text-2xl font-serif text-champagne-50">Reading Link Unavailable</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            {error || 'No PDF pages are attached to this reading yet.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={onNavigateDashboard}
              className="px-5 py-2.5 rounded-xl bg-champagne-300 text-midnight-950 text-xs font-mono uppercase tracking-wider font-semibold hover:bg-champagne-200 transition-colors"
            >
              Dashboard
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

  return (
    <div className="relative min-h-screen text-slate-100 pb-12">
      <StarryBackground />

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
        <header className="flex items-center justify-between gap-3">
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

        <section className="rounded-3xl border border-white/[0.08] bg-slate-900/65 backdrop-blur-xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h1 className="text-xl sm:text-2xl font-serif text-champagne-50">
              {signLabel} Report Viewer
            </h1>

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

          <SinglePageReportStage
            url={activePartUrl}
            label={activePartLabel}
            pageCountHint={activePageCountHint}
          />
        </section>
      </div>
    </div>
  );
}
