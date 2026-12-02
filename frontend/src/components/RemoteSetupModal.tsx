import React, { useMemo, useState } from 'react';
import { GitBranch, AlertTriangle, Check, SkipForward, X, Info } from 'lucide-react';
import { useAppStore, PendingRemoteSetup } from '../stores/appStore';

interface RemoteSetupModalProps {
  setup: PendingRemoteSetup;
}

/**
 * Asks which remote holds a PR's head branch. Tracking is stored in the local
 * repository's git config per branch, so one answer covers every PR of that
 * repository on that branch, and the dialog never asks twice for it.
 */
export const RemoteSetupModal: React.FC<RemoteSetupModalProps> = ({ setup }) => {
  const { confirmRemoteSetup, skipRemoteSetup, cancelRemoteSetup, lastTrackingRemote, prs } = useAppStore();
  const { pr } = setup;
  const [selectedRemote, setSelectedRemote] = useState<string>(
    setup.remotes.includes(lastTrackingRemote) ? lastTrackingRemote : (setup.remotes[0] ?? ''),
  );
  const [applyElsewhere, setApplyElsewhere] = useState(true);
  const [busy, setBusy] = useState(false);

  // Distinct repo+branch pairs still waiting for a remote (this one included).
  const remainingBranches = useMemo(() => {
    const keys = new Set<string>();
    for (const req of setup.pendingRequests) {
      if (req.head_label.includes('/')) continue;
      const p = prs.find(x => x.id === req.id);
      keys.add(`${req.repo_id}|${p?.head_branch ?? req.head_label}`);
    }
    return keys.size;
  }, [setup.pendingRequests, prs]);

  // PRs of this repository on this branch (all covered by one answer).
  const samePRs = prs.filter(p => p.repo_id === pr.repo_id && p.head_branch === pr.head_branch && (p.state === 'open' || p.is_draft));
  const otherRepos = Array.from(new Set(setup.sameBranchElsewhere.map(p => p.repo_name)));

  const handleConfirm = async () => {
    if (!selectedRemote) return;
    setBusy(true);
    await confirmRemoteSetup(selectedRemote, applyElsewhere);
    setBusy(false);
  };

  const handleSkip = async () => {
    setBusy(true);
    await skipRemoteSetup();
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="relative w-[460px] bg-[#161b22] border border-zinc-700 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start gap-3 px-5 py-4 border-b border-zinc-800">
          <GitBranch size={18} className="text-amber-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold text-gray-100">Which remote holds this branch?</h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              <span className="font-mono text-zinc-200">{pr.head_branch}</span> in <span className="text-zinc-200">{pr.repo_name}</span>
            </p>
          </div>
          {remainingBranches > 1 && (
            <span className="text-[10px] text-zinc-400 bg-zinc-800 border border-zinc-700 rounded-full px-2 py-0.5 whitespace-nowrap">
              {remainingBranches} branches to set
            </span>
          )}
          <button onClick={cancelRemoteSetup} disabled={busy} className="text-zinc-500 hover:text-gray-200 disabled:opacity-50" title="Cancel (nothing is rebased)">
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-4">
          <p className="text-xs text-zinc-400 leading-relaxed">
            This local branch has no upstream yet, so review-dock doesn't know where to fetch and push it. Your choice is saved in the
            repository's git config and <span className="text-zinc-200">won't be asked again</span>.
          </p>

          {samePRs.length > 1 && (
            <div className="flex items-start gap-2 text-[11px] text-zinc-400">
              <Info size={12} className="shrink-0 mt-0.5 text-blue-400" />
              <span>Applies to all {samePRs.length} PRs on this branch in {pr.repo_name}: {samePRs.map(p => `#${p.number}`).join(', ')}</span>
            </div>
          )}

          {setup.remotes.length === 0 ? (
            <div className="p-3 bg-red-950/30 border border-red-900/50 rounded-lg text-xs text-red-400">
              This repository has no remotes. Add one with{' '}
              <code className="font-mono bg-red-950/40 px-1 rounded">git remote add &lt;name&gt; &lt;url&gt;</code>, then try again.
            </div>
          ) : (
            <div className="space-y-1.5">
              {setup.remotes.map(remote => (
                <label
                  key={remote}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg border cursor-pointer transition ${
                    selectedRemote === remote
                      ? 'border-blue-600/70 bg-blue-950/30 text-blue-300'
                      : 'border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:bg-zinc-800/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="remote"
                    value={remote}
                    checked={selectedRemote === remote}
                    onChange={() => setSelectedRemote(remote)}
                    className="accent-blue-500"
                  />
                  <span className="font-mono text-xs">{remote}</span>
                  {remote === lastTrackingRemote && <span className="text-[10px] text-zinc-500">last used</span>}
                  {selectedRemote === remote && (
                    <span className="ml-auto text-[10px] text-blue-400 font-mono truncate">{remote}/{pr.head_branch}</span>
                  )}
                </label>
              ))}
            </div>
          )}

          {otherRepos.length > 0 && setup.remotes.length > 0 && (
            <label className="flex items-start gap-2 text-[11px] text-zinc-300 cursor-pointer select-none">
              <input type="checkbox" checked={applyElsewhere} onChange={e => setApplyElsewhere(e.target.checked)} className="accent-blue-500 mt-0.5" />
              <span>
                Also use <span className="font-mono">{selectedRemote || 'this remote'}</span> for this branch in{' '}
                {otherRepos.join(', ')}
                <span className="block text-zinc-500">Skipped for a repository that has no remote with that name.</span>
              </span>
            </label>
          )}

          {setup.error && (
            <div className="flex items-start gap-2 p-2.5 bg-red-950/30 border border-red-900/50 rounded-lg text-[11px] text-red-400 break-words">
              <AlertTriangle size={13} className="shrink-0 mt-0.5" />
              <span>Could not set tracking: {setup.error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-zinc-800 bg-zinc-900/30">
          <button
            onClick={handleSkip}
            disabled={busy}
            title={setup.submitAfterSetup ? 'Leave this branch out of the rebase' : 'Leave this branch without tracking'}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 rounded transition disabled:opacity-50"
          >
            <SkipForward size={13} />
            Skip this branch
          </button>

          <button
            onClick={handleConfirm}
            disabled={!selectedRemote || setup.remotes.length === 0 || busy}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded text-xs font-semibold transition"
          >
            {busy ? (
              <>
                <span className="animate-spin inline-block w-3 h-3 border border-white/30 border-t-white rounded-full" />
                Saving…
              </>
            ) : (
              <>
                <Check size={13} />
                {remainingBranches > 1 ? 'Use this remote & next' : setup.submitAfterSetup ? 'Use this remote & rebase' : 'Use this remote'}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
