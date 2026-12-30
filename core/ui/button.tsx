import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Loader2 } from 'lucide-react';
import { copyText } from './bridge';
import { cx } from './format';

export type ButtonVariant = 'primary' | 'default' | 'success' | 'danger' | 'ai' | 'ghost';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'border-accent bg-accent text-accent-fg hover:brightness-110 hover:shadow-glow',
  default: 'border-line-strong/70 bg-raised text-soft hover:border-line-strong hover:bg-hover hover:text-fg',
  success: 'border-ok/40 bg-ok/15 text-ok hover:border-ok/70 hover:bg-ok/25',
  danger: 'border-danger/40 bg-danger/10 text-danger hover:border-danger/70 hover:bg-danger/20',
  ai: 'border-violet/40 bg-violet/10 text-violet hover:border-violet/70 hover:bg-violet/20',
  ghost: 'border-transparent bg-transparent text-muted hover:bg-raised hover:text-fg',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  /** Shows a spinner instead of the icon and disables the button. */
  busy?: boolean;
}

const SIZES = { sm: 'h-7 px-2.5 text-xs', md: 'h-8 px-3 text-xs', lg: 'h-10 px-4 text-sm' };

export function Button({ variant = 'default', size = 'md', icon, busy, disabled, className, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      className={cx(
        'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border font-medium transition active:translate-y-px',
        'disabled:pointer-events-none disabled:opacity-45',
        SIZES[size], VARIANTS[variant], className,
      )}
      {...rest}
    >
      {busy ? <Loader2 size={13} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Tooltip and accessible name. */
  label: string;
  active?: boolean;
  /** Red dot, e.g. for something that needs attention. */
  dot?: boolean;
}

export function IconButton({ label, active, dot, className, children, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cx(
        'relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition disabled:pointer-events-none disabled:opacity-45',
        active ? 'bg-accent/10 text-accent' : 'text-subtle hover:bg-raised hover:text-fg',
        className,
      )}
      {...rest}
    >
      {children}
      {dot && <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-danger ring-2 ring-surface" />}
    </button>
  );
}

/** Copies text and confirms it with a check mark. */
export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <IconButton
      label={copied ? 'Copied' : label}
      onClick={() => {
        copyText(text);
        setCopied(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check size={13} className="text-ok" /> : <Copy size={13} />}
    </IconButton>
  );
}
