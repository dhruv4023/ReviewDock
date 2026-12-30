import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useAppStore, PullRequest } from '../stores/appStore';
import {
  AlertTriangle, ArrowRight, Check, CheckCircle, CloudDownload, FolderPlus, GitBranch, HelpCircle,
  Laptop, Link2Off, Loader2, Play, RefreshCw, Upload, X,
} from 'lucide-react';
import { Badge, Button, Checkbox, Empty, FilterChip, Loading, SearchInput, Segmented, Select, TabItem, Tone, Toolbar, cx, relTime } from '@core/ui';
import { RemoteSetupModal } from './RemoteSetupModal';
import { AbortJobsDialog, AbortableJob } from './AbortJobsDialog';

interface PRTableProps {
  onRowClick: (pr: PullRequest) => void;
}

type StateFilter = 'open' | 'draft' | 'merged' | 'closed' | 'all';
type Attention = 'rebase' | 'conflict' | 'tracking' | 'local';

const STATE_TABS: TabItem<StateFilter>[] = [
  { id: 'open', label: 'Open' },
  { id: 'draft', label: 'Drafts' },
  { id: 'merged', label: 'Merged' },
  { id: 'closed', label: 'Closed' },
  { id: 'all', label: 'All' },
];

// ── Helpers ─────────────────────────────────────────────────────────────────

const isActive = (pr: PullRequest) => pr.state === 'open' || pr.state === 'draft' || (pr.is_draft && pr.state !== 'closed' && pr.state !== 'merged');
const hasTracking = (pr: PullRequest) => !!pr.head_label?.includes('/');
// ahead_count = commits on the base branch that the pushed PR branch is missing.
const behindBase = (pr: PullRequest) => pr.ahead_count;
// The local branch differs from the pushed one (unpushed work or stale checkout).
const localDiffers = (pr: PullRequest) =>
  isActive(pr) && hasTracking(pr) && (pr.local_ahead_count !== pr.ahead_count || pr.local_behind_count !== pr.behind_count);

function matchesState(pr: PullRequest, f: StateFilter): boolean {
  switch (f) {
    case 'open': return pr.state === 'open' && !pr.is_draft;
    case 'draft': return pr.state === 'draft' || (pr.is_draft && pr.state !== 'closed' && pr.state !== 'merged');
    case 'merged': return pr.state === 'merged';
    case 'closed': return pr.state === 'closed';
    default: return true;
  }
}

function lsBool(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === 'true';
  } catch {
    return fallback;
  }
}

function lsSetBool(key: string, v: boolean) {
  try { localStorage.setItem(key, String(v)); } catch { /* ignore */ }
}

// ── Component ───────────────────────────────────────────────────────────────

