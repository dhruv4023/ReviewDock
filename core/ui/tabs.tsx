import React from 'react';
import { cx } from './format';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  count?: number;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}

/** Underlined tabs that switch the content below. */
export function Tabs<T extends string>({ items, value, onChange, className }: TabsProps<T>) {
  return (
    <div role="tablist" className={cx('flex shrink-0 gap-1', className)}>
      {items.map(t => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === value}
          onClick={() => onChange(t.id)}
          className={cx(
            'relative inline-flex h-10 items-center gap-1.5 px-3 text-xs font-medium transition',
            t.id === value ? 'text-accent' : 'text-subtle hover:text-soft',
          )}
        >
          {t.icon}{t.label}
          {t.count !== undefined && <span className="font-mono text-[11px] opacity-70">{t.count}</span>}
          {t.id === value && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent shadow-glow" />}
        </button>
      ))}
    </div>
  );
}

/** Compact segmented control, for filtering what is already shown. */
export function Segmented<T extends string>({ items, value, onChange, className }: TabsProps<T>) {
  return (
    <div className={cx('inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-line bg-canvas p-0.5', className)}>
      {items.map(t => (
        <button
          key={t.id}
          type="button"
          aria-pressed={t.id === value}
          onClick={() => onChange(t.id)}
          className={cx(
            'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition',
            t.id === value ? 'bg-hover text-fg' : 'text-subtle hover:text-soft',
          )}
        >
          {t.icon}{t.label}
          {t.count !== undefined && <span className={cx('font-mono text-[11px]', t.id === value ? 'text-accent' : 'text-faint')}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
