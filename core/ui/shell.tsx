import React, { useCallback, useState } from 'react';
import { cx } from './format';

export interface NavItem<T extends string> {
  id: T;
  label: string;
  icon: React.ReactNode;
}

/** App frame: title bar, navigation rail, content and a bottom area. */
export function AppShell<T extends string>({ logo, title, actions, nav, value, onNavigate, bottom, children }: {
  logo?: React.ReactNode; title: string;
  /** Right side of the title bar. */
  actions?: React.ReactNode;
  nav: NavItem<T>[]; value: T; onNavigate: (id: T) => void;
  bottom?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-fg">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-surface pl-[22px] pr-4">
        <div className="flex items-center gap-4">
          <span className="flex w-9 justify-center text-accent">{logo}</span>
          <span className="text-sm font-semibold tracking-tight">{title}</span>
        </div>
        <div className="flex items-center gap-1.5">{actions}</div>
      </header>
      <div className="flex min-h-0 flex-1">
        <nav aria-label="Main" className="flex w-20 shrink-0 flex-col gap-1 border-r border-line bg-surface px-2 py-3">
          {nav.map(n => (
            <button
              key={n.id}
              type="button"
              aria-current={n.id === value ? 'page' : undefined}
              onClick={() => onNavigate(n.id)}
              className={cx(
                'relative flex h-14 flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium transition',
                n.id === value ? 'bg-accent/10 text-accent' : 'text-subtle hover:bg-raised hover:text-soft',
              )}
            >
              {n.id === value && <span className="absolute -left-2 h-7 w-0.5 rounded-r-full bg-accent shadow-glow" />}
              {n.icon}
              {n.label}
            </button>
          ))}
        </nav>
        <main className="flex min-w-0 flex-1 overflow-hidden">{children}</main>
      </div>
      {bottom}
    </div>
  );
}

/** Heading and controls above a view. */
export function Toolbar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx('flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-surface/60 px-4 py-2', className)}>{children}</div>;
}

/** Size of a pane that is dragged by its left ('x') or top ('y') edge, remembered in localStorage. */
export function useResizable({ storageKey, axis, initial, min, max }: {
  storageKey: string; axis: 'x' | 'y'; initial: number; min: number; max: number;
}) {
  const [size, setSize] = useState(() => {
    const saved = Number(localStorage.getItem(storageKey));
    return saved >= min && saved <= max ? saved : initial;
  });
  const onResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const pos = (ev: { clientX: number; clientY: number }) => (axis === 'x' ? ev.clientX : ev.clientY);
    const start = pos(e);
    let current = size;
    const onMove = (ev: MouseEvent) => {
      current = Math.min(max, Math.max(min, size + start - pos(ev)));
      setSize(current);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      localStorage.setItem(storageKey, String(current));
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [axis, max, min, size, storageKey]);
  return { size, onResizeStart };
}

/** Drag edge for useResizable; the parent must be `relative`. */
export function ResizeHandle({ axis, onMouseDown }: { axis: 'x' | 'y'; onMouseDown: (e: React.MouseEvent) => void }) {
  return (
    <div
      onMouseDown={onMouseDown}
      title="Drag to resize"
      className={cx(
        'absolute left-0 top-0 z-10 transition hover:bg-accent/60',
        axis === 'x' ? 'h-full w-1 cursor-col-resize' : 'h-1 w-full cursor-row-resize',
      )}
    />
  );
}
