import React, { useState, useEffect } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { Badge, Button, Dialog, cx } from '@core/ui';

export interface AbortableJob {
  id: string;
  prTitle: string;
  repoName: string;
  status: 'queued' | 'running';
}

interface AbortJobsDialogProps {
  jobs: AbortableJob[];
  onConfirm: (ids: string[]) => void;
  onClose: () => void;
}

export const AbortJobsDialog: React.FC<AbortJobsDialogProps> = ({ jobs, onConfirm, onClose }) => {
  // Pre-select all jobs
  const [selected, setSelected] = useState<Set<string>>(() => new Set(jobs.map(j => j.id)));

  // Keep selection in sync if a job finishes/disappears while the dialog is open
  useEffect(() => {
    const liveIds = new Set(jobs.map(j => j.id));
    setSelected(prev => new Set([...prev].filter(id => liveIds.has(id))));
  }, [jobs]);

  const toggle = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === jobs.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(jobs.map(j => j.id)));
    }
  };

  const handleConfirm = () => {
    onConfirm(Array.from(selected));
  };

  const allSelected = selected.size === jobs.length;
  const noneSelected = selected.size === 0;

  return (
    <Dialog
      title="Abort jobs"
      subtitle="Choose which jobs to cancel"
      icon={<AlertTriangle size={15} />}
      onClose={onClose}
      bodyClassName=""
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="danger" icon={<X size={13} />} disabled={noneSelected} onClick={handleConfirm}>
            Abort {selected.size} job{selected.size !== 1 ? 's' : ''}
          </Button>
        </>
      }
    >
      <label className="flex cursor-pointer items-center gap-3 border-b border-line bg-canvas/40 px-5 py-2.5 text-xs font-medium text-muted">
        <input
          type="checkbox"
          checked={allSelected}
          ref={el => { if (el) el.indeterminate = !allSelected && !noneSelected; }}
          onChange={toggleAll}
        />
        {allSelected ? 'Deselect all' : 'Select all'} ({jobs.length})
      </label>
      <div className="max-h-72 divide-y divide-line overflow-y-auto">
        {jobs.map(job => (
          <label key={job.id} className={cx('flex cursor-pointer items-center gap-3 px-5 py-3 transition hover:bg-raised/50', selected.has(job.id) && 'bg-danger/5')}>
            <input type="checkbox" checked={selected.has(job.id)} onChange={() => toggle(job.id)} />
            <div className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium text-fg">{job.prTitle}</span>
              <span className="block truncate text-[11px] text-subtle">{job.repoName}</span>
            </div>
            {job.status === 'running'
              ? <Badge tone="accent"><Loader2 size={10} className="animate-spin" /> Running</Badge>
              : <Badge>Queued</Badge>}
          </label>
        ))}
      </div>
    </Dialog>
  );
};
