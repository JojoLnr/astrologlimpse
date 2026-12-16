import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Columns,
  Compass,
  ExternalLink,
  Home,
  Loader2,
  Rows,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { supabase } from '@/lib/supabase';
import { StarryBackground } from '@/components/StarryBackground';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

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

interface RenderedPage {
  src: string;
  jpegBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

function collectReportUrls(
  pdfUrl?: string | null,
  corePdfUrl?: string | null,
): string[] {
  const trimmed = String(pdfUrl || '').trim();
  const coreFallback = String(corePdfUrl || '').trim();

  if (trimmed.includes('||')) {
    const [rawCover = '', rawCore = '', rawConcl = ''] = trimmed
      .split('||')
      .map((part) => part.trim());
    const effectiveCore = rawCore || coreFallback;
    return Array.from(new Set([rawCover, effectiveCore, rawConcl].filter(Boolean)));
  }

  const single = trimmed || coreFallback;
  return single ? [single] : [];
}

function dataUrlToJpegBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildCombinedPdfBlob(pages: RenderedPage[]): Blob {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  let offset = 0;

  const pushStr = (s: string) => {
    const buf = encoder.encode(s);
    parts.push(buf);
    offset += buf.length;
  };

  const pushBytes = (buf: Uint8Array) => {
    parts.push(buf);
    offset += buf.length;
  };

  // Objects:
  // 1: Catalog
  // 2: Pages
  // For each page i (0..N-1):
  //   pageObjId = 3 + i * 3
  //   imgObjId  = 4 + i * 3
  //   cntObjId  = 5 + i * 3
  const numPages = pages.length;
  const totalObjects = 2 + numPages * 3;
  const offsets: number[] = new Array(totalObjects + 1).fill(0);

  const pageObjIds: number[] = [];
  for (let i = 0; i < numPages; i += 1) {
    pageObjIds.push(3 + i * 3);
  }

  pushStr('%PDF-1.4\n');

  // 1: Catalog
  offsets[1] = offset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets[2] = offset;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${numPages} >>\nendobj\n`);

  for (let i = 0; i < numPages; i += 1) {
    const p = pages[i];
    const pageObjId = 3 + i * 3;
    const imgObjId = 4 + i * 3;
    const cntObjId = 5 + i * 3;

    // Convert px at 96dpi to PDF points (72dpi)
    const ptW = Math.max(72, Math.round((p.widthPx * 72) / 96));
    const ptH = Math.max(72, Math.round((p.heightPx * 72) / 96));

    // Page object
    offsets[pageObjId] = offset;
    pushStr(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im${i} ${imgObjId} 0 R >> >> /Contents ${cntObjId} 0 R >>\nendobj\n`,
    );

    // Image XObject
    offsets[imgObjId] = offset;
    pushStr(
      `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.widthPx} /Height ${p.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`,
    );
    pushBytes(p.jpegBytes);
    pushStr('\nendstream\nendobj\n');

    // Content stream drawing image full-page
    const streamCmd = `q ${ptW} 0 0 ${ptH} 0 0 cm /Im${i} Do Q\n`;
    const streamBytes = encoder.encode(streamCmd);
    offsets[cntObjId] = offset;
    pushStr(`${cntObjId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
    pushBytes(streamBytes);
    pushStr('endstream\nendobj\n');
  }

  const xrefOffset = offset;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id <= totalObjects; id += 1) {
    const padded = String(offsets[id]).padStart(10, '0');
    pushStr(`${padded} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
  );

  const combined = new Uint8Array(offset);
  let pos = 0;
  for (const chunk of parts) {
    combined.set(chunk, pos);
    pos += chunk.length;
  }

  return new Blob([combined], { type: 'application/pdf' });
}

interface ReportPagesViewerProps {
  urls: string[];
  signLabel: string;
}

