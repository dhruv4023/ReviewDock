import React, { useEffect, useMemo } from 'react';
import { BarChart2, Check, Clock, GitCommit, GitPullRequest, MessageSquare, RefreshCw, X } from 'lucide-react';
import { AreaChart, Badge, BarList, Button, CHART, Empty, Loading, Panel, SegmentBar, Stat, Toolbar, relTime } from '@core/ui';
import { useAppStore, ReviewerSummary } from '../stores/appStore';

const reviews = (s: ReviewerSummary) => s.approved + s.changes_requested + s.commented;

function formatAge(days: number): string {
  if (days < 1) return `${Math.round(days * 24)}h`;
  if (days < 30) return `${Math.round(days)}d`;
  return `${(days / 30).toFixed(1)}mo`;
}

const ReviewerTable: React.FC<{ rows: [string, ReviewerSummary][] }> = ({ rows }) => (
  <table className="w-full text-left text-xs">
    <thead>
      <tr className="eyebrow border-b border-line">
        <th className="pb-2 font-medium">Reviewer</th>
        <th className="pb-2 font-medium">Approved</th>
        <th className="pb-2 font-medium">Changes requested</th>
        <th className="pb-2 text-right font-medium">Comments</th>
      </tr>
    </thead>
    <tbody className="divide-y divide-line/70">
      {rows.map(([login, s]) => (
        <tr key={login} className="hover:bg-raised/40">
          <td className="py-2 font-medium text-fg">{login}</td>
          <td className="py-2">{s.approved > 0 ? <Badge tone="ok"><Check size={11} />{s.approved}</Badge> : <span className="text-faint">0</span>}</td>
          <td className="py-2">{s.changes_requested > 0 ? <Badge tone="danger"><X size={11} />{s.changes_requested}</Badge> : <span className="text-faint">0</span>}</td>
          <td className="py-2 text-right font-mono tabular-nums text-soft">{s.total_comments.toLocaleString()}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

export const Dashboard: React.FC = () => {
  const { dashboardStats: stats, isDashboardLoading, fetchDashboardStats } = useAppStore();

  useEffect(() => {
    if (!stats) fetchDashboardStats();
  }, []);

  const repoData = useMemo(() => Object.entries(stats?.prs_by_repo ?? {})
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)
    .map(([key, value]) => ({ key, value })), [stats]);

  const timeData = useMemo(() => Object.entries(stats?.prs_by_month ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-18)
    .map(([key, value]) => {
      const [year, month] = key.split('-');
      const label = new Date(Number(year), Number(month) - 1).toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
      return { label, value };
    }), [stats]);

  const reviewers = useMemo(() => Object.entries(stats?.reviewer_activity ?? {})
    .sort(([, a], [, b]) => reviews(b) - reviews(a))
    .slice(0, 10), [stats]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Toolbar className="min-h-12">
        <h1 className="text-[13px] font-semibold">Dashboard</h1>
        {stats && (
          <span className="text-xs text-subtle">
            Refreshed {relTime(stats.last_updated)} · {stats.cache_hits} cached
            {stats.stale_recomputed > 0 && ` · ${stats.stale_recomputed} recomputed`}
          </span>
        )}
        <Button className="ml-auto" busy={isDashboardLoading} icon={<RefreshCw size={13} />} onClick={fetchDashboardStats}>Refresh</Button>
      </Toolbar>

      {!stats ? (
        isDashboardLoading
          ? <Loading>Computing statistics for all your PRs. The first run can take a moment.</Loading>
          : <Empty fill icon={<BarChart2 size={20} />} title="No statistics yet">Press Refresh to compute them.</Empty>
      ) : (
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Stat icon={<GitPullRequest size={12} />} label="Pull requests" value={stats.total_prs.toLocaleString()} sub={`${stats.open_prs} open · ${stats.draft_prs} draft`} />
            <Stat icon={<Clock size={12} />} label="Average age" value={formatAge(stats.avg_pr_age_days)} />
            <Stat icon={<MessageSquare size={12} />} label="Comments" value={stats.total_comments.toLocaleString()} />
            <Stat icon={<GitCommit size={12} />} label="Commits" value={stats.total_commits.toLocaleString()} />
          </div>

          <Panel title="Pull requests per month">
            {timeData.length === 0 ? <Empty>No timeline data yet.</Empty> : <AreaChart data={timeData} unit="PRs" />}
          </Panel>

          <div className="grid gap-4 xl:grid-cols-3">
            <Panel title="State">
              <SegmentBar segments={[
                { label: 'Open', value: stats.open_prs, color: CHART.ok },
                { label: 'Draft', value: stats.draft_prs, color: CHART.warn },
                { label: 'Closed', value: stats.closed_prs, color: CHART.neutral },
              ]} />
            </Panel>
            <Panel title="By repository">
              {repoData.length === 0 ? <Empty>No data yet.</Empty> : <BarList items={repoData} labelWidth="w-32" />}
            </Panel>
            <Panel title="Lines changed">
              <SegmentBar segments={[
                { label: 'Added', value: stats.total_additions, color: CHART.ok },
                { label: 'Removed', value: stats.total_deletions, color: CHART.danger },
              ]} />
            </Panel>
          </div>

          <Panel title="Most active reviewers">
            {reviewers.length === 0 ? <Empty>No reviews yet.</Empty> : <ReviewerTable rows={reviewers} />}
          </Panel>
        </div>
      )}
    </div>
  );
};
