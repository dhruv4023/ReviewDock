import { Badge as BaseBadge, Button, ButtonProps, Tone, cx } from '@core/ui';

export { DiffView as DiffHunk, Empty, Field, Panel, Select, Stat, copyText, openURL, relTime, shortDate } from '@core/ui';

/** Class of raw inputs and textareas (see .field in core/ui/theme.css). */
export const inputCls = 'field';

const TONE: Record<string, Tone> = {
  ok: 'ok', approved: 'ok', published: 'ok',
  requirement: 'info', running: 'accent', suggestion: 'violet', merged: 'violet',
  pending: 'warn', partial: 'warn', rate_limited: 'warn', interrupted: 'warn', medium: 'warn',
  error: 'danger', failed: 'danger', rejected: 'danger', high: 'danger',
};

/** Badge for a status, kind or severity coming from the backend. */
export function Badge({ value, title }: { value: string; title?: string }) {
  return (
    <BaseBadge tone={TONE[value]} title={title} className={cx(value === 'superseded' && 'line-through')}>
      {value.replace('_', ' ')}
    </BaseBadge>
  );
}

export function Btn(props: ButtonProps) {
  return <Button size="sm" {...props} />;
}
