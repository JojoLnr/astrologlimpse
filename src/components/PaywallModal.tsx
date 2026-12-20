import { useState } from 'react';
import { Lock, Sparkles, X } from 'lucide-react';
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
  { src: preview01, label: 'p.01' },
  { src: preview02, label: 'p.02' },
  { src: preview04, label: 'p.04' },
  { src: preview08, label: 'p.08' },
];

export function PaywallModal({ open, onClose, readingToken }: PaywallModalProps) {
  const { user, refreshProfile } = useAuth();
  const [plan, setPlan] = useState<'trial' | 'single'>('trial');
  const [zoomedImg, setZoomedImg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleCheckout = async () => {
    setLoading(true);
    try {
      const tokenQuery = readingToken ? `?token=${encodeURIComponent(readingToken)}` : '';
      const res = await fetch(`/api/checkout${tokenQuery}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan,
          userId: user?.id ?? null,
          readingToken: readingToken ?? null,
        }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => null);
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
          className="relative w-full max-w-md rounded-2xl border border-champagne-400/25 bg-gradient-to-br from-midnight-800 to-midnight-950 text-slate-100 shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-champagne-300">
                <Lock className="w-3.5 h-3.5" />
                Astrology Report Preview
              </div>
              <h2 className="text-lg font-serif text-champagne-50 mt-0.5">
                Unlock Full Breakdown
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1 rounded-lg text-slate-400 hover:text-champagne-100 hover:bg-white/[0.05] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {REPORT_PREVIEWS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setZoomedImg(item.src)}
                className="group relative h-20 rounded-lg overflow-hidden border border-white/[0.1] bg-midnight-950/70 hover:border-champagne-300/60 transition-all"
              >
                <img
                  src={item.src}
                  alt={`Report preview ${item.label}`}
                  className="w-full h-full object-cover object-top opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-all duration-300"
                />
                <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-midnight-950/85 text-[9px] font-mono text-champagne-200">
                  {item.label}
                </span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPlan('trial')}
              className={`rounded-xl border p-3 text-left transition-all ${
                plan === 'trial'
                  ? 'border-champagne-300 bg-champagne-400/[0.12]'
                  : 'border-white/[0.1] bg-white/[0.02] hover:border-white/[0.2]'
              }`}
            >
              <div className="text-[11px] font-mono uppercase text-champagne-300">
                3 Days Free
              </div>
              <div className="text-sm font-semibold text-champagne-50 mt-0.5">
                $0.00 today
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPlan('single')}
              className={`rounded-xl border p-3 text-left transition-all ${
                plan === 'single'
                  ? 'border-champagne-300 bg-champagne-400/[0.12]'
                  : 'border-white/[0.1] bg-white/[0.02] hover:border-white/[0.2]'
              }`}
            >
              <div className="text-[11px] font-mono uppercase text-champagne-300">
                Single Reading
              </div>
              <div className="text-sm font-semibold text-champagne-50 mt-0.5">
                $4.99
              </div>
            </button>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleCheckout}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-champagne-300 to-champagne-400 text-midnight-950 text-xs font-semibold hover:from-champagne-200 hover:to-champagne-300 disabled:opacity-60 transition-all"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loading
              ? 'Loading...'
              : plan === 'trial'
                ? 'Start 3-Day Free Trial'
                : 'Continue with $4.99'}
          </button>
        </div>
      </div>

      {zoomedImg && (
        <div
          onClick={() => setZoomedImg(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 cursor-zoom-out"
        >
          <img
            src={zoomedImg}
            alt="Zoomed report preview"
            className="max-h-[85vh] max-w-full rounded-xl border border-white/[0.15] shadow-2xl"
          />
        </div>
      )}
    </>
  );
}
