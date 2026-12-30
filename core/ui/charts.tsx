import React, { useEffect, useRef, useState } from 'react';
import { cx } from './format';

/** Fills for charts, checked for color-blind separation on `surface`. */
export const CHART = {
  main: 'var(--chart-main)',
  ok: 'var(--chart-ok)',
  warn: 'var(--chart-warn)',
  danger: 'var(--chart-danger)',
  neutral: 'var(--chart-neutral)',
};

export function Progress({ percent, className }: { percent: number; className?: string }) {
  return (
    <div role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className={cx('h-1.5 overflow-hidden rounded-full bg-raised', className)}>
      <div className="h-full rounded-full bg-accent shadow-glow transition-all" style={{ width: `${percent}%` }} />
    </div>
  );
}

export interface BarItem {
  key: string;
  label?: string;
  value: number;
}

/** Ranked horizontal bars; every bar carries its value. */
export function BarList({ items, labelWidth = 'w-40' }: { items: BarItem[]; labelWidth?: string }) {
  const max = Math.max(1, ...items.map(i => i.value));
  return (
    <ul className="space-y-1">
      {items.map(i => (
        <li key={i.key} title={`${i.label ?? i.key}: ${i.value}`} className="group -mx-2 flex items-center gap-3 rounded px-2 py-1 text-xs hover:bg-raised/60">
          <span className={cx('shrink-0 truncate text-muted group-hover:text-fg', labelWidth)}>{i.label ?? i.key}</span>
          <span className="h-2 flex-1">
            <span className="block h-2 rounded-r transition-all duration-500" style={{ width: `${(i.value / max) * 100}%`, minWidth: 2, background: CHART.main }} />
          </span>
          <span className="w-10 text-right font-mono tabular-nums text-soft">{i.value.toLocaleString()}</span>
        </li>
      ))}
    </ul>
  );
}

/** Parts of a whole as one bar with a labelled legend. */
export function SegmentBar({ segments }: { segments: { label: string; value: number; color: string }[] }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  return (
    <div>
      <div className="flex h-3 gap-0.5">
        {total === 0 && <span className="flex-1 rounded bg-raised" />}
        {segments.filter(s => s.value > 0).map(s => (
          <span key={s.label} title={`${s.label}: ${s.value}`} className="rounded-sm transition-all duration-500 first:rounded-l last:rounded-r hover:brightness-125" style={{ flexGrow: s.value, minWidth: 4, background: s.color }} />
        ))}
      </div>
      <ul className="mt-4 space-y-2">
        {segments.map(s => (
          <li key={s.label} className="flex items-center gap-2 text-xs text-muted">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
            <span className="ml-auto font-mono tabular-nums text-fg">{s.value.toLocaleString()}</span>
            <span className="w-10 text-right font-mono text-[11px] tabular-nums text-subtle">{total ? Math.round((s.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const H = 180;
const PAD = { left: 34, right: 12, top: 12, bottom: 24 };

/** Single series over time with a crosshair tooltip. */
export function AreaChart({ data, unit }: { data: { label: string; value: number }[]; unit: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const n = data.length;
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = H - PAD.top - PAD.bottom;
  // An even maximum keeps the middle tick a whole number.
  const max = Math.max(2, Math.ceil(Math.max(...data.map(d => d.value), 0) / 2) * 2);
  const x = (i: number) => PAD.left + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH * (1 - v / max);
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join('');
  const step = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(innerW / 70))));

  const onMove = (e: React.MouseEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left - PAD.left;
    setHover(n === 1 ? 0 : Math.min(n - 1, Math.max(0, Math.round((px / innerW) * (n - 1)))));
  };

  return (
    <div ref={box} className="relative" style={{ height: H }} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      {width > 0 && n > 0 && (
        <svg width={width} height={H} role="img" aria-label={data.map(d => `${d.label}: ${d.value} ${unit}`).join(', ')}>
          <defs>
            <linearGradient id="core-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={CHART.main} stopOpacity=".18" />
              <stop offset="1" stopColor={CHART.main} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, max / 2, max].map(v => (
            <g key={v}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} className="stroke-line" />
              <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" className="fill-subtle font-mono text-[11px]">{v}</text>
            </g>
          ))}
          <path d={`${line}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill="url(#core-area)" />
          <path d={line} fill="none" stroke={CHART.main} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {data.map((d, i) => (n - 1 - i) % step === 0 && (
            <text key={i} x={x(i)} y={H - 6} textAnchor={n > 1 && i === n - 1 ? 'end' : 'middle'} className="fill-subtle text-[11px]">{d.label}</text>
          ))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={y(0)} className="stroke-line-strong" />}
          {(hover !== null || n === 1) && (
            <circle cx={x(hover ?? 0)} cy={y(data[hover ?? 0].value)} r="4.5" fill={CHART.main} strokeWidth="2" className="stroke-surface" />
          )}
        </svg>
      )}
      {hover !== null && data[hover] && (
        <div
          className="pointer-events-none absolute top-0 whitespace-nowrap rounded-md border border-line-strong bg-raised px-2.5 py-1.5 text-xs shadow-pop"
          style={x(hover) > width / 2 ? { right: width - x(hover) + 10 } : { left: x(hover) + 10 }}
        >
          <span className="font-mono font-medium text-fg">{data[hover].value.toLocaleString()}</span>
          <span className="text-muted"> {unit} · {data[hover].label}</span>
        </div>
      )}
    </div>
  );
}
