import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { createCheckoutSession } from '@/lib/stripe';
import { zodiacSigns } from '@/lib/zodiac';
import { ZodiacSymbol } from '@/components/ZodiacArt';
import { AccountSettings } from '@/components/AccountSettings';
import { PaywallModal } from '@/components/PaywallModal';
import { StarryBackground } from '@/components/StarryBackground';
import {
  Sparkles,
  Loader2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Compass,
  ArrowRight,
  Sun,
  Moon,
  Layers,
  Scale,
  ShieldCheck,
  FileText,
  Mail,
  Star,
  Telescope,
  Lock,
  CheckCircle2,
  HeartHandshake,
} from 'lucide-react';

interface DashboardProps {
  onNavigateHome: () => void;
  onNavigateToReading?: (accessToken: string) => void;
  onNavigateDaily?: () => void;
  onNavigateCompatibility?: () => void;
}

interface UserReadingSummary {
  id: string;
  zodiac_sign: string;
  personal_focus?: string | null;
  status?: string | null;
  pdf_url?: string | null;
  access_token?: string | null;
  created_at?: string | null;
}

interface DailyTemplateData {
  id?: string;
  zodiac_sign?: string;
  slot_index?: number;
  title?: string;
  skyStrip?: {
    date?: string;
    slot_index?: number;
    highlights?: string[];
    hook?: string;
  };
  figures?: Array<{
    figure_number?: number;
    title?: string;
    celestial_objects?: string[];
    numbers?: Record<string, unknown>;
    why_we_look?: string;
    what_numbers_mean?: string;
  }>;
  takeaway?: string;
}

type SlideFigureKind =
  | 'planetary_orbits'
  | 'lunar_nodes'
  | 'transit_orbs'
  | 'house_axes'
  | 'lilith_drift';

interface ReportPreviewSlide {
  code: string;
  title: string;
  subtitle: string;
  figureKind: SlideFigureKind;
  figureTag: string;
  metrics: { label: string; value: string; pct: number; note?: string }[];
  insight: string;
  expectation: string;
}

const BUNDLE_SUBSCRIPTION_PRICE_ID = String(
  import.meta.env.VITE_STRIPE_ANALYTICAL_PRICE_ID || 'price_1UtPfqHtzNB13yyas5ZWbb7c',
);

const REPORT_PREVIEW_SLIDES: ReportPreviewSlide[] = [
  {
    code: '01 // PLANETARY MOTION & PACE',
    title: 'Sun, Moon and Planetary Orbits',
    subtitle: 'Why some days reward quick messages while others call for patience',
    figureKind: 'planetary_orbits',
    figureTag: 'ORBITAL SKY MAP & PACE',
    metrics: [
      { label: 'Mercury', value: '1.46 deg/day', pct: 82, note: 'Fast talks and quick shifts' },
      { label: 'Sun', value: '1.01 deg/day', pct: 58, note: 'Core daily focus' },
      { label: 'Venus', value: '0.57 deg/day', pct: 34, note: 'Steady warmth and values' },
      { label: 'Mars', value: '0.37 deg/day', pct: 22, note: 'Measured drive and effort' },
    ],
    insight:
      'Planets move across the sky at different speeds each day. Fast-moving bodies bring quick conversations and timely news, while slower ones govern steady relationship choices and long-term plans.',
    expectation:
      "Your report translates your sign's natural pace into plain timing advice so you know when to speak up right away versus when to let things settle.",
  },
  {
    code: '02 // EMOTIONAL WAVE & LIFE DIRECTION',
    title: '27.3-Day Emotional Tide and Growth Compass',
    subtitle: 'Separating passing mood swings from where your life is actually heading',
    figureKind: 'lunar_nodes',
    figureTag: 'EMOTIONAL TIDE & DIRECTION',
    metrics: [
      {
        label: 'Emotional Sensitivity',
        value: 'High Tide',
        pct: 82,
        note: '27.3-day lunar cycle peak',
      },
      {
        label: 'Direction Forward',
        value: 'New Growth',
        pct: 72,
        note: 'North Node: where to lean in',
      },
      {
        label: 'Comfort Zone',
        value: 'Old Habits',
        pct: 42,
        note: 'South Node: what to release',
      },
    ],
    insight:
      'Every 27.3 days, the Moon position rises and dips like an ocean tide, making certain days feel emotionally louder than usual. Alongside it, your Growth Compass highlights the difference between familiar habits and genuine progress.',
    expectation:
      'You see at a glance whether a strong feeling is just a short-lived emotional wave or a real signal pointing toward your next chapter.',
  },
  {
    code: '03 // 5-DAY TIMING WINDOW',
    title: 'How Close an Alignment Is Over Five Days',
    subtitle: 'Tracking when a key influence peaks so you catch the best window',
    figureKind: 'transit_orbs',
    figureTag: 'ALIGNMENT DISTANCE',
    metrics: [
      { label: 'Day 1', value: '5.7 deg away', pct: 32, note: 'Early buildup' },
      { label: 'Day 3', value: '4.3 deg away', pct: 64, note: 'Gaining momentum' },
      { label: 'Day 5', value: '2.9 deg away', pct: 92, note: 'Strongest window' },
    ],
    insight:
      'In astrology, the distance in degrees between two planets tells you how close a turning point is. The smaller the gap, the more noticeable the impact in daily life. Watching that gap shrink from Day 1 to Day 5 reveals when timing peaks.',
    expectation:
      'Instead of vague predictions, you get a five-day timeline showing which days are still warming up and which day carries the clearest momentum.',
  },
  {
    code: '04 // WORK VS. RELATIONSHIPS',
    title: 'Career Ambition and Relationship Balance',
    subtitle: 'Where your energy is being pulled between public goals and personal bonds',
    figureKind: 'house_axes',
    figureTag: 'CAREER & BONDS BALANCE',
    metrics: [
      {
        label: 'Career Arena (10th)',
        value: '74% focus',
        pct: 74,
        note: 'Work goals and visibility',
      },
      {
        label: 'Partnership Arena (7th)',
        value: '88% focus',
        pct: 88,
        note: 'Close bonds and agreements',
      },
      {
        label: 'Boundary Balance',
        value: '64% steady',
        pct: 64,
        note: 'Spacing work from home',
      },
    ],
    insight:
      'Your chart divides life into twelve practical arenas. When both your career arena and your partnership arena light up at the same time, you feel pulled to prove yourself at work while keeping commitments steady at home.',
    expectation:
      'Your edition pinpoints which life arenas are most active for your sign so you can set realistic expectations without burning out.',
  },
  {
    code: '05 // BOUNDARIES & DIRECT ANSWER',
    title: 'Non-Negotiable Boundaries and Final Verdict',
    subtitle: 'Bringing every sky signal together to answer your exact question',
    figureKind: 'lilith_drift',
    figureTag: 'SYNTHESIS FOR YOUR QUESTION',
    metrics: [
      {
        label: 'Boundary Clarity',
        value: 'Strong signal',
        pct: 89,
        note: 'Where you protect your peace',
      },
      {
        label: '5-Day Shift',
        value: 'Steady progress',
        pct: 58,
        note: 'How the next 5 days unfold',
      },
      {
        label: 'Direct Answer',
        value: 'Tailored to you',
        pct: 84,
        note: 'Takeaway, cautions and next step',
      },
    ],
    insight:
      'Some chart points highlight raw intuition, the quiet gut feeling that tells you when a situation no longer respects your time or boundaries. Pairing that instinct with five-day timing keeps your next move grounded.',
    expectation:
      'The closing section ties every measurement back to the exact question you submitted, ending with practical cautions and a concrete five-day action step.',
  },
];

