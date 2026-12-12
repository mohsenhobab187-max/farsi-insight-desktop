import React, { useState } from 'react';
import { toPersianDigits } from '../engines/preprocessing';

interface TrendPoint {
  date: string;
  total: number;
  positive: number;
  negative: number;
  neutral: number;
  mixed: number;
  netScore: number;
}

export const SentimentCompositionBar: React.FC<{
  positive: number;
  mixed: number;
  neutral: number;
  negative: number;
}> = ({ positive, mixed, neutral, negative }) => {
  const total = positive + mixed + neutral + negative;
  if (total === 0) return null;

  const segments = [
    { label: 'مثبت', count: positive, pct: (positive / total) * 100, color: 'bg-emerald-600', dot: 'text-emerald-700' },
    { label: 'ترکیبی', count: mixed, pct: (mixed / total) * 100, color: 'bg-amber-500', dot: 'text-amber-700' },
    { label: 'خنثی', count: neutral, pct: (neutral / total) * 100, color: 'bg-slate-400', dot: 'text-slate-700' },
    { label: 'منفی', count: negative, pct: (negative / total) * 100, color: 'bg-rose-600', dot: 'text-rose-700' },
  ];

  return (
    <div className="space-y-2.5">
      <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex gap-0.5">
        {segments.map((seg) =>
          seg.count > 0 ? (
            <div
              key={seg.label}
              className={`h-full ${seg.color} transition-all duration-300`}
              style={{ width: `${seg.pct}%` }}
              title={`${seg.label}: ${toPersianDigits(seg.count)} (${toPersianDigits(seg.pct.toFixed(1))}٪)`}
            />
          ) : null
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center gap-1.5">
            <span className={`font-semibold ${seg.dot}`}>{seg.label}</span>
            <span className="font-mono-num tabular-nums text-slate-500">
              {toPersianDigits(seg.pct.toFixed(1))}٪ ({toPersianDigits(seg.count)})
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const TemporalSentimentChart: React.FC<{ data: TrendPoint[] }> = ({ data }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-60 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
        داده‌های دارای تاریخ معتبر برای رسم نمودار زمانی یافت نشد.
      </div>
    );
  }

  const width = 680;
  const height = 230;
  const padX = 44;
  const padY = 24;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = data.map((d, i) => {
    const x = data.length === 1 ? padX + innerW / 2 : padX + (i / (data.length - 1)) * innerW;
    const safeScore = Number.isFinite(d.netScore) ? Math.max(-100, Math.min(100, d.netScore)) : 0;
    const y = padY + ((100 - safeScore) / 200) * innerH;
    return { x, y, ...d };
  });

  const zeroY = padY + innerH / 2;
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x} ${height - padY} L ${points[0].x} ${height - padY} Z`
      : '';

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-60 overflow-visible"
        role="img"
        aria-label="نمودار روند تغییرات احساسات"
      >
        <defs>
          <linearGradient id="fiTrendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[-100, -50, 0, 50, 100].map((val) => {
          const y = padY + ((100 - val) / 200) * innerH;
          return (
            <g key={val}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke={val === 0 ? '#94A3B8' : '#E2E8F0'}
                strokeDasharray={val === 0 ? '4 4' : undefined}
                strokeWidth="1"
              />
              <text x={padX - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px] font-mono-num">
                {val > 0 ? `+${val}` : val}
              </text>
            </g>
          );
        })}

        <line x1={padX} y1={zeroY} x2={width - padX} y2={zeroY} stroke="#CBD5E1" strokeWidth="1" />

        {points.length > 1 && <path d={areaPath} fill="url(#fiTrendFill)" />}
        {points.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="#1D4ED8"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {hoverIdx !== null && points[hoverIdx] && (
          <line
            x1={points[hoverIdx].x}
            y1={padY}
            x2={points[hoverIdx].x}
            y2={height - padY}
            stroke="#94A3B8"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
        )}

        {points.map((p, idx) => {
          const isHovered = hoverIdx === idx;
          const color = p.netScore > 10 ? '#059669' : p.netScore < -10 ? '#DC2626' : '#475569';
          return (
            <g
              key={p.date}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={p.x} cy={p.y} r={12} fill="transparent" />
              <circle
                cx={p.x}
                cy={p.y}
                r={isHovered ? 6 : 4}
                fill={color}
                stroke="#FFFFFF"
                strokeWidth="2"
              />
              {(data.length <= 8 || idx % Math.ceil(data.length / 7) === 0 || idx === data.length - 1) && (
                <text x={p.x} y={height - 4} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono-num">
                  {p.date}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && points[hoverIdx] && (
        <div className="mt-2 px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <span className="font-medium tabular-nums">تاریخ: {points[hoverIdx].date}</span>
          <span className="tabular-nums">شاخص خالص: {toPersianDigits(points[hoverIdx].netScore)}٪</span>
          <span className="tabular-nums text-slate-300">
            مثبت {toPersianDigits(points[hoverIdx].positive)} · منفی {toPersianDigits(points[hoverIdx].negative)} · ترکیبی {toPersianDigits(points[hoverIdx].mixed)}
          </span>
        </div>
      )}
    </div>
  );
};

export const DivergingAspectChart: React.FC<{
  items: Array<{ aspect: string; positiveCount: number; negativeCount: number }>;
}> = ({ items }) => {
  if (items.length === 0) {
    return <p className="text-sm text-slate-500 py-6 text-center">داده‌ای برای مقایسه جنبه‌ها یافت نشد.</p>;
  }
  const maxSide = Math.max(...items.flatMap((i) => [i.positiveCount, i.negativeCount]), 1);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-[11px] text-slate-500 pb-1 border-b border-slate-100">
        <span>جنبه</span>
        <div className="flex items-center gap-6">
          <span className="text-emerald-700 font-medium">تعریف مثبت</span>
          <span className="text-rose-700 font-medium">انتقاد منفی</span>
        </div>
      </div>
      {items.map((item) => {
        const posW = (item.positiveCount / maxSide) * 100;
        const negW = (item.negativeCount / maxSide) * 100;
        return (
          <div key={item.aspect} className="grid grid-cols-12 items-center gap-3 text-xs">
            <div className="col-span-4 font-medium text-slate-800 truncate">{item.aspect}</div>
            <div className="col-span-8 grid grid-cols-2 items-center gap-1">
              {/* Positive bar extending toward center-left */}
              <div className="flex items-center justify-end gap-2">
                <span className="font-mono-num tabular-nums text-[11px] text-emerald-700">
                  {toPersianDigits(item.positiveCount)}
                </span>
                <div className="w-full h-2 bg-slate-100 rounded-r-full overflow-hidden flex justify-end">
                  <div
                    className="h-full bg-emerald-600 rounded-r-full transition-all duration-300"
                    style={{ width: `${posW}%` }}
                  />
                </div>
              </div>
              {/* Negative bar extending toward right */}
              <div className="flex items-center gap-2">
                <div className="w-full h-2 bg-slate-100 rounded-l-full overflow-hidden flex justify-start">
                  <div
                    className="h-full bg-rose-600 rounded-l-full transition-all duration-300"
                    style={{ width: `${negW}%` }}
                  />
                </div>
                <span className="font-mono-num tabular-nums text-[11px] text-rose-700">
                  {toPersianDigits(item.negativeCount)}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

interface BarItem {
  label: string;
  value: number;
  secondaryValue?: number;
  colorClass?: string;
  hint?: string;
}

export const HorizontalDistributionList: React.FC<{
  items: BarItem[];
  emptyText?: string;
}> = ({ items, emptyText = 'داده‌ای برای نمایش وجود ندارد.' }) => {
  if (items.length === 0) {
    return <p className="text-sm text-slate-500 py-6 text-center">{emptyText}</p>;
  }
  const maxVal = Math.max(...items.map((i) => i.value), 1);

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const pct = Math.round((item.value / maxVal) * 100);
        return (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800 truncate max-w-[65%]">{item.label}</span>
              <span className="text-slate-600 tabular-nums font-mono-num">
                {toPersianDigits(item.value)}
                {item.hint ? ` · ${item.hint}` : ''}
              </span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${item.colorClass || 'bg-blue-700'}`}
                style={{ width: `${Math.max(3, pct)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
