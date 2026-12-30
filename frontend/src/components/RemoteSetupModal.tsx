import React, { useMemo, useState } from 'react';
import { Check, GitBranch, SkipForward } from 'lucide-react';
import { Badge, Button, Dialog, Notice, cx } from '@core/ui';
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
    <Dialog
      title="Which remote holds this branch?"
      subtitle={<><span className="font-mono text-soft">{pr.head_branch}</span> in {pr.repo_name}</>}
      icon={<GitBranch size={16} />}
      actions={remainingBranches > 1 && <Badge>{remainingBranches} branches to set</Badge>}
      onClose={cancelRemoteSetup}
      locked={busy}
      bodyClassName="space-y-4 p-5"
      footer={
        <>
          <Button
            variant="ghost"
            className="mr-auto"
            icon={<SkipForward size={13} />}
            onClick={handleSkip}
            disabled={busy}
            title={setup.submitAfterSetup ? 'Leave this branch out of the rebase' : 'Leave this branch without tracking'}
          >
            Skip this branch
          </Button>
          <Button variant="primary" icon={<Check size={13} />} busy={busy} disabled={!selectedRemote || setup.remotes.length === 0} onClick={handleConfirm}>
            {busy ? 'Saving…' : remainingBranches > 1 ? 'Use this remote & next' : setup.submitAfterSetup ? 'Use this remote & rebase' : 'Use this remote'}
          </Button>
        </>
      }
    >
      <p className="text-xs leading-relaxed text-muted">
        This local branch has no upstream yet, so Review Dock doesn't know where to fetch and push it. Your choice is saved in the
        repository's git config and <span className="text-fg">won't be asked again</span>.
        {samePRs.length > 1 && ` It applies to all ${samePRs.length} PRs on this branch: ${samePRs.map(p => `#${p.number}`).join(', ')}.`}
      </p>

      {setup.remotes.length === 0 ? (
        <Notice>
          This repository has no remotes. Add one with <code className="font-mono">git remote add &lt;name&gt; &lt;url&gt;</code>, then try again.
        </Notice>
      ) : (
        <div className="space-y-1.5">
          {setup.remotes.map(remote => (
            <label
              key={remote}
              className={cx(
                'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition',
                selectedRemote === remote ? 'border-accent/50 bg-accent/10 text-accent' : 'border-line text-soft hover:border-line-strong hover:bg-raised/50',
              )}
            >
              <input type="radio" name="remote" value={remote} checked={selectedRemote === remote} onChange={() => setSelectedRemote(remote)} />
              <span className="font-mono text-xs">{remote}</span>
              {remote === lastTrackingRemote && <span className="text-[11px] text-subtle">last used</span>}
              {selectedRemote === remote && <span className="ml-auto truncate font-mono text-[11px]">{remote}/{pr.head_branch}</span>}
            </label>
          ))}
        </div>
      )}

      {otherRepos.length > 0 && setup.remotes.length > 0 && (
        <label className="flex cursor-pointer items-start gap-2.5 text-xs text-soft">
          <input type="checkbox" checked={applyElsewhere} onChange={e => setApplyElsewhere(e.target.checked)} className="mt-0.5" />
          <span>
            Also use <span className="font-mono">{selectedRemote || 'this remote'}</span> for this branch in {otherRepos.join(', ')}
            <span className="block text-subtle">Skipped for a repository that has no remote with that name.</span>
          </span>
        </label>
      )}

      {setup.error && <Notice>Could not set tracking: {setup.error}</Notice>}
    </Dialog>
  );
};
