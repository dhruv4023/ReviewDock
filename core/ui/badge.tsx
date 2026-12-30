import React from 'react';
import { X } from 'lucide-react';
import { cx } from './format';

export type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger' | 'info' | 'violet';

export const TONES: Record<Tone, string> = {
  neutral: 'border-line-strong/70 bg-raised text-muted',
  accent: 'border-accent/35 bg-accent/10 text-accent',
  ok: 'border-ok/35 bg-ok/10 text-ok',
  warn: 'border-warn/35 bg-warn/10 text-warn',
  danger: 'border-danger/35 bg-danger/10 text-danger',
  info: 'border-info/35 bg-info/10 text-info',
  violet: 'border-violet/35 bg-violet/10 text-violet',
};

export function Badge({ tone = 'neutral', className, children, ...rest }: { tone?: Tone } & React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cx('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 py-px text-[11px] font-medium tabular-nums', TONES[tone], className)}
      {...rest}
    >
      {children}
    </span>
  );
}

/** Toggleable filter with a count. */
export function FilterChip({ tone = 'accent', icon, label, count, active, title, onClick }: {
  tone?: Tone; icon?: React.ReactNode; label: string; count: number; active: boolean; title?: string; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={count === 0 && !active}
      aria-pressed={active}
      title={title}
      className={cx(
        'inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs transition disabled:cursor-default disabled:opacity-50',
        count > 0 || active ? cx(TONES[tone], 'hover:brightness-125') : 'border-line text-subtle',
        active && 'ring-1 ring-current',
      )}
    >
      {icon} {label} <span className="font-mono font-medium tabular-nums">{count}</span>
      {active && <X size={11} />}
    </button>
  );
}
