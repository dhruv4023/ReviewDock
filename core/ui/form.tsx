import React from 'react';
import { Search, X } from 'lucide-react';
import { cx } from './format';

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cx('flex flex-col gap-1.5', className)}>
      <span className="text-xs font-medium text-soft">{label}</span>
      {children}
      {hint && <span className="text-[11px] leading-snug text-subtle">{hint}</span>}
    </label>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...rest }, ref) => <input ref={ref} className={cx('field', className)} {...rest} />,
);
Input.displayName = 'Input';

export function Select({ value, onChange, children, className, ...rest }: {
  value: string; onChange: (value: string) => void;
} & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'>) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} className={cx('field', className)} {...rest}>
      {children}
    </select>
  );
}

export const SearchInput = React.forwardRef<HTMLInputElement, {
  value: string; onChange: (value: string) => void; placeholder?: string; title?: string; className?: string;
}>(({ value, onChange, className, ...rest }, ref) => (
  <div className={cx('relative', className)}>
    <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle" />
    <input ref={ref} type="text" value={value} onChange={e => onChange(e.target.value)} className="field w-full !px-8" {...rest} />
    {value && (
      <button type="button" onClick={() => onChange('')} title="Clear" aria-label="Clear" className="absolute right-2 top-1/2 -translate-y-1/2 text-subtle hover:text-fg">
        <X size={13} />
      </button>
    )}
  </div>
));
SearchInput.displayName = 'SearchInput';

export function Checkbox({ checked, onChange, children, title }: {
  checked: boolean; onChange: (checked: boolean) => void; children: React.ReactNode; title?: string;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted hover:text-soft" title={title}>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

/** Setting with a title, an explanation and an on/off switch. */
export function SwitchRow({ id, label, description, checked, onChange }: {
  id: string; label: string; description?: string; checked: boolean; onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-6">
      <div>
        <label htmlFor={id} className="cursor-pointer text-[13px] font-medium text-fg">{label}</label>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-subtle">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition', checked ? 'border-accent bg-accent/90 shadow-glow' : 'border-line-strong bg-raised')}
      >
        <span className={cx('absolute left-0.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full transition-transform', checked ? 'translate-x-4 bg-accent-fg' : 'bg-muted')} />
      </button>
    </div>
  );
}