const READER_REVIEWS = [
  {
    author: 'Sarah M.',
    sign: 'Capricorn',
    quote:
      'Seeing the timing windows instead of vague filler made it practical right away.',
  },
  {
    author: 'Marcus V.',
    sign: 'Scorpio',
    quote:
      'Separating longer-term pressure from short-term noise gave me a calmer read on a tough decision.',
  },
  {
    author: 'Priya D.',
    sign: 'Libra',
    quote:
      'Clear structure and a direct answer tied to my question without fluff.',
  },
];

const WHAT_YOU_GET_TODAY = [
  {
    icon: FileText,
    title: 'Prepared Within 72 Hours or Full Refund',
    description:
      'Nothing is sent upfront. We take up to 72 hours to gather and calibrate your sky and timing metrics, and if it is not delivered within 72 hours you get a full refund.',
  },
  {
    icon: Sun,
    title: 'Sign Rhythm and Daily Pace',
    description:
      "Plain-English breakdown of your sign's natural tempo and which days favor fast action versus patience.",
  },
  {
    icon: Moon,
    title: '27.3-Day Emotional Tide and Growth Compass',
    description:
      'Shows when emotional sensitivity peaks versus where long-term growth is calling you forward.',
  },
  {
    icon: Layers,
    title: 'Alignment Timeline',
    description:
      'Tracks how key planetary alignments tighten day by day so you know when timing is strongest.',
  },
  {
    icon: Scale,
    title: 'Career and Relationship Focus',
    description:
      'Highlights active pressures across work, reputation, and close partnerships with practical clarity.',
  },
  {
    icon: ShieldCheck,
    title: 'Boundaries and Direct Verdict',
    description:
      'Brings every signal together into a direct answer to your question, cautions, and one clear next step.',
  },
];

function parseJsonObject(val: unknown): Record<string, unknown> | null {
  if (!val) return null;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return typeof val === 'object' ? (val as Record<string, unknown>) : null;
}

function parseJsonArray(val: unknown): unknown[] {
  if (!val) return [];
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(val) ? val : [];
}

function normalizeTemplateRow(row: Record<string, unknown>): DailyTemplateData {
  const payload = parseJsonObject(row.payload_json) || {};
  const skyStripRaw =
    parseJsonObject(row.sky_strip_json) ||
    parseJsonObject(payload.sky_strip) ||
    parseJsonObject(payload.skyStrip) ||
    {};

  const highlightsRaw = Array.isArray(skyStripRaw.highlights)
    ? skyStripRaw.highlights.map((h) => String(h))
    : [];

  const figuresRaw = parseJsonArray(row.figures_json ?? payload.figures);
  const figures = figuresRaw.map((item, idx) => {
    const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    return {
      figure_number: typeof obj.figure_number === 'number' ? obj.figure_number : idx + 1,
      title: typeof obj.title === 'string' ? obj.title : `Sky Figure ${idx + 1}`,
      celestial_objects: Array.isArray(obj.celestial_objects)
        ? obj.celestial_objects.map((c) => String(c))
        : [],
      numbers: parseJsonObject(obj.numbers) || {},
      why_we_look: typeof obj.why_we_look === 'string' ? obj.why_we_look : undefined,
      what_numbers_mean:
        typeof obj.what_numbers_mean === 'string' ? obj.what_numbers_mean : undefined,
    };
  });

  return {
    id: typeof row.id === 'string' ? row.id : undefined,
    zodiac_sign: typeof row.zodiac_sign === 'string' ? row.zodiac_sign : undefined,
    slot_index: typeof row.slot_index === 'number' ? row.slot_index : undefined,
    title:
      (typeof row.title === 'string' && row.title) ||
      (typeof payload.title === 'string' && payload.title) ||
      undefined,
    skyStrip: {
      date: typeof skyStripRaw.date === 'string' ? skyStripRaw.date : undefined,
      slot_index:
        typeof skyStripRaw.slot_index === 'number' ? skyStripRaw.slot_index : undefined,
      highlights: highlightsRaw,
      hook: typeof skyStripRaw.hook === 'string' ? skyStripRaw.hook : undefined,
    },
    figures,
    takeaway:
      (typeof row.takeaway === 'string' && row.takeaway) ||
      (typeof payload.takeaway === 'string' && payload.takeaway) ||
      undefined,
  };
}

const trackLeadConversion = () => {
  if (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag === 'function'
  ) {
    (window as unknown as { gtag: (...args: unknown[]) => void }).gtag('event', 'conversion', {
      send_to: 'AW-718364257/20VjCLvyo5sdEOG8xdYC',
    });
  }
};

