import { useState } from 'react';
import { Check, Lock, Sparkles, X } from 'lucide-react';
import preview01 from '@/assets/01.jpg';
import preview02 from '@/assets/02.jpg';
import preview04 from '@/assets/04.jpg';
import preview08 from '@/assets/08.jpg';
import { useAuth } from '@/context/AuthContext';

interface PaywallModalProps {
  open: boolean;
  onClose: () => void;
  readingToken?: string;
}

const REPORT_PREVIEWS = [
  { src: preview01, page: 'p.01', caption: 'Overview & Core Dynamics' },
  { src: preview02, page: 'p.02', caption: 'Planetary & Aspect Breakdown' },
  { src: preview04, page: 'p.04', caption: 'Synastry & Timing Windows' },
  { src: preview08, page: 'p.08', caption: 'Full Action & Guidance Summary' },
];

export function PaywallModal({ open, onClose, readingToken }: PaywallModalProps) {
  const { user, refreshProfile } = useAuth();
  const [selectedPlan, setSelectedPlan] = useState<'trial' | 'single'>('trial');
  const [zoomedItem, setZoomedItem] = useState<{
    src: string;
    page: string;
    caption: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleUnlock = async () => {
    setLoading(true);
    try {
      const tokenQuery = readingToken ? `?token=${encodeURIComponent(readingToken)}` : '';
      const response = await fetch(`/api/checkout${tokenQuery}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: selectedPlan,
          userId: user?.id ?? null,
          readingToken: readingToken ?? null,
        }),
      });

      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data?.url) {
          window.location.href = data.url;
          return;
        }
      }

      if (refreshProfile) {
        await refreshProfile();
      }
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        onClick={onClose}
      >
        <div
          className="relative w-full max-w-lg rounded-2xl border border-champagne-400/25 bg-gradient-to-br from-midnight-800 to-midnight-950 text-slate-100 shadow-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-champagne-300">
                <Lock className="w-3.5 h-3.5" />
                Full Astrologer Breakdown
              </div>
              <h2 className="text-lg sm:text-xl font-serif text-champagne-50">
                Unlock Your Complete Report &amp; Guidance
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close paywall"
              className="p-1.5 rounded-lg text-slate-400 hover:text-champagne-100 hover:bg-white/[0.05] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Compact preview strip of sample pages 01 to 08 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400">
              <span>Sample Report Pages (Click to Preview)</span>
              <span className="text-champagne-300">Pages 01 - 08</span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {REPORT_PREVIEWS.map((item) => (
                <button
                  key={item.page}
                  type="button"
                  onClick={() => setZoomedItem(item)}
                  className="group relative h-20 rounded-lg overflow-hidden border border-white/[0.1] bg-midnight-950/80 hover:border-champagne-300/60 transition-all text-left"
                >
                  <img
                    src={item.src}
                    alt={`Report preview ${item.page}`}
                    className="w-full h-full object-cover object-top opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-all duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-midnight-950 via-midnight-950/75 to-transparent px-1.5 py-1">
                    <span className="block text-[9px] font-mono text-champagne-200 leading-none">
                      {item.page}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Plan options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedPlan('trial')}
              className={`rounded-xl border p-3 text-left transition-all space-y-1 ${
                selectedPlan === 'trial'
                  ? 'border-champagne-300 bg-champagne-400/[0.12]'
                  : 'border-white/[0.1] bg-white/[0.02] hover:border-white/[0.2]'
              }`}
            >
              <div className="text-xs font-mono uppercase tracking-wider text-champagne-300">
                3 Days Free Trial
              </div>
              <div className="text-base font-semibold text-champagne-50">
                $0.00 today
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                Explore full report pages and daily transit insights.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSelectedPlan('single')}
              className={`rounded-xl border p-3 text-left transition-all space-y-1 ${
                selectedPlan === 'single'
                  ? 'border-champagne-300 bg-champagne-400/[0.12]'
                  : 'border-white/[0.1] bg-white/[0.02] hover:border-white/[0.2]'
              }`}
            >
              <div className="text-xs font-mono uppercase tracking-wider text-champagne-300">
                Single Reading PDF
              </div>
              <div className="text-base font-semibold text-champagne-50">
                $4.99
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                One-time unlock for this compatibility &amp; transit report.
              </p>
            </button>
          </div>

          <ul className="space-y-1 text-xs text-slate-300">
            <li className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
              <span>Detailed breakdown of strengths, friction points, and timing windows</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-champagne-300 flex-shrink-0" />
              <span>Downloadable report layout with clear astrological context</span>
            </li>
          </ul>

          <button
            type="button"
            disabled={loading}
            onClick={handleUnlock}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-champagne-300 to-champagne-400 text-midnight-950 text-xs font-semibold hover:from-champagne-200 hover:to-champagne-300 disabled:opacity-60 transition-all"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loading
              ? 'Preparing unlock...'
              : selectedPlan === 'trial'
                ? 'Start 3-Day Free Trial'
                : 'Unlock Reading for $4.99'}
          </button>
        </div>
      </div>

      {zoomedItem && (
        <div
          onClick={() => setZoomedItem(null)}
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/85 p-4 cursor-zoom-out space-y-2"
        >
          <img
            src={zoomedItem.src}
            alt={`Report preview ${zoomedItem.page}`}
            className="max-h-[82vh] max-w-full rounded-xl border border-white/[0.18] shadow-2xl"
          />
          <p className="text-xs font-mono text-champagne-200">
            {zoomedItem.page} - {zoomedItem.caption} (click anywhere to close)
          </p>
        </div>
      )}
    </>
  );
}