export const PRTable: React.FC<PRTableProps> = ({ onRowClick }) => {
  const {
    prs,
    repos,
    fetchPRs,
    isLoadingPRs,
    selectedPRIds,
    toggleSelectPR,
    deselectAllPRs,
    selectedPR,
    rebaseSelected,
    isRebasing,
    activeRebaseCount,
    queuedRebaseCount,
    rebaseJobs,
    settings,
    setSettings,
    cancelRebase,
    pendingRemoteSetup,
    _processNextRemoteSetup,
  } = useAppStore();

  const threshold = settings?.cron_min_behind || 100;

  const [abortDialogOpen, setAbortDialogOpen] = useState(false);
  const [stateFilter, setStateFilter] = useState<StateFilter>('open');
  const [repoFilter, setRepoFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [attention, setAttention] = useState<Attention | null>(null);
  const [hideDrafts, setHideDrafts] = useState(() => lsBool('prlist:hideDrafts', false));
  const [groupByBranch, setGroupByBranch] = useState(() => lsBool('groupByBranch', true));

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Typing a letter anywhere jumps into the search box; Esc clears it.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT' ||
          activeEl.getAttribute('contenteditable') === 'true')
      ) {
        if (e.key === 'Escape' && activeEl === searchInputRef.current) {
          setSearch('');
          searchInputRef.current.blur();
          e.preventDefault();
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[a-zA-Z0-9]$/.test(e.key) && searchInputRef.current) {
        searchInputRef.current.focus();
        setSearch(prev => prev + e.key);
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const repositoriesList = useMemo(() => Array.from(new Set((prs || []).map(p => p.repo_name))).sort(), [prs]);

  // PRs after repo + search filters (the base for tab counts and attention counts).
  const scoped = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (prs || []).filter(pr => {
      if (repoFilter !== 'all' && pr.repo_name !== repoFilter) return false;
      if (!q) return true;
      return (
        pr.title.toLowerCase().includes(q) ||
        String(pr.number).includes(q) ||
        (pr.head_label || pr.head_branch).toLowerCase().includes(q) ||
        (pr.base_label || pr.base_branch).toLowerCase().includes(q)
      );
    });
  }, [prs, repoFilter, search]);

  const stateCounts = useMemo(() => {
    const c: Record<StateFilter, number> = { open: 0, draft: 0, merged: 0, closed: 0, all: scoped.length };
    for (const pr of scoped) {
      (['open', 'draft', 'merged', 'closed'] as const).forEach(s => { if (matchesState(pr, s)) c[s]++; });
    }
    return c;
  }, [scoped]);

  const inState = useMemo(
    () => scoped.filter(pr => matchesState(pr, stateFilter) && !(hideDrafts && pr.is_draft)),
    [scoped, stateFilter, hideDrafts],
  );

  const attentionTests: Record<Attention, (pr: PullRequest) => boolean> = {
    rebase: pr => isActive(pr) && behindBase(pr) > threshold,
    conflict: pr => isActive(pr) && pr.mergeable_status === 'conflicting',
    tracking: pr => isActive(pr) && !hasTracking(pr),
    local: localDiffers,
  };

  const attentionCounts = useMemo(() => {
    const c: Record<Attention, number> = { rebase: 0, conflict: 0, tracking: 0, local: 0 };
    for (const pr of inState) (Object.keys(c) as Attention[]).forEach(k => { if (attentionTests[k](pr)) c[k]++; });
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inState, threshold]);

  const filteredPRs = useMemo(
    () => (attention ? inState.filter(attentionTests[attention]) : inState),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inState, attention, threshold],
  );

  const groupedPRs = useMemo(() => {
    const groups: Record<string, PullRequest[]> = {};
    const order: string[] = [];
    filteredPRs.forEach(pr => {
      if (!groups[pr.head_branch]) {
        groups[pr.head_branch] = [];
        order.push(pr.head_branch);
      }
      groups[pr.head_branch].push(pr);
    });
    return { groups, order };
  }, [filteredPRs]);

  const allSelected = filteredPRs.length > 0 && filteredPRs.every(pr => selectedPRIds.includes(pr.id));

  const setSelection = (ids: string[]) => useAppStore.setState({ selectedPRIds: ids });
  const handleSelectAllToggle = () => {
    const visible = filteredPRs.map(p => p.id);
    setSelection(allSelected
      ? selectedPRIds.filter(id => !visible.includes(id))
      : Array.from(new Set([...selectedPRIds, ...visible])));
  };
  const handleGroupSelectToggle = (ids: string[], groupAllSelected: boolean) => {
    const current = useAppStore.getState().selectedPRIds;
    setSelection(groupAllSelected ? current.filter(id => !ids.includes(id)) : Array.from(new Set([...current, ...ids])));
  };

  const activeJobs = useMemo((): AbortableJob[] => Object.entries(rebaseJobs)
    .filter(([, job]) => job.status === 'queued' || job.status === 'running')
    .map(([id, job]) => {
      const pr = prs.find(p => p.id === id);
      return { id, prTitle: pr?.title ?? id, repoName: pr?.repo_name ?? '', status: job.status as 'queued' | 'running' };
    }), [rebaseJobs, prs]);

  const handleAbortClick = () => {
    if (activeJobs.length === 0) return;
    if (activeJobs.length === 1) cancelRebase(activeJobs[0].id);
    else setAbortDialogOpen(true);
  };

  const handleAbortConfirm = (ids: string[]) => {
    ids.forEach(id => cancelRebase(id));
    setAbortDialogOpen(false);
  };

  const handleBulkRebase = async (push: boolean) => {
    if (!settings) return;
    await setSettings({ ...settings, amend_commit_timestamp: true, force_push_after_rebase: push });
    await rebaseSelected();
  };

  // Ask for the remote of one untracked branch (plus the other untracked
  // branches of the same repository). Only open/draft PRs: merged or closed
  // branches are often deleted and do not need tracking.
  const handleSetRemote = async (e: React.MouseEvent, pr: PullRequest) => {
    e.stopPropagation();
    const seen = new Set<string>();
    const untracked = prs
      .filter(p => p.repo_id === pr.repo_id && !hasTracking(p) && isActive(p))
      .sort((a, b) => (a.id === pr.id ? -1 : b.id === pr.id ? 1 : 0))
      .filter(p => (seen.has(p.head_branch) ? false : (seen.add(p.head_branch), true)));
    await _processNextRemoteSetup(untracked.map(p => ({
      id: p.id,
      repo_id: p.repo_id,
      head_label: p.head_label || p.head_branch,
      base_label: p.base_label || p.base_branch,
    })), false);
  };

  const selectNeedingRebase = () => {
    const ids = inState.filter(attentionTests.rebase).map(p => p.id);
    setSelection(Array.from(new Set([...selectedPRIds, ...ids])));
  };

  const clearFilters = () => {
    setSearch('');
    setRepoFilter('all');
    setAttention(null);
    setHideDrafts(false);
    lsSetBool('prlist:hideDrafts', false);
  };

  // ── Row rendering ─────────────────────────────────────────────────────────

  const renderJobBadge = (prId: string) => {
    const job = rebaseJobs[prId];
    switch (job?.status) {
      case 'queued': return <Badge>Queued</Badge>;
      case 'running': return <Badge tone="accent"><Loader2 size={10} className="animate-spin" /> Rebasing</Badge>;
      case 'success': return <Badge tone="ok"><Check size={10} /> Rebased</Badge>;
      case 'failed': return <Badge tone="danger" title={job.error}><X size={10} /> Failed</Badge>;
      default: return null;
    }
  };

  const renderBehind = (pr: PullRequest) => {
    if (!isActive(pr)) return <span className="text-faint">—</span>;
    const n = behindBase(pr);
    const base = pr.base_label || pr.base_branch;
    const tip = [
      `Pushed branch: missing ${n} commit(s) from ${base}; ${pr.behind_count} commit(s) of its own.`,
      `Local branch: missing ${pr.local_ahead_count}; ${pr.local_behind_count} of its own.`,
      n > threshold ? `More than ${threshold} behind: picked up by the scheduled rebase.` : '',
      localDiffers(pr) ? 'Your local branch differs from the pushed one (unpushed work or not pulled).' : '',
    ].filter(Boolean).join('\n');
    return (
      <span className="inline-flex items-center gap-1.5" title={tip}>
        {n === 0
          ? <span className="text-subtle">Up to date</span>
          : n > threshold
            ? <Badge tone="warn">{n} behind</Badge>
            : <span className="tabular-nums text-soft">{n} behind</span>}
        {localDiffers(pr) && <Laptop size={12} className="text-info" />}
      </span>
    );
  };

  const renderMerge = (pr: PullRequest) => {
    const cls = 'inline-flex items-center gap-1.5 ';
    if (!isActive(pr)) return <span className="capitalize text-subtle">{pr.state}</span>;
    if (pr.mergeable_status === 'mergeable') return <span className={cls + 'text-ok'}><CheckCircle size={13} /> Clean</span>;
    if (pr.mergeable_status === 'conflicting') return <span className={cls + 'text-danger'}><AlertTriangle size={13} /> Conflict</span>;
    return <span className={cls + 'text-subtle'} title="GitHub has not computed mergeability yet"><HelpCircle size={13} /> Unknown</span>;
  };

  const renderRow = (pr: PullRequest, isGrouped: boolean) => {
    const isSelected = selectedPRIds.includes(pr.id);
    const isCurrent = selectedPR?.id === pr.id;
    const head = pr.head_label || pr.head_branch;
    const base = pr.base_label || pr.base_branch;
    return (
      <tr
        key={pr.id}
        onClick={() => onRowClick(pr)}
        className={cx('cursor-pointer transition', isCurrent ? 'bg-accent/10' : isSelected ? 'bg-accent/5' : 'hover:bg-raised/50')}
      >
        <td className={cx('w-10 py-2.5 pl-4 align-top', isCurrent && 'shadow-[inset_2px_0_0_rgb(var(--c-accent))]')} onClick={e => e.stopPropagation()}>
          <input type="checkbox" aria-label={`Select #${pr.number}`} checked={isSelected} onChange={() => toggleSelectPR(pr.id)} className="mt-0.5" />
        </td>
        <td className={cx('py-2.5 pr-3', isGrouped ? 'pl-6' : 'pl-2')}>
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[13px] font-medium text-fg" title={pr.title}>{pr.title}</span>
            {pr.is_draft && <Badge>Draft</Badge>}
            {renderJobBadge(pr.id)}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-subtle">
            <span className="font-mono">#{pr.number}</span> · {pr.repo_name} · <span title={new Date(pr.updated_at).toLocaleString()}>{relTime(pr.updated_at)}</span>
          </div>
        </td>
        <td className="max-w-0 px-2 py-2.5 font-mono text-[11px]">
          <div className="flex min-w-0 items-center gap-1.5">
            {!hasTracking(pr) && isActive(pr) && (
              <button
                type="button"
                onClick={e => handleSetRemote(e, pr)}
                className="shrink-0 rounded font-sans hover:brightness-125"
                title="This branch has no upstream: click to choose its remote"
              >
                <Badge tone="warn"><Link2Off size={11} /> Set remote</Badge>
              </button>
            )}
            <span className="truncate text-soft" title={`PR branch: ${head}`}>{head}</span>
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-1 text-subtle" title={`Base branch: ${base}`}>
            <ArrowRight size={11} className="shrink-0" /><span className="truncate">{base}</span>
          </div>
        </td>
        <td className="w-28 whitespace-nowrap px-2 py-2.5">{renderBehind(pr)}</td>
        <td className="w-24 whitespace-nowrap py-2.5 pl-2 pr-4">{renderMerge(pr)}</td>
      </tr>
    );
  };

  const renderGroupHeader = (branch: string, items: PullRequest[]) => {
    const ids = items.map(p => p.id);
    const groupAllSelected = items.every(p => selectedPRIds.includes(p.id));
    const maxBehind = Math.max(...items.filter(isActive).map(behindBase), 0);
    return (
      <tr className="bg-surface">
        <td className="w-10 py-2 pl-4">
          <input
            type="checkbox"
            checked={groupAllSelected}
            onChange={() => handleGroupSelectToggle(ids, groupAllSelected)}
            className="block"
            title="Select every PR on this branch"
          />
        </td>
        <td colSpan={4} className="px-2 py-2">
          <div className="flex items-center gap-2">
            <GitBranch size={13} className="shrink-0 text-accent" />
            <span className="truncate font-mono text-soft">{branch}</span>
            <span className="shrink-0 text-[11px] text-subtle">
              {items.length} PRs, rebased and pushed together{maxBehind > threshold ? ` · up to ${maxBehind} behind` : ''}
            </span>
          </div>
        </td>
      </tr>
    );
  };

  // ── Layout ────────────────────────────────────────────────────────────────

  const attentionChips: { id: Attention; label: string; tip: string; icon: React.ReactNode; tone: Tone }[] = [
    { id: 'rebase', label: 'Needs rebase', tip: `Open PRs more than ${threshold} commits behind their base (change the number in Settings → General)`, icon: <RefreshCw size={12} />, tone: 'warn' },
    { id: 'conflict', label: 'Conflicts', tip: 'Open PRs GitHub reports as conflicting with their base', icon: <AlertTriangle size={12} />, tone: 'danger' },
    { id: 'tracking', label: 'No remote', tip: 'Open PRs whose local branch has no upstream yet', icon: <Link2Off size={12} />, tone: 'warn' },
    { id: 'local', label: 'Local differs', tip: 'Your local branch is not the same as the pushed one', icon: <Laptop size={12} />, tone: 'info' },
  ];

  const filtersActive = !!search || repoFilter !== 'all' || !!attention || hideDrafts;
  const jobsRunning = isRebasing || activeJobs.length > 0;

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <Toolbar className="min-h-12">
          <Segmented items={STATE_TABS.map(t => ({ ...t, count: stateCounts[t.id] }))} value={stateFilter} onChange={setStateFilter} />
          <SearchInput
            ref={searchInputRef}
            value={search}
            onChange={setSearch}
            placeholder="Search title, number or branch"
            title="Just start typing anywhere to search. Esc clears."
            className="w-60"
          />
          <Select value={repoFilter} onChange={setRepoFilter} aria-label="Repository">
            <option value="all">All repositories</option>
            {repositoriesList.map(repo => <option key={repo} value={repo}>{repo}</option>)}
          </Select>
          <div className="ml-auto flex items-center gap-2">
            <Button
              onClick={() => fetchPRs(true)}
              disabled={isLoadingPRs}
              variant="ghost"
              icon={<CloudDownload size={13} />}
              title="Run 'git remote update' in every repository first, then reload. Slower, but the behind counts are exact."
            >
              Fetch remotes
            </Button>
            <Button onClick={() => fetchPRs(false)} busy={isLoadingPRs} icon={<RefreshCw size={13} />} title="Reload your PRs from GitHub">Refresh</Button>
          </div>
        </Toolbar>

        <Toolbar className="!bg-transparent">
          {attentionChips.map(c => (
            <FilterChip
              key={c.id}
              tone={c.tone}
              icon={c.icon}
              label={c.label}
              count={attentionCounts[c.id]}
              active={attention === c.id}
              title={c.tip}
              onClick={() => setAttention(attention === c.id ? null : c.id)}
            />
          ))}
          <div className="ml-auto flex items-center gap-4">
            <Checkbox checked={hideDrafts} onChange={v => { setHideDrafts(v); lsSetBool('prlist:hideDrafts', v); }} title="Hide draft PRs from every tab">
              Hide drafts
            </Checkbox>
            <Checkbox
              checked={groupByBranch}
              onChange={v => { setGroupByBranch(v); lsSetBool('groupByBranch', v); }}
              title="Show PRs that share a branch name together: they are rebased and pushed as one group"
            >
              Group by branch
            </Checkbox>
          </div>
        </Toolbar>

        {/* ── Selection and running jobs ── */}
        {(selectedPRIds.length > 0 || jobsRunning) ? (
          <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-b border-accent/25 bg-accent/5 px-4 py-1.5 text-xs">
            {selectedPRIds.length > 0 && (
              <>
                <span className="font-medium text-accent">{selectedPRIds.length} selected</span>
                <Button size="sm" variant="ghost" onClick={deselectAllPRs}>Clear</Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleBulkRebase(false)}
                  disabled={isRebasing}
                  icon={<Play size={12} />}
                  title="Rebase the selected PRs onto their base locally. Nothing is pushed."
                >
                  Rebase
                </Button>
                <Button
                  size="sm"
                  variant="success"
                  onClick={() => handleBulkRebase(true)}
                  disabled={isRebasing}
                  icon={<Upload size={12} />}
                  title="Rebase, then force-push to GitHub. PRs on the same branch are pushed together only if all of them rebased cleanly."
                >
                  Rebase & force-push
                </Button>
              </>
            )}
            {jobsRunning && (
              <span className="ml-auto flex items-center gap-3">
                <span className="flex items-center gap-1.5 text-accent">
                  <Loader2 size={13} className="animate-spin" />
                  {activeRebaseCount} running · {queuedRebaseCount} queued
                </span>
                {activeJobs.length > 0 && (
                  <Button
                    id="abort-jobs-button"
                    size="sm"
                    variant="danger"
                    onClick={handleAbortClick}
                    icon={<X size={12} />}
                    title={activeJobs.length === 1 ? `Abort: ${activeJobs[0].prTitle}` : `Choose which of the ${activeJobs.length} jobs to abort`}
                  >
                    {activeJobs.length === 1 ? 'Abort' : `Abort… (${activeJobs.length})`}
                  </Button>
                )}
              </span>
            )}
          </div>
        ) : (
          <div className="flex min-h-9 shrink-0 items-center gap-2 border-b border-line px-4 text-xs text-subtle">
            Tick PRs to rebase them, or click a row for details.
            {attentionCounts.rebase > 0 && (
              <button type="button" onClick={selectNeedingRebase} className="text-warn underline-offset-2 hover:underline">
                Select the {attentionCounts.rebase} PR{attentionCounts.rebase > 1 ? 's' : ''} needing a rebase
              </button>
            )}
          </div>
        )}

        {/* ── Table ── */}
        <div className="flex min-h-0 flex-1 flex-col overflow-auto">
          {isLoadingPRs && prs.length === 0 ? (
            <Loading>Loading your pull requests from GitHub…</Loading>
          ) : repos.length === 0 ? (
            <Empty fill icon={<FolderPlus size={20} />} title="No repositories yet">
              Add a local git checkout with the <FolderPlus size={12} className="inline" /> button in the repository list. Your PRs in it will appear here.
            </Empty>
          ) : filteredPRs.length === 0 ? (
            <Empty fill title={attention ? 'Nothing needs attention here' : 'No pull requests match'} action={filtersActive && <Button onClick={clearFilters}>Clear filters</Button>} />
          ) : (
            <table className="w-full table-fixed border-collapse text-left text-xs">
              <thead>
                <tr className="eyebrow sticky top-0 z-10 bg-canvas shadow-[inset_0_-1px_0_rgb(var(--c-line))]">
                  <th className="w-10 py-2.5 pl-4">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={handleSelectAllToggle}
                      className="block"
                      title={allSelected ? 'Unselect the PRs shown' : 'Select the PRs shown'}
                    />
                  </th>
                  <th className="px-2 py-2.5 font-medium">Pull request</th>
                  <th className="w-[26%] px-2 py-2.5 font-medium">Branch → base</th>
                  <th className="w-28 px-2 py-2.5 font-medium" title={`How many commits of the base branch the PR is missing. Highlighted above ${threshold}.`}>Behind</th>
                  <th className="w-24 py-2.5 pl-2 pr-4 font-medium">Merge</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {groupByBranch
                  ? groupedPRs.order.map(branch => {
                    const items = groupedPRs.groups[branch];
                    if (items.length === 1) return renderRow(items[0], false);
                    return (
                      <React.Fragment key={`g:${branch}`}>
                        {renderGroupHeader(branch, items)}
                        {items.map(pr => renderRow(pr, true))}
                      </React.Fragment>
                    );
                  })
                  : filteredPRs.map(pr => renderRow(pr, false))}
              </tbody>
            </table>
          )}
        </div>

        {/* ── Legend ── */}
        <div className="flex shrink-0 items-center gap-5 border-t border-line px-4 py-1.5 text-[11px] text-subtle">
          <span>{filteredPRs.length} of {prs.length} PRs shown</span>
          <span className="inline-flex items-center gap-1.5"><Badge tone="warn">N behind</Badge> over {threshold}, rebased by the schedule</span>
          <span className="inline-flex items-center gap-1.5"><Laptop size={12} className="text-info" /> local branch differs from pushed</span>
        </div>
      </div>

      {pendingRemoteSetup && (
        <RemoteSetupModal key={`${pendingRemoteSetup.pr.repo_id}|${pendingRemoteSetup.pr.head_branch}`} setup={pendingRemoteSetup} />
      )}

      {abortDialogOpen && (
        <AbortJobsDialog jobs={activeJobs} onConfirm={handleAbortConfirm} onClose={() => setAbortDialogOpen(false)} />
      )}
    </>
  );
};