function SlideTelemetryFigure({ slide }: { slide: ReportPreviewSlide }) {
  if (slide.figureKind === 'lunar_nodes') {
    return (
      <div className="rounded-2xl bg-black/50 border border-champagne-400/20 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
          <span className="truncate">{slide.figureTag}</span>
          <span className="text-champagne-200 shrink-0">27.3-Day Cycle</span>
        </div>

        <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-3 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono text-champagne-200">
            <span>Peak Emotional Sensitivity</span>
            <span className="text-slate-400">Day 1 to Day 27</span>
          </div>
          <svg viewBox="0 0 280 64" className="w-full h-14 overflow-visible">
            <line
              x1="0"
              y1="32"
              x2="280"
              y2="32"
              stroke="rgba(255,255,255,0.12)"
              strokeDasharray="3 3"
            />
            <path
              d="M 0 32 C 35 6, 70 6, 105 32 C 140 58, 175 58, 210 32 C 245 8, 265 14, 280 24"
              fill="none"
              stroke="rgba(229,190,123,0.9)"
              strokeWidth="2.2"
            />
            <circle cx="52" cy="12" r="4.5" fill="#f3d69d" />
            <circle cx="158" cy="52" r="4.5" fill="#7dd3fc" />
          </svg>
          <div className="flex items-center justify-between text-[10px] font-mono">
            <span className="text-champagne-300">Gold: Heightened intuition</span>
            <span className="text-sky-300">Blue: Quiet reflection phase</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {slide.metrics.map((m) => (
            <div key={m.label} className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-2.5">
              <p className="text-[10px] font-mono text-slate-400">{m.label}</p>
              <p className="text-xs font-mono text-champagne-200 mt-0.5">{m.value}</p>
              {m.note && <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{m.note}</p>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (slide.figureKind === 'transit_orbs') {
    return (
      <div className="rounded-2xl bg-black/50 border border-champagne-400/20 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
          <span className="truncate">{slide.figureTag}</span>
          <span className="text-champagne-200 shrink-0">5-Day Curve</span>
        </div>

        <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>Wider gap</span>
            <span className="text-champagne-200">Narrower gap = Peak timing</span>
          </div>
          <svg viewBox="0 0 280 86" className="w-full h-20 overflow-visible">
            <defs>
              <linearGradient id="orbAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(229,190,123,0.32)" />
                <stop offset="100%" stopColor="rgba(229,190,123,0.0)" />
              </linearGradient>
            </defs>
            <line x1="20" y1="72" x2="260" y2="72" stroke="rgba(255,255,255,0.1)" />
            <path
              d="M 20 56 C 85 52, 115 36, 140 34 C 175 31, 215 16, 260 12 L 260 72 L 20 72 Z"
              fill="url(#orbAreaGrad)"
            />
            <path
              d="M 20 56 C 85 52, 115 36, 140 34 C 175 31, 215 16, 260 12"
              fill="none"
              stroke="#e5be7b"
              strokeWidth="2.4"
            />
            <circle cx="20" cy="56" r="4.5" fill="#cbd5e1" />
            <circle cx="140" cy="34" r="4.5" fill="#e5be7b" />
            <circle cx="260" cy="12" r="5" fill="#fde68a" />
            <text x="16" y="84" fill="#94a3b8" fontSize="9" fontFamily="monospace">
              Day 1
            </text>
            <text x="128" y="84" fill="#cbd5e1" fontSize="9" fontFamily="monospace">
              Day 3
            </text>
            <text x="236" y="84" fill="#fde68a" fontSize="9" fontFamily="monospace">
              Day 5
            </text>
          </svg>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {slide.metrics.map((m) => (
            <div key={m.label} className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-2.5">
              <p className="text-[10px] font-mono text-slate-400">{m.label}</p>
              <p className="text-xs font-mono text-champagne-200 mt-0.5">{m.value}</p>
              {m.note && <p className="text-[10px] text-slate-400 mt-0.5">{m.note}</p>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (slide.figureKind === 'house_axes') {
    return (
      <div className="rounded-2xl bg-black/50 border border-champagne-400/20 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
          <span className="truncate">{slide.figureTag}</span>
          <span className="text-champagne-200 shrink-0">Axis Plot</span>
        </div>

        <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-3">
          <svg viewBox="0 0 220 150" className="w-full h-36 overflow-visible">
            <polygon
              points="110,18 190,118 30,118"
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeDasharray="3 3"
            />
            <polygon
              points="110,44 164,104 56,104"
              fill="none"
              stroke="rgba(255,255,255,0.08)"
            />
            <line x1="110" y1="18" x2="110" y2="118" stroke="rgba(255,255,255,0.08)" />
            <line x1="30" y1="118" x2="175" y2="38" stroke="rgba(255,255,255,0.08)" />
            <line x1="190" y1="118" x2="45" y2="38" stroke="rgba(255,255,255,0.08)" />

            <polygon
              points="110,44 178,111 59,101"
              fill="rgba(229,190,123,0.22)"
              stroke="#e5be7b"
              strokeWidth="2"
            />

            <circle cx="110" cy="44" r="4.5" fill="#fbbf24" />
            <circle cx="178" cy="111" r="4.5" fill="#fde68a" />
            <circle cx="59" cy="101" r="4.5" fill="#7dd3fc" />

            <text
              x="110"
              y="12"
              textAnchor="middle"
              fill="#fbbf24"
              fontSize="8.5"
              fontFamily="monospace"
            >
              Career (74%)
            </text>
            <text
              x="194"
              y="132"
              textAnchor="end"
              fill="#fde68a"
              fontSize="8.5"
              fontFamily="monospace"
            >
              Bonds (88%)
            </text>
            <text
              x="26"
              y="132"
              textAnchor="start"
              fill="#7dd3fc"
              fontSize="8.5"
              fontFamily="monospace"
            >
              Boundaries (64%)
            </text>
          </svg>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {slide.metrics.map((m) => (
            <div key={m.label} className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-2.5">
              <p className="text-[10px] font-mono text-slate-400">{m.label}</p>
              <p className="text-xs font-mono text-champagne-200 mt-0.5">{m.value}</p>
              {m.note && <p className="text-[10px] text-slate-400 mt-0.5">{m.note}</p>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (slide.figureKind === 'lilith_drift') {
    return (
      <div className="rounded-2xl bg-black/50 border border-champagne-400/20 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
          <span className="truncate">{slide.figureTag}</span>
          <span className="text-champagne-200 shrink-0">Signal Balance</span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-4">
          <svg viewBox="0 0 160 160" className="w-36 h-36 shrink-0">
            <circle
              cx="80"
              cy="80"
              r="58"
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="10"
            />
            <circle
              cx="80"
              cy="80"
              r="42"
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="10"
            />
            <circle
              cx="80"
              cy="80"
              r="26"
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="10"
            />
            <circle
              cx="80"
              cy="80"
              r="58"
              fill="none"
              stroke="#fde68a"
              strokeWidth="10"
              strokeDasharray="324 365"
              strokeLinecap="round"
              transform="rotate(-90 80 80)"
            />
            <circle
              cx="80"
              cy="80"
              r="42"
              fill="none"
              stroke="#e5be7b"
              strokeWidth="10"
              strokeDasharray="222 264"
              strokeLinecap="round"
              transform="rotate(-90 80 80)"
            />
            <circle
              cx="80"
              cy="80"
              r="26"
              fill="none"
              stroke="#7dd3fc"
              strokeWidth="10"
              strokeDasharray="95 163"
              strokeLinecap="round"
              transform="rotate(-90 80 80)"
            />
            <text
              x="80"
              y="77"
              textAnchor="middle"
              fill="#fef3c7"
              fontSize="11"
              fontFamily="monospace"
            >
              89%
            </text>
            <text
              x="80"
              y="91"
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="7.5"
              fontFamily="monospace"
            >
              CLARITY
            </text>
          </svg>

          <div className="flex-1 w-full space-y-2">
            {slide.metrics.map((m, idx) => (
              <div
                key={m.label}
                className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2 space-y-0.5"
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span
                    className={
                      idx === 0
                        ? 'text-amber-200'
                        : idx === 1
                          ? 'text-sky-300'
                          : 'text-champagne-200'
                    }
                  >
                    {m.label}
                  </span>
                  <span className="text-champagne-100">{m.value}</span>
                </div>
                {m.note && <p className="text-[10px] text-slate-400">{m.note}</p>}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-black/50 border border-champagne-400/20 p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
        <span className="truncate">{slide.figureTag}</span>
        <span className="text-champagne-200 shrink-0">Solar System</span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-4">
        <svg viewBox="0 0 180 180" className="w-36 h-36 shrink-0">
          <circle
            cx="90"
            cy="90"
            r="26"
            fill="none"
            stroke="rgba(229,190,123,0.22)"
            strokeDasharray="2 3"
          />
          <circle
            cx="90"
            cy="90"
            r="44"
            fill="none"
            stroke="rgba(229,190,123,0.22)"
            strokeDasharray="2 3"
          />
          <circle
            cx="90"
            cy="90"
            r="62"
            fill="none"
            stroke="rgba(229,190,123,0.22)"
            strokeDasharray="2 3"
          />
          <circle
            cx="90"
            cy="90"
            r="80"
            fill="none"
            stroke="rgba(229,190,123,0.22)"
            strokeDasharray="2 3"
          />

          <circle cx="90" cy="90" r="12" fill="#f59e0b" />
          <circle cx="90" cy="90" r="16" fill="rgba(245,158,11,0.18)" />
          <circle cx="104" cy="80" r="3.5" fill="#e2e8f0" />

          <circle cx="116" cy="90" r="4.5" fill="#cbd5e1" />
          <text x="122" y="87" fill="#cbd5e1" fontSize="8" fontFamily="monospace">
            Mercury
          </text>

          <circle cx="52" cy="68" r="5.5" fill="#f3d69d" />
          <text x="16" y="64" fill="#f3d69d" fontSize="8" fontFamily="monospace">
            Venus
          </text>

          <circle cx="136" cy="130" r="6" fill="#38bdf8" />
          <text x="143" y="133" fill="#7dd3fc" fontSize="8" fontFamily="monospace">
            Earth
          </text>

          <circle cx="24" cy="134" r="5" fill="#fb7185" />
          <text x="8" y="146" fill="#fda4af" fontSize="8" fontFamily="monospace">
            Mars
          </text>
        </svg>

        <div className="flex-1 w-full space-y-2">
          {slide.metrics.map((m) => (
            <div
              key={m.label}
              className="flex items-center justify-between rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2"
            >
              <div>
                <p className="text-xs font-mono text-champagne-100">{m.label}</p>
                {m.note && <p className="text-[10px] text-slate-400">{m.note}</p>}
              </div>
              <span className="text-xs font-mono text-champagne-300">{m.value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Dashboard({
  onNavigateHome,
  onNavigateToReading,
  onNavigateDaily,
  onNavigateCompatibility,
}: DashboardProps) {
  const { user, profile, loading, refreshProfile, signInWithGoogle } = useAuth();
  const [selectedSign, setSelectedSign] = useState<string>('');
  const [birthDate, setBirthDate] = useState<string>('');
  const [birthTime, setBirthTime] = useState<string>('');
  const [birthCity, setBirthCity] = useState<string>('');
  const [personalFocus, setPersonalFocus] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedToken, setSubmittedToken] = useState<string | null>(null);
  const [latestReading, setLatestReading] = useState<UserReadingSummary | null>(null);
  const [hasExistingRequest, setHasExistingRequest] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [signDropdownOpen, setSignDropdownOpen] = useState(false);
  const [genError, setGenError] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [authRedirecting, setAuthRedirecting] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [mobileSlideNotesOpen, setMobileSlideNotesOpen] = useState(false);
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [mobileDailyDetailsOpen, setMobileDailyDetailsOpen] = useState(false);

  const [dailyTemplate, setDailyTemplate] = useState<DailyTemplateData | null>(null);
  const [loadingDailyTemplate, setLoadingDailyTemplate] = useState(false);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const dailyReadingRef = useRef<HTMLElement | null>(null);
  const requestSectionRef = useRef<HTMLElement | null>(null);
  const accountSectionRef = useRef<HTMLElement | null>(null);

  const isFreeUser = profile?.subscription_status !== 'monthly';

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/dashboard') {
      if (window.location.hash && window.location.hash.includes('access_token')) {
        window.history.replaceState(null, '', '/dashboard');
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadLatestUserReading() {
      if (!user) {
        if (active) {
          setLatestReading(null);
          setHasExistingRequest(false);
          setSubmittedToken(null);
        }
        return;
      }

      const { data: readingRow } = await supabase
        .from('user_readings')
        .select('id, zodiac_sign, personal_focus, status, pdf_url, access_token, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!active) return;

      if (readingRow) {
        setLatestReading(readingRow as UserReadingSummary);
        setHasExistingRequest(true);
        if (readingRow.zodiac_sign) {
          setSelectedSign(readingRow.zodiac_sign);
        }
        if (readingRow.access_token) {
          setSubmittedToken(readingRow.access_token);
        }
        return;
      }

      const { data: legacyRequest } = await supabase
        .from('reading_requests')
        .select('id, zodiac_sign, personal_focus, status, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (active && legacyRequest) {
        setLatestReading(legacyRequest as UserReadingSummary);
        setHasExistingRequest(true);
        if (legacyRequest.zodiac_sign) {
          setSelectedSign(legacyRequest.zodiac_sign);
        }
      }
    }

    void loadLatestUserReading();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (isFreeUser) {
      setDailyTemplate(null);
      setLoadingDailyTemplate(false);
      return;
    }

    let active = true;
    const signToLoad =
      selectedSign ||
      latestReading?.zodiac_sign ||
      'Capricorn';

    async function loadDailyTemplate() {
      setLoadingDailyTemplate(true);
      try {
        const { data: rows } = await supabase
          .from('horoscope_templates')
          .select('*')
          .eq('cadence', 'daily')
          .ilike('zodiac_sign', signToLoad)
          .order('slot_index', { ascending: true })
          .limit(7);

        if (!active) return;

        if (rows && rows.length > 0) {
          const todayIso = new Date().toISOString().slice(0, 10);
          const matchedRow =
            rows.find((r) => {
              const norm = normalizeTemplateRow(r as Record<string, unknown>);
              return norm.skyStrip?.date === todayIso;
            }) || rows[0];

          setDailyTemplate(normalizeTemplateRow(matchedRow as Record<string, unknown>));
        } else {
          setDailyTemplate(null);
        }
      } catch {
        if (active) setDailyTemplate(null);
      } finally {
        if (active) setLoadingDailyTemplate(false);
      }
    }

    void loadDailyTemplate();
    return () => {
      active = false;
    };
  }, [isFreeUser, selectedSign, latestReading?.zodiac_sign]);

  const executeReadingSubmission = useCallback(
    async (
      signValue: string,
      focusValue: string,
      optionalBirth?: { birthDate?: string; birthTime?: string; birthCity?: string },
    ) => {
      if (!user) return;
      setSubmitting(true);
      setGenError('');
      try {
        const generatedToken =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID().replace(/-/g, '')
            : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;

        const birthMeta = [
          optionalBirth?.birthDate ? `Birth Date: ${optionalBirth.birthDate}` : null,
          optionalBirth?.birthTime ? `Birth Time: ${optionalBirth.birthTime}` : null,
          optionalBirth?.birthCity ? `Birth Place: ${optionalBirth.birthCity}` : null,
        ]
          .filter(Boolean)
          .join(' | ');

        const { data, error } = await supabase
          .from('user_readings')
          .insert({
            user_id: user.id,
            email: user.email,
            zodiac_sign: signValue,
            personal_focus: birthMeta
              ? `${focusValue.trim()} (${birthMeta})`
              : focusValue.trim(),
            status: 'pending',
            access_token: generatedToken,
          })
          .select('id, zodiac_sign, personal_focus, status, pdf_url, access_token, created_at')
          .single();

        if (error) {
          throw error;
        }

        const tokenToUse = data?.access_token || generatedToken;
        setLatestReading(data as UserReadingSummary);
        setHasExistingRequest(true);
        setSubmittedToken(tokenToUse);
        await refreshProfile();
      } catch (err) {
        setGenError(err instanceof Error ? err.message : 'Unable to submit your reading request.');
      } finally {
        setSubmitting(false);
      }
    },
    [user, refreshProfile],
  );

  useEffect(() => {
    if (!user || !profile) return;
    const pendingSign = sessionStorage.getItem('pending_reading_sign');
    const pendingFocus = sessionStorage.getItem('pending_reading_focus');
    const pendingBirthDate = sessionStorage.getItem('pending_birth_date') || '';
    const pendingBirthTime = sessionStorage.getItem('pending_birth_time') || '';
    const pendingBirthCity = sessionStorage.getItem('pending_birth_city') || '';
    if (pendingSign && pendingFocus) {
      sessionStorage.removeItem('pending_reading_sign');
      sessionStorage.removeItem('pending_reading_focus');
      sessionStorage.removeItem('pending_birth_date');
      sessionStorage.removeItem('pending_birth_time');
      sessionStorage.removeItem('pending_birth_city');
      setSelectedSign(pendingSign);
      setPersonalFocus(pendingFocus);
      setBirthDate(pendingBirthDate);
      setBirthTime(pendingBirthTime);
      setBirthCity(pendingBirthCity);
      void executeReadingSubmission(pendingSign, pendingFocus, {
        birthDate: pendingBirthDate,
        birthTime: pendingBirthTime,
        birthCity: pendingBirthCity,
      });
    }
  }, [user, profile, executeReadingSubmission]);

  const readingAlreadyRequested = Boolean(
    user && (hasExistingRequest || submittedToken || latestReading?.id),
  );
  const activeToken = (submittedToken || latestReading?.access_token || '').trim() || null;

  const latestStatus = String(latestReading?.status ?? '').toLowerCase().trim();
  const isReadingReady = Boolean(
    latestReading &&
      (latestStatus === 'completed' ||
        latestStatus === 'ready' ||
        latestStatus === 'fulfilled' ||
        latestStatus === '' ||
        Boolean(latestReading.pdf_url)),
  );

  const handleToggleAccount = () => {
    setAccountOpen((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => {
          accountSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 50);
      }
      return next;
    });
  };

  const openReadingPage = (token: string | null) => {
    const clean = (token || '').trim();
    if (clean) {
      if (onNavigateToReading) {
        onNavigateToReading(clean);
        return;
      }
      if (typeof window !== 'undefined') {
        window.history.pushState(null, '', `/reading/${encodeURIComponent(clean)}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
      return;
    }
    if (latestReading?.pdf_url && typeof window !== 'undefined') {
      window.open(latestReading.pdf_url, '_blank', 'noopener,noreferrer');
      return;
    }
    dailyReadingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCompatibilityClick = () => {
    if (onNavigateCompatibility) {
      onNavigateCompatibility();
      return;
    }
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/compatibility');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleBundleSubscriptionClick = async () => {
    setCheckoutError('');
    if (isFreeUser) {
      if (!user) {
        setShowPaywall(true);
        return;
      }

      setCheckoutLoading(true);
      try {
        const url = await createCheckoutSession(BUNDLE_SUBSCRIPTION_PRICE_ID, {
          mode: 'subscription',
          planType: 'bundle_1999_monthly' as never,
          priceType: 'bundle_1999_monthly' as never,
          flow: 'bundle_1999_monthly',
          readingToken: activeToken || undefined,
        });
        window.location.href = url;
      } catch (err) {
        setCheckoutError(
          err instanceof Error ? err.message : 'Unable to start checkout session.',
        );
        setCheckoutLoading(false);
      }
      return;
    }

    if (onNavigateDaily) {
      onNavigateDaily();
      return;
    }
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/daily');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleSignIn = async (savePendingRequest = false) => {
    setGenError('');
    setAuthRedirecting(true);
    if (savePendingRequest && selectedSign && personalFocus.trim()) {
      sessionStorage.setItem('pending_reading_sign', selectedSign);
      sessionStorage.setItem('pending_reading_focus', personalFocus.trim());
      if (birthDate) sessionStorage.setItem('pending_birth_date', birthDate);
      if (birthTime.trim()) sessionStorage.setItem('pending_birth_time', birthTime.trim());
      if (birthCity.trim()) sessionStorage.setItem('pending_birth_city', birthCity.trim());
    }
    trackLeadConversion();
    const { error } = await signInWithGoogle();
    if (error) {
      setGenError(error);
      setAuthRedirecting(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenError('');

    if (!selectedSign) {
      setGenError('Please choose your zodiac sign first.');
      return;
    }

    if (!personalFocus.trim()) {
      setGenError('Please share what you would like us to look into.');
      return;
    }

    if (!user) {
      await handleSignIn(true);
      return;
    }

    await executeReadingSubmission(selectedSign, personalFocus, {
      birthDate,
      birthTime,
      birthCity,
    });
  };

  const scrollToSlide = (index: number) => {
    const wrapped =
      ((index % REPORT_PREVIEW_SLIDES.length) + REPORT_PREVIEW_SLIDES.length) %
      REPORT_PREVIEW_SLIDES.length;
    setActiveSlide(wrapped);
    if (carouselRef.current) {
      const el = carouselRef.current;
      el.scrollTo({
        left: (el.scrollWidth / REPORT_PREVIEW_SLIDES.length) * wrapped,
        behavior: 'smooth',
      });
    }
  };

  const handleCarouselScroll = () => {
    if (!carouselRef.current) return;
    const el = carouselRef.current;
    const slideWidth = el.scrollWidth / REPORT_PREVIEW_SLIDES.length;
    if (slideWidth > 0) {
      const idx = Math.round(el.scrollLeft / slideWidth);
      if (idx !== activeSlide && idx >= 0 && idx < REPORT_PREVIEW_SLIDES.length) {
        setActiveSlide(idx);
      }
    }
  };

  const chosenSignObj = zodiacSigns.find(
    (z) => z.name.toLowerCase() === selectedSign.toLowerCase(),
  );

  const previewSignName =
    dailyTemplate?.zodiac_sign ||
    selectedSign ||
    latestReading?.zodiac_sign ||
    'Capricorn';
  const previewHighlights =
    dailyTemplate?.skyStrip?.highlights && dailyTemplate.skyStrip.highlights.length > 0
      ? dailyTemplate.skyStrip.highlights
      : [
          'Moon shifting across active degree',
          'Mercury and Sun daily pacing window',
          'Alignment tension tracking',
        ];
  const previewHook =
    dailyTemplate?.skyStrip?.hook ||
    'See how daily planetary motion and lunar phase shift your timing.';
  const previewTakeaway =
    dailyTemplate?.takeaway ||
    'Track high-clarity windows early and let slower alignments settle before locking in major decisions.';

  const dailyAndCompatibilitySection = (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
      <section
        ref={dailyReadingRef}
        id="daily-reading"
        className="rounded-3xl border border-champagne-400/35 bg-gradient-to-br from-slate-900/90 via-[#0e1529]/90 to-slate-950/95 backdrop-blur-xl p-6 sm:p-8 shadow-2xl flex flex-col justify-between space-y-6"
      >
        <div className="space-y-4">
          <div className="space-y-1.5 border-b border-white/[0.08] pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-champagne-400/15 border border-champagne-400/35 text-[11px] font-mono uppercase tracking-widest text-champagne-200">
                  <Telescope className="w-3.5 h-3.5" />
                  Daily Reading Horoscope
                </span>
                <span className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[11px] font-mono uppercase tracking-wider text-slate-300">
                  {previewSignName}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setMobileDailyDetailsOpen((prev) => !prev)}
                aria-expanded={mobileDailyDetailsOpen}
                aria-label={
                  mobileDailyDetailsOpen
                    ? 'Collapse daily reading details'
                    : 'Expand daily reading details'
                }
                className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.1] text-[11px] font-mono text-champagne-200 hover:bg-white/[0.08] transition-colors"
              >
                <span>{mobileDailyDetailsOpen ? 'Less' : 'Details'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    mobileDailyDetailsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>

            <h2 className="text-2xl sm:text-3xl font-serif font-light text-champagne-50">
              {isFreeUser
                ? `Daily Sky & Timing for ${previewSignName}`
                : dailyTemplate?.title || `${previewSignName} Sky & Timing Brief`}
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              {isFreeUser
                ? 'Part of the $9.99/month bundle: includes a weekly 10-page reading, personalized daily horoscope, and transit-based compatibility readings.'
                : previewHook}
            </p>
          </div>

          {checkoutError && (
            <p className="text-xs font-mono text-red-300">{checkoutError}</p>
          )}

          <div
            className={`${
              mobileDailyDetailsOpen ? 'block' : 'hidden'
            } lg:block space-y-4`}
          >
            {isFreeUser ? (
              <div className="rounded-2xl bg-black/45 border border-white/[0.08] p-5 text-center space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-champagne-300">
                  <Sparkles className="w-4 h-4" />
                  <span>$9.99/Month Bundle Add-On</span>
                </div>
                <p className="text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
                  Because your core sign and timing baseline are already saved from your initial report, recurring weekly 10-page editions, daily horoscopes, and live transit compatibility checks cost less than starting from scratch each time.
                </p>
              </div>
            ) : loadingDailyTemplate ? (
              <div className="py-4 flex items-center gap-2.5 text-xs font-mono text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-champagne-300" />
                Loading daily sky strip...
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-2.5">
                  {previewHighlights.slice(0, 3).map((item, i) => (
                    <div
                      key={`${item}-${i}`}
                      className="rounded-2xl bg-black/45 border border-champagne-400/15 px-4 py-3 text-xs font-mono text-champagne-100"
                    >
                      {item}
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl bg-champagne-400/[0.07] border border-champagne-400/20 px-4 py-3">
                  <p className="text-xs sm:text-sm text-champagne-100 leading-relaxed">
                    <span className="font-mono uppercase text-[11px] tracking-wider text-champagne-300 mr-2">
                      Daily Takeaway:
                    </span>
                    {previewTakeaway}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => void handleBundleSubscriptionClick()}
            disabled={checkoutLoading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider transition-all duration-200 hover:-translate-y-0.5 hover:bg-champagne-300 hover:shadow-[0_10px_28px_rgba(229,190,123,0.28)] active:translate-y-0 disabled:opacity-50"
          >
            {checkoutLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              isFreeUser && <Lock className="w-3.5 h-3.5" />
            )}
            {isFreeUser
              ? checkoutLoading
                ? 'Opening Checkout...'
                : 'Get $9.99/mo Bundle'
              : 'Open Daily Horoscope'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      <section
        id="compatibility-reading"
        className="rounded-3xl border border-champagne-400/35 bg-gradient-to-br from-slate-900/90 via-[#12162b]/90 to-slate-950/95 backdrop-blur-xl p-6 sm:p-8 shadow-2xl flex flex-col justify-between space-y-6"
      >
        <div className="space-y-4">
          <div className="space-y-1.5 border-b border-white/[0.08] pb-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-champagne-400/15 border border-champagne-400/35 text-[11px] font-mono uppercase tracking-widest text-champagne-200">
                <HeartHandshake className="w-3.5 h-3.5" />
                Compatibility Explorer
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[11px] font-mono uppercase tracking-wider text-slate-300">
                {previewSignName}
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-serif font-light text-champagne-50">
              Pair Dynamics &amp; Best Match
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              Included in the $9.99/month bundle: time-sensitive compatibility readings that shift as celestial objects move, alongside weekly 10-page reports and daily horoscopes.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="rounded-2xl bg-black/45 border border-champagne-400/15 px-4 py-3 text-xs font-mono text-champagne-100">
              Weekly 10-page reading + daily horoscope included
            </div>
            <div className="rounded-2xl bg-black/45 border border-champagne-400/15 px-4 py-3 text-xs font-mono text-champagne-100">
              Reuses your saved sign and chart context for faster updates
            </div>
            <div className="rounded-2xl bg-champagne-400/[0.07] border border-champagne-400/20 px-4 py-3">
              <p className="text-xs sm:text-sm text-champagne-100 leading-relaxed">
                <span className="font-mono uppercase text-[11px] tracking-wider text-champagne-300 mr-2">
                  Transit Focus:
                </span>
                Compatibility readings update dynamically as celestial bodies move across the sky.
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={handleCompatibilityClick}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider transition-all duration-200 hover:-translate-y-0.5 hover:bg-champagne-300 hover:shadow-[0_10px_28px_rgba(229,190,123,0.28)] active:translate-y-0"
          >
            Open Compatibility Reading
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </div>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#04060b] text-slate-100 flex items-center justify-center relative overflow-hidden">
        <StarryBackground />
        <Loader2 className="w-8 h-8 animate-spin text-champagne-300 relative z-10" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#04060b] text-slate-100 selection:bg-champagne-400/20 overflow-x-hidden">
      <StarryBackground />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-champagne-300 hover:text-champagne-100 transition-colors"
          >
            <Compass className="w-4 h-4" />
            Astrologlimpse
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCompatibilityClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-champagne-400/10 border border-champagne-400/30 text-xs font-mono text-champagne-200 hover:bg-champagne-400/20 transition-all"
            >
              <HeartHandshake className="w-3.5 h-3.5 text-champagne-300" />
              Compatibility
            </button>

            {user ? (
              <button
                type="button"
                onClick={handleToggleAccount}
                className="px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-mono text-slate-300 hover:bg-white/[0.08] transition-all"
              >
                {accountOpen ? 'Hide Account' : 'Account'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSignIn(false)}
                disabled={authRedirecting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-champagne-400/15 border border-champagne-400/35 text-xs font-mono text-champagne-100 hover:bg-champagne-400/25 transition-all disabled:opacity-50"
              >
                {authRedirecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Sign In with Google
              </button>
            )}
          </div>
        </header>

        {readingAlreadyRequested ? (
          <>
            {dailyAndCompatibilitySection}

            <section className="rounded-3xl border border-champagne-400/30 bg-slate-900/75 backdrop-blur-xl p-6 sm:p-10 shadow-2xl space-y-6">
              {isReadingReady ? (
                <>
                  <div className="space-y-2.5">
                    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-mono uppercase tracking-widest text-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Reading Ready
                    </span>
                    <h1 className="text-3xl sm:text-4xl font-serif font-light text-champagne-50">
                      Your Reading Is Ready
                    </h1>
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                      Your personalized reading is ready to open. Jump straight into your reading page to view your report and PDF.
                    </p>
                  </div>

                  {latestReading?.personal_focus && (
                    <div className="rounded-2xl bg-black/45 border border-white/[0.08] p-4 space-y-1">
                      <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                        {latestReading.zodiac_sign ? `${latestReading.zodiac_sign} Request` : 'Your Request'}
                      </p>
                      <p className="text-sm text-slate-200">{latestReading.personal_focus}</p>
                    </div>
                  )}

                  <div className="flex flex-wrap justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => openReadingPage(activeToken)}
                      className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider transition-all duration-200 hover:-translate-y-0.5 hover:bg-champagne-300 hover:shadow-[0_10px_28px_rgba(229,190,123,0.28)] active:translate-y-0"
                    >
                      Open Reading
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-2.5">
                    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-champagne-400/15 border border-champagne-400/35 text-[11px] font-mono uppercase tracking-widest text-champagne-200">
                      <Mail className="w-3.5 h-3.5" />
                      Reading In Preparation
                    </span>
                    <h1 className="text-3xl sm:text-4xl font-serif font-light text-champagne-50">
                      Your Reading Is on the Way
                    </h1>
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                      Your request is logged and your full report will be delivered to your inbox within 72 hours, or you receive a full refund.
                    </p>
                  </div>

                  {latestReading?.personal_focus && (
                    <div className="rounded-2xl bg-black/45 border border-white/[0.08] p-4 space-y-1">
                      <p className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                        {latestReading.zodiac_sign ? `${latestReading.zodiac_sign} Request` : 'Your Request'}
                      </p>
                      <p className="text-sm text-slate-200">{latestReading.personal_focus}</p>
                    </div>
                  )}

                  <div className="space-y-4 pt-2 text-center">
                    <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto leading-relaxed">
                      Please allow up to <span className="text-champagne-200 font-medium">72 hours</span> for delivery. We use that window to gather and calibrate the planetary, lunar, and timing metrics needed for your report, or issue a full refund if missed.
                    </p>

                    <div className="flex flex-wrap justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => openReadingPage(activeToken)}
                        className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider transition-all duration-200 hover:-translate-y-0.5 hover:bg-champagne-300 hover:shadow-[0_10px_28px_rgba(229,190,123,0.28)] active:translate-y-0"
                      >
                        My Astrological Report
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          </>
        ) : (
          <>
            <section
              ref={requestSectionRef}
              className="rounded-3xl border border-champagne-400/30 bg-slate-900/75 backdrop-blur-xl p-6 sm:p-10 shadow-2xl space-y-6"
            >
              <div className="space-y-2">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-champagne-400/15 border border-champagne-400/35 text-[11px] font-mono uppercase tracking-widest text-champagne-200">
                  <Sparkles className="w-3.5 h-3.5" />
                  Personal Reading Request
                </span>
                <h1 className="text-3xl sm:text-4xl font-serif font-light text-champagne-50">
                  {user
                    ? 'Request Your Personal Reading'
                    : 'Enter Your Question and Sign Up for Your Reading'}
                </h1>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                  Select your zodiac sign and share what is weighing on your mind. Birth date, time, and place are optional if you prefer to share only your sign.
                </p>
              </div>

              <form onSubmit={handleSubmitRequest} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="relative">
                    <label className="block text-[11px] font-mono uppercase tracking-widest text-champagne-300 mb-2">
                      Zodiac Sign *
                    </label>
                    <button
                      type="button"
                      onClick={() => setSignDropdownOpen((o) => !o)}
                      className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-black/50 border border-white/[0.1] text-sm font-serif text-champagne-50 hover:border-champagne-400/40 transition-colors"
                    >
                      <span className="flex items-center gap-2.5">
                        {chosenSignObj ? (
                          <>
                            <ZodiacSymbol sign={chosenSignObj} className="w-4 h-4 text-champagne-300" />
                            {chosenSignObj.name}
                          </>
                        ) : (
                          <span className="text-slate-400">Select sign</span>
                        )}
                      </span>
                      <ChevronDown className="w-4 h-4 text-champagne-300" />
                    </button>

                    {signDropdownOpen && (
                      <div className="absolute z-20 mt-1.5 w-full max-h-60 overflow-y-auto rounded-xl bg-slate-950 border border-champagne-400/25 shadow-2xl py-1">
                        {zodiacSigns.map((sign) => (
                          <button
                            key={sign.name}
                            type="button"
                            onClick={() => {
                              setSelectedSign(sign.name);
                              setSignDropdownOpen(false);
                            }}
                            className="w-full flex items-center justify-between px-4 py-2 text-left text-sm font-serif text-slate-200 hover:bg-champagne-400/10 hover:text-champagne-100"
                          >
                            <span className="flex items-center gap-2.5">
                              <ZodiacSymbol sign={sign} className="w-4 h-4 text-champagne-300" />
                              {sign.name}
                            </span>
                            {selectedSign === sign.name && (
                              <Check className="w-4 h-4 text-champagne-300" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="dashboard-birth-date"
                      className="block text-[11px] font-mono uppercase tracking-widest text-slate-300 mb-2"
                    >
                      Birth Date (Optional)
                    </label>
                    <input
                      id="dashboard-birth-date"
                      type="date"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full rounded-xl bg-black/50 border border-white/[0.1] px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-champagne-400/50 transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="dashboard-birth-time"
                      className="block text-[11px] font-mono uppercase tracking-widest text-slate-300 mb-2"
                    >
                      Birth Time (Optional)
                    </label>
                    <input
                      id="dashboard-birth-time"
                      type="time"
                      value={birthTime}
                      onChange={(e) => setBirthTime(e.target.value)}
                      className="w-full rounded-xl bg-black/50 border border-white/[0.1] px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-champagne-400/50 transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="dashboard-birth-city"
                      className="block text-[11px] font-mono uppercase tracking-widest text-slate-300 mb-2"
                    >
                      Birth Place (Optional)
                    </label>
                    <input
                      id="dashboard-birth-city"
                      type="text"
                      value={birthCity}
                      onChange={(e) => setBirthCity(e.target.value)}
                      placeholder="City, Country"
                      className="w-full rounded-xl bg-black/50 border border-white/[0.1] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-champagne-400/50 transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="dashboard-personal-focus"
                    className="block text-[11px] font-mono uppercase tracking-widest text-champagne-300 mb-2"
                  >
                    Your Question or Situation *
                  </label>
                  <textarea
                    id="dashboard-personal-focus"
                    rows={3}
                    value={personalFocus}
                    onChange={(e) => setPersonalFocus(e.target.value)}
                    placeholder="Tell us what you want us to examine, such as a relationship crossroads, career decision, or turning point..."
                    className="w-full rounded-xl bg-black/50 border border-white/[0.1] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-champagne-400/50 transition-colors"
                  />
                </div>

                {genError && (
                  <p className="text-xs font-mono text-red-300">{genError}</p>
                )}

                <div className="flex flex-col items-center justify-center pt-1 space-y-2.5 text-center">
                  <button
                    type="submit"
                    disabled={submitting || authRedirecting}
                    className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-champagne-400 text-slate-950 font-mono text-xs font-semibold uppercase tracking-wider transition-all duration-200 hover:-translate-y-0.5 hover:bg-champagne-300 hover:shadow-[0_10px_28px_rgba(229,190,123,0.28)] active:translate-y-0 disabled:opacity-50"
                  >
                    {(submitting || authRedirecting) && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    {user ? 'Request My Reading' : 'Sign Up and Request Reading'}
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <p className="text-xs text-slate-300">
                    Custom reports are prepared and delivered to your inbox within 72 hours, or you receive a full refund.
                  </p>
                </div>
              </form>
            </section>

            <section className="space-y-4">
              <div className="space-y-1">
                <span className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                  Report Preview
                </span>
                <h2 className="text-2xl sm:text-3xl font-serif font-light text-champagne-50">
                  Inside the Report
                </h2>
                <p className="text-sm text-slate-300 max-w-2xl">
                  See how planetary motion, emotional tides, timing windows, and life focus areas are structured.
                </p>
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => scrollToSlide(activeSlide - 1)}
                  aria-label="Previous report page"
                  className="absolute inset-y-0 left-0 w-10 sm:w-14 z-20 flex items-center justify-center rounded-l-3xl text-champagne-200/45 hover:text-champagne-100 hover:bg-gradient-to-r hover:from-white/[0.06] hover:to-transparent active:bg-white/[0.08] transition-all cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSlide(activeSlide + 1)}
                  aria-label="Next report page"
                  className="absolute inset-y-0 right-0 w-10 sm:w-14 z-20 flex items-center justify-center rounded-r-3xl text-champagne-200/45 hover:text-champagne-100 hover:bg-gradient-to-l hover:from-white/[0.06] hover:to-transparent active:bg-white/[0.08] transition-all cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>

                <div
                  ref={carouselRef}
                  onScroll={handleCarouselScroll}
                  className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth gap-5 pb-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {REPORT_PREVIEW_SLIDES.map((slide, idx) => (
                    <article
                      key={slide.code}
                      className="snap-start shrink-0 w-full rounded-3xl border border-champagne-400/25 bg-gradient-to-br from-slate-900/90 via-[#0b1020]/90 to-slate-950/95 px-9 py-6 sm:px-16 sm:py-8 space-y-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-4">
                        <span className="text-xs font-mono uppercase tracking-widest text-champagne-300">
                          {slide.code}
                        </span>
                        <span className="text-xs font-mono text-slate-400">
                          Page {idx + 1} of {REPORT_PREVIEW_SLIDES.length}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                        <SlideTelemetryFigure slide={slide} />

                        <div className="space-y-3">
                          <h3 className="text-xl sm:text-2xl font-serif text-champagne-50">
                            {slide.title}
                          </h3>
                          <p className="text-xs font-mono uppercase tracking-wider text-champagne-300/90">
                            {slide.subtitle}
                          </p>

                          <button
                            type="button"
                            onClick={() => setMobileSlideNotesOpen((prev) => !prev)}
                            className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-champagne-200 hover:bg-white/[0.08] transition-colors"
                          >
                            <span>{mobileSlideNotesOpen ? 'Hide Notes' : 'Read Notes'}</span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform ${
                                mobileSlideNotesOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          <div
                            className={`${
                              mobileSlideNotesOpen ? 'block' : 'hidden'
                            } md:block space-y-2.5`}
                          >
                            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                              {slide.insight}
                            </p>
                            <p className="text-xs sm:text-sm text-champagne-100/90 leading-relaxed">
                              {slide.expectation}
                            </p>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-center gap-2">
                {REPORT_PREVIEW_SLIDES.map((slide, idx) => (
                  <button
                    key={slide.code}
                    type="button"
                    onClick={() => scrollToSlide(idx)}
                    aria-label={`Go to slide ${idx + 1}`}
                    className={`h-2 rounded-full transition-all duration-200 ${
                      activeSlide === idx
                        ? 'w-7 bg-champagne-300'
                        : 'w-2 bg-white/20 hover:bg-white/40'
                    }`}
                  />
                ))}
              </div>
            </section>

            <section className="rounded-3xl border border-white/[0.08] bg-slate-900/55 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                    Reader Notes
                  </span>
                  <h2 className="text-xl sm:text-2xl font-serif font-light text-champagne-50">
                    What Readers Say
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setReviewsOpen((prev) => !prev)}
                  aria-expanded={reviewsOpen}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs font-mono text-champagne-200 hover:bg-white/[0.08] transition-colors"
                >
                  <span>{reviewsOpen ? 'Hide Notes' : 'Show Notes'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      reviewsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {reviewsOpen && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  {READER_REVIEWS.map((rev) => (
                    <div
                      key={rev.author}
                      className="rounded-2xl bg-black/40 border border-white/[0.07] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center gap-1 text-champagne-300">
                          <Star className="w-3.5 h-3.5 fill-champagne-300" />
                          <Star className="w-3.5 h-3.5 fill-champagne-300" />
                          <Star className="w-3.5 h-3.5 fill-champagne-300" />
                          <Star className="w-3.5 h-3.5 fill-champagne-300" />
                          <Star className="w-3.5 h-3.5 fill-champagne-300" />
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          &ldquo;{rev.quote}&rdquo;
                        </p>
                      </div>

                      <div className="text-[11px] font-mono text-champagne-200/90">
                        {rev.author} · <span className="text-slate-400">{rev.sign}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-3xl border border-white/[0.08] bg-slate-900/60 p-6 sm:p-8 space-y-6">
              <div className="space-y-1.5">
                <span className="text-[11px] font-mono uppercase tracking-widest text-champagne-300">
                  Edition Structure
                </span>
                <h2 className="text-2xl sm:text-3xl font-serif font-light text-champagne-50">
                  What You Get Today
                </h2>
                <p className="text-sm text-slate-300 max-w-2xl">
                  Nothing is delivered upfront. Your report is prepared within 72 hours (or refunded in full) while we gather and calibrate all required sky and timing metrics.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {WHAT_YOU_GET_TODAY.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="rounded-2xl bg-black/40 border border-white/[0.07] p-5 space-y-2"
                    >
                      <div className="w-9 h-9 rounded-xl bg-champagne-400/10 border border-champagne-400/25 flex items-center justify-center text-champagne-300">
                        <Icon className="w-4 h-4" />
                      </div>
                      <h3 className="text-base font-serif text-champagne-100">{item.title}</h3>
                      <p className="text-xs text-slate-300 leading-relaxed">{item.description}</p>
                    </div>
                  );
                })}
              </div>
            </section>

            {dailyAndCompatibilitySection}
          </>
        )}

        {user && accountOpen && (
          <section ref={accountSectionRef} id="account-settings" className="pt-2">
            <AccountSettings />
          </section>
        )}
      </div>

      <PaywallModal open={showPaywall} onClose={() => setShowPaywall(false)} />
    </div>
  );
}