function ReportPagesViewer({ urls, signLabel }: ReportPagesViewerProps) {
  const [pages, setPages] = useState<RenderedPage[]>([]);
  const [rendering, setRendering] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [horizontalMode, setHorizontalMode] = useState<boolean>(false);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [combinedPdfUrl, setCombinedPdfUrl] = useState<string>('');
  const trackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPages([]);
    setActiveIdx(0);
    setErrorMsg('');
    setCombinedPdfUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });

    if (urls.length === 0) {
      setRendering(false);
      return;
    }

    async function convertAllPdfsToImages() {
      setRendering(true);
      const collected: RenderedPage[] = [];

      try {
        for (const url of urls) {
          if (cancelled) return;
          const doc = await pdfjsLib.getDocument({ url, withCredentials: false }).promise;
          for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
            if (cancelled) return;
            const page = await doc.getPage(pageNum);
            const viewport = page.getViewport({ scale: 2.2 });
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;
            canvas.width = Math.floor(viewport.width);
            canvas.height = Math.floor(viewport.height);
            await page.render({ canvasContext: ctx, viewport }).promise;
            const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
            collected.push({
              src: dataUrl,
              jpegBytes: dataUrlToJpegBytes(dataUrl),
              widthPx: canvas.width,
              heightPx: canvas.height,
            });
          }
        }

        if (!cancelled) {
          setPages(collected);
          if (collected.length > 0) {
            const pdfBlob = buildCombinedPdfBlob(collected);
            setCombinedPdfUrl(URL.createObjectURL(pdfBlob));
          }
          setRendering(false);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to load report pages.',
          );
          setRendering(false);
        }
      }
    }

    void convertAllPdfsToImages();
    return () => {
      cancelled = true;
    };
  }, [urls]);

  useEffect(() => {
    return () => {
      if (combinedPdfUrl) {
        URL.revokeObjectURL(combinedPdfUrl);
      }
    };
  }, [combinedPdfUrl]);

  const scrollToSlide = useCallback(
    (targetIdx: number) => {
      const clamped = Math.max(0, Math.min(targetIdx, pages.length - 1));
      setActiveIdx(clamped);
      const track = trackRef.current;
      if (!track) return;
      const slide = track.children[clamped] as HTMLElement | undefined;
      if (slide) {
        slide.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'start',
        });
      }
    },
    [pages.length],
  );

  useEffect(() => {
    if (!horizontalMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (pages.length <= 1) return;
      if (e.key === 'ArrowLeft') {
        scrollToSlide(activeIdx - 1);
      } else if (e.key === 'ArrowRight') {
        scrollToSlide(activeIdx + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIdx, horizontalMode, pages.length, scrollToSlide]);

  const handleHorizontalScroll = () => {
    const track = trackRef.current;
    if (!track || pages.length === 0) return;
    const center = track.scrollLeft + track.clientWidth / 2;
    let bestIdx = 0;
    let bestDist = Infinity;
    Array.from(track.children).forEach((child, i) => {
      const el = child as HTMLElement;
      const elCenter = el.offsetLeft + el.clientWidth / 2;
      const dist = Math.abs(center - elCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    });
    setActiveIdx(bestIdx);
  };

  if (rendering) {
    return (
      <div className="w-full h-[520px] flex flex-col items-center justify-center gap-3 text-slate-300 px-4">
        <Loader2 className="w-6 h-6 animate-spin text-champagne-300" />
        <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
          Preparing pages...
        </p>
      </div>
    );
  }

  if (errorMsg || pages.length === 0) {
    return (
      <div className="w-full p-6 text-center space-y-3">
        <p className="text-xs font-mono text-slate-400">
          {errorMsg || 'No pages available.'}
        </p>
        {urls[0] && (
          <a
            href={urls[0]}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs font-mono text-champagne-200"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open PDF
          </a>
        )}
      </div>
    );
  }

  const openPdfHref = combinedPdfUrl || urls[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-0">
        <h1 className="text-lg sm:text-2xl font-serif text-champagne-50">
          {signLabel} Report Viewer
        </h1>

        <div className="flex items-center gap-2">
          {pages.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setHorizontalMode((prev) => !prev);
                setActiveIdx(0);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-slate-200 hover:border-champagne-400/35 transition-all"
            >
              {horizontalMode ? (
                <>
                  <Rows className="w-3.5 h-3.5 text-champagne-300" />
                  Vertical Scroll
                </>
              ) : (
                <>
                  <Columns className="w-3.5 h-3.5 text-champagne-300" />
                  Horizontal Swipe
                </>
              )}
            </button>
          )}

          <a
            href={openPdfHref}
            target="_blank"
            rel="noopener noreferrer"
            download={`${signLabel.toLowerCase().replace(/\s+/g, '-')}-full-report.pdf`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-slate-200 hover:border-champagne-400/35 transition-all"
          >
            <ExternalLink className="w-3.5 h-3.5 text-champagne-300" />
            Open PDF
          </a>
        </div>
      </div>

      {!horizontalMode ? (
        <div className="flex flex-col items-center gap-3 sm:gap-5">
          {pages.map((pageItem, idx) => (
            <img
              key={`v-page-${idx + 1}`}
              src={pageItem.src}
              alt={`${signLabel} — Page ${idx + 1}`}
              className="w-full sm:max-w-[1040px] h-auto sm:rounded-2xl shadow-2xl select-none block"
              draggable={false}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <div
              ref={trackRef}
              onScroll={handleHorizontalScroll}
              className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {pages.map((pageItem, idx) => (
                <div
                  key={`h-slide-${idx + 1}`}
                  className="snap-start shrink-0 w-full flex items-center justify-center"
                >
                  <img
                    src={pageItem.src}
                    alt={`${signLabel} — Page ${idx + 1}`}
                    className="w-full sm:max-w-[1040px] h-auto sm:rounded-2xl shadow-2xl select-none block"
                    draggable={false}
                  />
                </div>
              ))}
            </div>

            {pages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => scrollToSlide(activeIdx - 1)}
                  disabled={activeIdx <= 0}
                  aria-label="Previous page"
                  className="hidden sm:flex items-center justify-center w-11 h-11 rounded-full bg-midnight-950/90 border border-champagne-400/30 text-champagne-100 hover:border-champagne-400/60 disabled:opacity-30 transition-all absolute left-3 top-1/2 -translate-y-1/2 shadow-xl"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSlide(activeIdx + 1)}
                  disabled={activeIdx >= pages.length - 1}
                  aria-label="Next page"
                  className="hidden sm:flex items-center justify-center w-11 h-11 rounded-full bg-midnight-950/90 border border-champagne-400/30 text-champagne-100 hover:border-champagne-400/60 disabled:opacity-30 transition-all absolute right-3 top-1/2 -translate-y-1/2 shadow-xl"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {pages.length > 1 && (
            <div className="flex items-center justify-center gap-2 pt-1 px-3">
              <button
                type="button"
                onClick={() => scrollToSlide(activeIdx - 1)}
                disabled={activeIdx <= 0}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-slate-200 hover:border-champagne-400/35 disabled:opacity-35 transition-all"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <span className="px-3.5 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08] text-xs font-mono text-champagne-200">
                {activeIdx + 1} / {pages.length}
              </span>
              <button
                type="button"
                onClick={() => scrollToSlide(activeIdx + 1)}
                disabled={activeIdx >= pages.length - 1}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-slate-200 hover:border-champagne-400/35 disabled:opacity-35 transition-all"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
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
  const reportUrls = useMemo(
    () => collectReportUrls(reading?.pdf_url, payload?.core?.core_pdf_url),
    [reading?.pdf_url, payload?.core?.core_pdf_url],
  );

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

  if (error || !reading || reportUrls.length === 0) {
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
    <div className="relative min-h-screen text-slate-100 pb-14">
      <StarryBackground />

      <div className="relative z-10 w-full sm:max-w-6xl mx-auto px-0 sm:px-6 pt-4 sm:pt-7 space-y-4 sm:space-y-5">
        <header className="flex items-center justify-between gap-3 px-3 sm:px-0">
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

        <ReportPagesViewer urls={reportUrls} signLabel={signLabel} />
      </div>
    </div>
  );
}
