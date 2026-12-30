import { cx } from './format';

const HEADER = /^(diff --git|index |--- |\+\+\+ )/;

/** Unified diff with colored lines. */
export function DiffView({ text, wrap, className }: { text: string; wrap?: boolean; className?: string }) {
  if (!text) return null;
  return (
    <pre className={cx('select-text overflow-x-auto rounded-md border border-line bg-void py-1.5 font-mono text-[11px] leading-relaxed', className)}>
      {text.split('\n').map((l, i) => (
        <div
          key={i}
          className={cx(
            'px-3', wrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre',
            HEADER.test(l) ? 'text-subtle'
              : l.startsWith('+') ? 'bg-ok/10 text-ok'
              : l.startsWith('-') ? 'bg-danger/10 text-danger'
              : l.startsWith('@@') ? 'text-accent' : 'text-muted',
          )}
        >
          {l || ' '}
        </div>
      ))}
    </pre>
  );
}
