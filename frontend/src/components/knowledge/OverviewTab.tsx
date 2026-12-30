import React from 'react';
import { BarList, Notice } from '@core/ui';
import { KBCount, useKnowledgeStore } from '../../stores/knowledgeStore';
import { Badge, Empty, Panel, Stat, relTime } from './ui';

const bars = (items: KBCount[] | null, labels: Record<string, string> = {}) =>
  items?.length ? <BarList items={items.map(i => ({ key: i.key, label: labels[i.key], value: i.count }))} /> : <Empty>No data yet.</Empty>;

export const OverviewTab: React.FC<{ onOpenRule: (id: number) => void }> = ({ onOpenRule }) => {
  const { overview: o, categories } = useKnowledgeStore();
  if (!o) return <Empty>Loading…</Empty>;

  const byStatus = Object.fromEntries((o.rules_by_status ?? []).map(c => [c.key, c.count]));
  const catLabels = Object.fromEntries(categories.map(c => [c.id, c.title]));
  const run = o.last_run;
  const build = o.last_build;

  return (
    <div className="p-4 space-y-4 overflow-y-auto h-full">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat label="Pull requests" value={o.prs} sub={`${o.repositories} repositories`} />
        <Stat label="Reviewer comments" value={o.reviewer_comments} sub={`${o.comments} incl. your replies & bots`} />
        <Stat label="Extracted rules" value={o.rules} sub={`${byStatus.approved ?? 0} approved · ${byStatus.pending ?? 0} pending`} />
        <Stat
          label="Last sync"
          value={run ? <Badge value={run.status} /> : '—'}
          sub={run ? `${relTime(run.started_at)} · ${run.trigger}` : 'never'}
        />
        <Stat
          label="Skill"
          value={<span className="font-mono text-base">{build?.content_hash ? build.content_hash.slice(0, 12) : '—'}</span>}
          sub={build ? `${build.status} ${relTime(build.created_at)} · ${build.rule_count} rules` : 'not built yet'}
        />
      </div>

      {run?.error && <Notice>Last sync error: {run.error}</Notice>}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Panel title="Most frequently repeated feedback">
          {(o.top_rules ?? []).length === 0 ? (
            <Empty>No rules extracted yet. Run a sync to collect review comments.</Empty>
          ) : (
            <table className="w-full text-xs">
              <tbody>
                {(o.top_rules ?? []).map(r => (
                  <tr key={r.id} onClick={() => onOpenRule(r.id)} className="border-b border-line/70 last:border-0 hover:bg-raised/40 cursor-pointer">
                    <td className="py-1.5 pr-2 font-mono text-subtle whitespace-nowrap">{r.code}</td>
                    <td className="py-1.5 pr-2 text-fg">{r.title}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums text-soft whitespace-nowrap">×{r.occurrences}</td>
                    <td className="py-1.5 text-right"><Badge value={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title="Actionable feedback by area">
          {bars(o.category_counts, catLabels)}
        </Panel>

        <Panel title="Feedback kinds">
          {bars(o.kind_counts)}
          <p className="text-[11px] text-subtle mt-3 leading-snug">
            Only <b>requirement</b> and <b>suggestion</b> comments become rule evidence. Questions, superseded or withdrawn feedback, noise (LGTM, bot
            commands), and your own replies are kept as context only.
          </p>
        </Panel>

        <Panel title="Most active reviewers">
          {bars(o.top_reviewers)}
        </Panel>
      </div>

      <div className="text-[11px] text-subtle select-text">
        Database: {o.db_path} · schema v{o.schema_version}
      </div>
    </div>
  );
};
