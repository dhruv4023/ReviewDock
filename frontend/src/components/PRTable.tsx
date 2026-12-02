import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useAppStore, PullRequest } from '../stores/appStore';
import {
  RefreshCw, Play, Search, AlertTriangle, CheckCircle, HelpCircle, GitBranch, Loader2, X,
  ArrowRight, Upload, CloudDownload, Link2Off, Layers, EyeOff, Clock, FolderPlus, Laptop,
} from 'lucide-react';
import { RemoteSetupModal } from './RemoteSetupModal';
import { AbortJobsDialog, AbortableJob } from './AbortJobsDialog';

interface PRTableProps {
  onRowClick: (pr: PullRequest) => void;
}

type StateFilter = 'open' | 'draft' | 'merged' | 'closed' | 'all';
type Attention = 'rebase' | 'conflict' | 'tracking' | 'local';

const STATE_TABS: { id: StateFilter; label: string }[] = [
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

function relTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (!t) return '';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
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
    if (!job) return null;
    const base = 'inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-semibold shrink-0';
    switch (job.status) {
      case 'queued':
        return <span className={`${base} bg-zinc-800 text-zinc-400 border-zinc-700 animate-pulse`}>Queued</span>;
      case 'running':
        return <span className={`${base} bg-blue-950/40 text-blue-400 border-blue-900/60`}><Loader2 size={10} className="animate-spin" /> Rebasing</span>;
      case 'success':
        return <span className={`${base} bg-green-950/40 text-green-400 border-green-900/60`}>✓ Rebased</span>;
      case 'failed':
        return <span className={`${base} bg-red-950/40 text-red-400 border-red-900/60`} title={job.error}>✗ Failed</span>;
      default:
        return null;
    }
  };

  const renderBehind = (pr: PullRequest) => {
    if (!isActive(pr)) return <span className="text-zinc-600">—</span>;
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
        {n === 0 ? (
          <span className="text-zinc-500">Up to date</span>
        ) : n > threshold ? (
          <span className="px-1.5 py-0.5 rounded bg-amber-950/50 border border-amber-800/60 text-amber-300 font-semibold tabular-nums">{n} behind</span>
        ) : (
          <span className="text-zinc-300 tabular-nums">{n} behind</span>
        )}
        {localDiffers(pr) && <Laptop size={11} className="text-sky-400" />}
      </span>
    );
  };

  const renderMerge = (pr: PullRequest) => {
    if (!isActive(pr)) {
      return <span className="text-[10px] text-zinc-500 capitalize">{pr.state}</span>;
    }
    if (pr.mergeable_status === 'mergeable') {
      return <span className="inline-flex items-center gap-1 text-green-500 text-[10px] font-medium"><CheckCircle size={12} /> Clean</span>;
    }
    if (pr.mergeable_status === 'conflicting') {
      return <span className="inline-flex items-center gap-1 text-red-400 text-[10px] font-medium"><AlertTriangle size={12} /> Conflict</span>;
    }
    return <span className="inline-flex items-center gap-1 text-zinc-500 text-[10px] font-medium" title="GitHub has not computed mergeability yet"><HelpCircle size={12} /> Unknown</span>;
  };

  const renderRow = (pr: PullRequest, isGrouped: boolean) => {
    const isSelected = selectedPRIds.includes(pr.id);
    const isCurrent = selectedPR?.id === pr.id;
    const tracked = hasTracking(pr);
    return (
      <tr
        key={pr.id}
        onClick={() => onRowClick(pr)}
        className={`group cursor-pointer select-none transition border-l-2 ${
          isCurrent ? 'bg-zinc-800/60 border-blue-500' : isSelected ? 'bg-blue-900/10 border-transparent' : 'border-transparent hover:bg-zinc-800/30'
        }`}
      >
        <td className="py-2 pl-3 pr-1 w-8 align-top" onClick={e => e.stopPropagation()}>
          <input type="checkbox" checked={isSelected} onChange={() => toggleSelectPR(pr.id)} className="accent-blue-600 rounded cursor-pointer mt-0.5" />
        </td>
        <td className={`py-2 pr-2 min-w-0 ${isGrouped ? 'pl-5' : 'pl-2'}`}>
          <div className={`flex items-center gap-1.5 min-w-0 ${isGrouped ? 'border-l-2 border-blue-900/70 pl-2 -ml-2' : ''}`}>
            <span className="text-zinc-500 tabular-nums shrink-0">#{pr.number}</span>
            <span className="font-medium text-gray-200 truncate" title={pr.title}>{pr.title}</span>
            {pr.is_draft && <span className="shrink-0 text-[9px] px-1 rounded border border-zinc-700 text-zinc-400">Draft</span>}
            {renderJobBadge(pr.id)}
          </div>
          <div className={`flex items-center gap-1.5 mt-0.5 text-[10px] text-zinc-500 ${isGrouped ? 'border-l-2 border-blue-900/70 pl-2 -ml-2' : ''}`}>
            <span className="truncate">{pr.repo_name}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-0.5 shrink-0" title={new Date(pr.updated_at).toLocaleString()}><Clock size={9} />{relTime(pr.updated_at)}</span>
          </div>
        </td>
        <td className="py-2 px-2 w-[30%] max-w-0">
          <div className="flex items-center gap-1 font-mono text-[10px] min-w-0">
            {!tracked && isActive(pr) ? (
              <button
                onClick={e => handleSetRemote(e, pr)}
                className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-800/70 bg-amber-950/30 text-amber-300 hover:bg-amber-900/40 font-sans font-semibold"
                title="This branch has no upstream: click to choose its remote"
              >
                <Link2Off size={10} /> Set remote
              </button>
            ) : null}
            <span className="truncate text-zinc-300" title={`PR branch: ${pr.head_label || pr.head_branch}`}>{pr.head_label || pr.head_branch}</span>
            <ArrowRight size={10} className="shrink-0 text-zinc-600" />
            <span className="truncate text-zinc-400" title={`Base branch: ${pr.base_label || pr.base_branch}`}>{pr.base_label || pr.base_branch}</span>
          </div>
        </td>
        <td className="py-2 px-2 w-32 text-[11px] whitespace-nowrap">{renderBehind(pr)}</td>
        <td className="py-2 pl-2 pr-3 w-24 whitespace-nowrap">{renderMerge(pr)}</td>
      </tr>
    );
  };

  const renderGroupHeader = (branch: string, items: PullRequest[]) => {
    const ids = items.map(p => p.id);
    const groupAllSelected = items.every(p => selectedPRIds.includes(p.id));
    const maxBehind = Math.max(...items.filter(isActive).map(behindBase), 0);
    return (
      <tr className="bg-[#1f242e]/40 select-none">
        <td className="py-1.5 pl-3 pr-1 w-8" onClick={e => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={groupAllSelected}
            onChange={() => handleGroupSelectToggle(ids, groupAllSelected)}
            className="accent-blue-600 rounded cursor-pointer"
            title="Select every PR on this branch"
          />
        </td>
        <td colSpan={4} className="py-1.5 px-2 text-[11px]">
          <div className="flex items-center gap-2 text-zinc-400">
            <GitBranch size={12} className="text-blue-400" />
            <span className="font-mono text-gray-200">{branch}</span>
            <span className="text-[10px] text-zinc-500">
              {items.length} PRs · rebased and pushed together{maxBehind > threshold ? ` · up to ${maxBehind} behind` : ''}
            </span>
          </div>
        </td>
      </tr>
    );
  };

  // ── Layout ────────────────────────────────────────────────────────────────

  const attentionChips: { id: Attention; label: string; tip: string; icon: React.ReactNode; tone: string }[] = [
    { id: 'rebase', label: 'Needs rebase', tip: `Open PRs more than ${threshold} commits behind their base (change the number in Settings → Scheduled rebase)`, icon: <RefreshCw size={11} />, tone: 'amber' },
    { id: 'conflict', label: 'Conflicts', tip: 'Open PRs GitHub reports as conflicting with their base', icon: <AlertTriangle size={11} />, tone: 'red' },
    { id: 'tracking', label: 'No remote', tip: 'Open PRs whose local branch has no upstream yet', icon: <Link2Off size={11} />, tone: 'amber' },
    { id: 'local', label: 'Local differs', tip: 'Your local branch is not the same as the pushed one', icon: <Laptop size={11} />, tone: 'sky' },
  ];
  const toneCls: Record<string, string> = {
    amber: 'border-amber-800/70 bg-amber-950/30 text-amber-300',
    red: 'border-red-800/70 bg-red-950/30 text-red-300',
    sky: 'border-sky-800/70 bg-sky-950/30 text-sky-300',
  };

  const filtersActive = !!search || repoFilter !== 'all' || !!attention || hideDrafts;

  return (
    <>
      <div className="flex-1 flex flex-col h-full bg-[#0d1117] overflow-hidden min-h-0">
        {/* ── Row 1: state tabs, search, repo, refresh ── */}
        <div className="px-3 pt-2.5 pb-2 border-b border-zinc-800 bg-[#161b22] flex flex-wrap gap-2 items-center">
          <div className="flex items-center gap-0.5 border border-zinc-800 rounded-md p-0.5 bg-[#0d1117]">
            {STATE_TABS.map(t => (
              <button
                key={t.id}
                onClick={() => setStateFilter(t.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                  stateFilter === t.id ? 'bg-zinc-800 text-white' : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                {t.label}
                <span className={`ml-1.5 tabular-nums ${stateFilter === t.id ? 'text-zinc-300' : 'text-zinc-600'}`}>{stateCounts[t.id]}</span>
              </button>
            ))}
          </div>

          <div className="relative">
            <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search title, number or branch…"
              title="Just start typing anywhere to search. Esc clears."
              className="bg-[#0d1117] border border-zinc-800 rounded pl-6 pr-6 py-1 text-xs text-gray-200 focus:outline-none focus:border-blue-600 w-56"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-gray-200" title="Clear search">
                <X size={11} />
              </button>
            )}
          </div>

          <select
            value={repoFilter}
            onChange={e => setRepoFilter(e.target.value)}
            className="bg-[#0d1117] border border-zinc-800 rounded px-2 py-1 text-xs text-gray-300 focus:outline-none focus:border-blue-600"
          >
            <option value="all">All repositories</option>
            {repositoriesList.map(repo => <option key={repo} value={repo}>{repo}</option>)}
          </select>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              onClick={() => fetchPRs(false)}
              disabled={isLoadingPRs}
              title="Reload your PRs from GitHub"
              className="flex items-center gap-1.5 px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-60 text-gray-200 rounded text-xs font-medium"
            >
              <RefreshCw size={12} className={isLoadingPRs ? 'animate-spin' : ''} /> Refresh
            </button>
            <button
              onClick={() => fetchPRs(true)}
              disabled={isLoadingPRs}
              title="Run 'git remote update' in every repository first, then reload. Slower, but the behind counts are exact."
              className="flex items-center gap-1.5 px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-60 text-gray-300 rounded text-xs font-medium"
            >
              <CloudDownload size={12} /> Fetch remotes & refresh
            </button>
          </div>
        </div>

        {/* ── Row 2: what needs attention + view options ── */}
        <div className="px-3 py-1.5 border-b border-zinc-800 bg-[#161b22]/50 flex flex-wrap gap-1.5 items-center text-[11px]">
          <span className="text-zinc-500 mr-0.5">Needs attention:</span>
          {attentionChips.map(c => {
            const n = attentionCounts[c.id];
            const on = attention === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setAttention(on ? null : c.id)}
                disabled={n === 0 && !on}
                title={c.tip}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border transition disabled:opacity-40 disabled:cursor-default ${
                  on ? toneCls[c.tone] + ' ring-1 ring-current' : n > 0 ? toneCls[c.tone] + ' hover:brightness-125' : 'border-zinc-800 text-zinc-500'
                }`}
              >
                {c.icon} {c.label} <span className="tabular-nums font-semibold">{n}</span>
                {on && <X size={10} />}
              </button>
            );
          })}

          <div className="ml-auto flex items-center gap-3 text-zinc-400">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none" title="Hide draft PRs from every tab">
              <input
                type="checkbox"
                checked={hideDrafts}
                onChange={e => { setHideDrafts(e.target.checked); lsSetBool('prlist:hideDrafts', e.target.checked); }}
                className="accent-blue-600 rounded"
              />
              <EyeOff size={11} /> Hide drafts
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none" title="Show PRs that share a branch name together: they are rebased and pushed as one group">
              <input
                type="checkbox"
                checked={groupByBranch}
                onChange={e => { setGroupByBranch(e.target.checked); lsSetBool('groupByBranch', e.target.checked); }}
                className="accent-blue-600 rounded"
              />
              <Layers size={11} /> Group by branch
            </label>
          </div>
        </div>

        {/* ── Action bar: selection & running jobs ── */}
        {(selectedPRIds.length > 0 || isRebasing || activeJobs.length > 0) ? (
          <div className="px-3 py-1.5 border-b border-blue-900/50 bg-blue-950/20 flex flex-wrap items-center gap-2 text-xs">
            {selectedPRIds.length > 0 && (
              <>
                <span className="font-semibold text-blue-300">{selectedPRIds.length} selected</span>
                <button onClick={deselectAllPRs} className="text-zinc-400 hover:text-gray-200 underline-offset-2 hover:underline">Clear</button>
                <span className="w-px h-4 bg-zinc-700 mx-1" />
                <button
                  onClick={() => handleBulkRebase(false)}
                  disabled={isRebasing}
                  title="Rebase the selected PRs onto their base locally. Nothing is pushed."
                  className="flex items-center gap-1.5 px-3 py-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded font-semibold"
                >
                  <Play size={12} /> Rebase
                </button>
                <button
                  onClick={() => handleBulkRebase(true)}
                  disabled={isRebasing}
                  title="Rebase, then force-push to GitHub. PRs on the same branch are pushed together only if all of them rebased cleanly."
                  className="flex items-center gap-1.5 px-3 py-1 bg-[#238636] hover:bg-[#2ea043] disabled:opacity-50 text-white rounded font-semibold"
                >
                  <Upload size={12} /> Rebase & force-push
                </button>
              </>
            )}
            {(isRebasing || activeJobs.length > 0) && (
              <span className="ml-auto flex items-center gap-2">
                <span className="flex items-center gap-1.5 text-blue-300">
                  <Loader2 size={12} className="animate-spin" />
                  {activeRebaseCount} running · {queuedRebaseCount} queued
                </span>
                {activeJobs.length > 0 && (
                  <button
                    id="abort-jobs-button"
                    onClick={handleAbortClick}
                    title={activeJobs.length === 1 ? `Abort: ${activeJobs[0].prTitle}` : `Choose which of the ${activeJobs.length} jobs to abort`}
                    className="flex items-center gap-1 px-2.5 py-1 bg-red-900/70 hover:bg-red-700 border border-red-800/60 text-red-200 rounded font-semibold"
                  >
                    <X size={12} /> {activeJobs.length === 1 ? 'Abort' : `Abort… (${activeJobs.length})`}
                  </button>
                )}
              </span>
            )}
          </div>
        ) : (
          <div className="px-3 py-1.5 border-b border-zinc-800 flex items-center gap-2 text-[11px] text-zinc-500">
            <span>Tick PRs to rebase them, or click a row for details.</span>
            {attentionCounts.rebase > 0 && (
              <button onClick={selectNeedingRebase} className="text-amber-300 hover:underline underline-offset-2">
                Select the {attentionCounts.rebase} PR{attentionCounts.rebase > 1 ? 's' : ''} needing a rebase
              </button>
            )}
          </div>
        )}

        {/* ── Table ── */}
        <div className="flex-1 overflow-auto min-h-0">
          {isLoadingPRs && prs.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-gray-500">
              <RefreshCw size={22} className="animate-spin" />
              <span className="text-xs">Loading your pull requests from GitHub…</span>
            </div>
          ) : repos.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center text-xs text-gray-500 px-6">
              <FolderPlus size={24} className="text-zinc-600" />
              <span className="text-gray-300 font-medium">No repositories yet</span>
              <span>Add a local git checkout with the <FolderPlus size={11} className="inline" /> button in the left sidebar. Your PRs in it will appear here.</span>
            </div>
          ) : filteredPRs.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-gray-500">
              <span>{attention ? 'Nothing needs attention here.' : 'No pull requests match.'}</span>
              {filtersActive && (
                <button onClick={clearFilters} className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-gray-300">Clear filters</button>
              )}
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse table-fixed">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-zinc-500 bg-[#0d1117] sticky top-0 z-10 select-none border-b border-zinc-800">
                  <th className="py-2 pl-3 pr-1 w-8">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={handleSelectAllToggle}
                      className="accent-blue-600 rounded"
                      title={allSelected ? 'Unselect the PRs shown' : 'Select the PRs shown'}
                    />
                  </th>
                  <th className="py-2 px-2 font-semibold">Pull request</th>
                  <th className="py-2 px-2 w-[30%] font-semibold">Branch → base</th>
                  <th className="py-2 px-2 w-32 font-semibold" title={`How many commits of the base branch the PR is missing. Highlighted above ${threshold}.`}>Behind base</th>
                  <th className="py-2 pl-2 pr-3 w-24 font-semibold">Merge</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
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

        {/* ── Footer: legend ── */}
        <div className="px-3 py-1 border-t border-zinc-800 bg-[#161b22]/60 flex items-center gap-4 text-[10px] text-zinc-500 select-none">
          <span>{filteredPRs.length} of {prs.length} PRs shown</span>
          <span className="inline-flex items-center gap-1"><span className="px-1 rounded bg-amber-950/50 border border-amber-800/60 text-amber-300">N behind</span> more than {threshold} behind: rebased by the schedule</span>
          <span className="inline-flex items-center gap-1"><Laptop size={10} className="text-sky-400" /> local branch differs from pushed</span>
          {isLoadingPRs && prs.length > 0 && <span className="ml-auto inline-flex items-center gap-1"><RefreshCw size={10} className="animate-spin" /> refreshing…</span>}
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
