import React from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { TONES, Tone } from './badge';
import { cx } from './format';

/** Titled container for one topic. */
export function Panel({ title, actions, children, className, bodyClassName = 'p-4' }: {
  title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string;
}) {
  return (
    <section className={cx('panel', className)}>
      {(title || actions) && (
        <header className="flex min-h-[42px] items-center justify-between gap-2 border-b border-line px-4 py-1.5">
          <h3 className="eyebrow">{title}</h3>
          <div className="flex items-center gap-1.5">{actions}</div>
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/** One headline number. */
export function Stat({ label, value, sub, icon }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="panel min-w-0 px-4 py-3">
      <div className="eyebrow flex items-center gap-1.5">{icon}<span className="truncate">{label}</span></div>
      <div className="mt-1.5 truncate text-2xl font-semibold leading-tight tracking-tight text-fg">{value}</div>
      {sub && <div className="mt-1 text-[11px] text-subtle">{sub}</div>}
    </div>
  );
}


export function Empty({ icon, title, action, children, fill }: {
  icon?: React.ReactNode; title?: string; action?: React.ReactNode; children?: React.ReactNode; fill?: boolean;
}) {
  return (
    <div className={cx('relative flex flex-col items-center justify-center gap-2 px-6 text-center text-xs text-subtle', fill ? 'h-full flex-1' : 'py-6')}>
      {fill && <div className="grid-field pointer-events-none absolute inset-0" />}
      {icon && <div className="relative mb-1 flex h-12 w-12 items-center justify-center rounded-xl border border-line-strong/60 bg-surface text-accent">{icon}</div>}
      {title && <p className="relative text-sm font-medium text-fg">{title}</p>}
      {children && <div className="relative max-w-md leading-relaxed">{children}</div>}
      {action && <div className="relative mt-2">{action}</div>}
    </div>
  );
}

export function Loading({ children }: { children?: React.ReactNode }) {
  return <Empty fill icon={<Loader2 size={20} className="animate-spin" />}>{children}</Empty>;
}

/** Inline message, by default an error. */
export function Notice({ tone = 'danger', children, onDismiss, className }: {
  tone?: Tone; children: React.ReactNode; onDismiss?: () => void; className?: string;
}) {
  return (
    <div role={tone === 'danger' ? 'alert' : undefined} className={cx('flex items-start gap-2 rounded-md border px-3 py-2 text-xs leading-relaxed', TONES[tone], className)}>
      <AlertTriangle size={14} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 select-text break-words">{children}</div>
      {onDismiss && <button type="button" onClick={onDismiss} title="Dismiss" aria-label="Dismiss"><X size={13} /></button>}
    </div>
  );
}
