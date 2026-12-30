import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IconButton } from './button';
import { cx } from './format';

/** Modal window. Escape and a click outside close it unless `locked`. */
export function Dialog({ title, subtitle, icon, actions, footer, children, onClose, locked, bare, size = 'md', className, bodyClassName = 'p-5' }: {
  title: React.ReactNode; subtitle?: React.ReactNode; icon?: React.ReactNode;
  /** Shown in the header, before the close button. */
  actions?: React.ReactNode;
  footer?: React.ReactNode; children: React.ReactNode; onClose: () => void; locked?: boolean;
  /** No header bar: the content has its own heading, `title` is only the accessible name. */
  bare?: boolean;
  size?: 'md' | 'lg' | 'xl'; className?: string; bodyClassName?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Focus moves into the dialog and returns to where it was afterwards.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    if (!ref.current?.contains(before)) ref.current?.focus();
    return () => before?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !locked) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, locked]);

  const width = { md: 'max-w-md', lg: 'max-w-2xl', xl: 'max-w-6xl' }[size];

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-void/75 p-6 backdrop-blur-sm"
      onMouseDown={e => { if (e.target === e.currentTarget && !locked) onClose(); }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        tabIndex={-1}
        className={cx('panel relative flex max-h-full w-full animate-rise flex-col overflow-hidden !border-line-strong/70 shadow-pop outline-none', width, className)}
      >
        {bare ? (
          <div className="absolute right-3 top-3 z-10"><IconButton label="Close" onClick={onClose} disabled={locked}><X size={15} /></IconButton></div>
        ) : (
          <header className="flex shrink-0 items-center gap-3 border-b border-line px-5 py-3.5">
            {icon && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent/25 bg-accent/10 text-accent">{icon}</span>}
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-semibold text-fg">{title}</h2>
              {subtitle && <p className="mt-0.5 truncate text-xs text-subtle">{subtitle}</p>}
            </div>
            {actions}
            <IconButton label="Close" onClick={onClose} disabled={locked}><X size={15} /></IconButton>
          </header>
        )}
        <div className={cx('min-h-0 flex-1 overflow-y-auto', bodyClassName)}>{children}</div>
        {footer && <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-line bg-canvas/40 px-5 py-3">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}
