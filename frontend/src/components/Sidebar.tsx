import React, { useState } from 'react';
import { AlertCircle, FolderPlus, Loader2, PanelLeftClose, PanelLeftOpen, RefreshCw, Trash2 } from 'lucide-react';
import { Button, Field, IconButton, Input, SearchInput } from '@core/ui';
import { useAppStore, Repository } from '../stores/appStore';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const SyncState: React.FC<{ status: Repository['sync_status'] }> = ({ status }) => {
  if (status === 'synced') return <span className="h-1.5 w-1.5 rounded-full bg-ok" title="Synced" />;
  if (status === 'error') return <span title="Sync error"><AlertCircle size={13} className="text-danger" /></span>;
  return <Loader2 size={12} className="animate-spin text-subtle" />;
};

export const Sidebar: React.FC<SidebarProps> = ({ collapsed, onToggleCollapse }) => {
  const { repos, addRepo, removeRepo, fetchRepos, isLoadingRepos } = useAppStore();
  const [newPath, setNewPath] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [search, setSearch] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPath.trim()) return;
    try {
      await addRepo(newPath.trim());
      setNewPath('');
      setIsAdding(false);
    } catch (_) {}
  };

  const refresh = (
    <IconButton label="Refresh repositories" onClick={fetchRepos}>
      <RefreshCw size={13} className={isLoadingRepos ? 'animate-spin' : ''} />
    </IconButton>
  );

  if (collapsed) {
    return (
      <aside className="flex w-12 shrink-0 flex-col items-center gap-2 border-r border-line bg-surface/50 py-2.5">
        <IconButton label="Show repositories" onClick={onToggleCollapse}><PanelLeftOpen size={15} /></IconButton>
        <div className="flex w-full flex-1 flex-col items-center gap-1.5 overflow-y-auto">
          {repos.map(repo => (
            <div
              key={repo.id}
              title={`${repo.owner}/${repo.name}\n${repo.local_path}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line-strong/60 bg-raised font-mono text-xs font-medium uppercase text-soft"
            >
              {repo.name.charAt(0)}
            </div>
          ))}
        </div>
        {refresh}
      </aside>
    );
  }

  const query = search.toLowerCase();
  const filteredRepos = repos.filter(r => `${r.owner}/${r.name}`.toLowerCase().includes(query));

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-surface/50">
      <div className="flex h-12 shrink-0 items-center justify-between pl-4 pr-2">
        <h2 className="text-[13px] font-semibold">Repositories <span className="ml-1 font-mono text-xs font-normal text-subtle">{repos.length}</span></h2>
        <div className="flex items-center">
          <IconButton label="Add repository" active={isAdding} onClick={() => setIsAdding(!isAdding)}><FolderPlus size={15} /></IconButton>
          {refresh}
          <IconButton label="Collapse" onClick={onToggleCollapse}><PanelLeftClose size={15} /></IconButton>
        </div>
      </div>

      {isAdding && (
        <form onSubmit={handleAdd} className="space-y-2.5 border-y border-line bg-canvas/60 p-3">
          <Field label="Path of a local git checkout">
            <Input autoFocus value={newPath} onChange={e => setNewPath(e.target.value)} placeholder="/home/user/src/repo" className="font-mono" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsAdding(false)}>Cancel</Button>
            <Button size="sm" variant="primary" type="submit" disabled={!newPath.trim()}>Add</Button>
          </div>
        </form>
      )}

      {repos.length > 0 && (
        <SearchInput value={search} onChange={setSearch} placeholder="Filter repositories" className="mx-3 mb-2" />
      )}

      <div className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
        {filteredRepos.length === 0 && (
          <p className="px-2 py-3 text-xs leading-relaxed text-subtle">
            {repos.length === 0 ? 'None yet. Add a local git checkout to start.' : 'No repository matches.'}
          </p>
        )}
        {filteredRepos.map(repo => (
          <div key={repo.id} className="group rounded-md px-2 py-2 transition hover:bg-raised/70">
            <div className="flex items-center gap-2 text-[13px]">
              <span className="min-w-0 flex-1 truncate font-medium text-fg" title={`${repo.owner}/${repo.name}`}>
                <span className="font-normal text-subtle">{repo.owner}/</span>{repo.name}
              </span>
              <button
                type="button"
                onClick={() => removeRepo(repo.id)}
                className="text-subtle opacity-0 transition hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"
                title="Remove repository"
                aria-label={`Remove ${repo.name}`}
              >
                <Trash2 size={13} />
              </button>
              <SyncState status={repo.sync_status} />
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] text-subtle" title={repo.local_path}>{repo.local_path}</div>
          </div>
        ))}
      </div>
    </aside>
  );
};
