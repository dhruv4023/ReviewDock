import React, { useCallback, useEffect, useState } from 'react';
import { Play, RotateCcw, Trash2, Plus, Save, RefreshCw, Copy, ClipboardPaste, X } from 'lucide-react';
import { KBRepository, KBSettings, KBSyncRun, kbApi, useKnowledgeStore } from '../../stores/knowledgeStore';
import { Badge, Btn, Empty, Field, Panel, inputCls, relTime, shortDate } from './ui';

// "21:05" (input[type=time]) → "09:05 PM" (format shared with the rebase schedule).
function to12h(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

// Same cleaning rules as db.NormalizeAuthors: drop a leading "@" (except the
// "@me" alias), skip blanks and case-insensitive duplicates.
function cleanLogin(raw: string): string {
  const t = raw.trim();
  return t.toLowerCase() === '@me' ? '@me' : t.replace(/^@/, '');
}

function addLogins(list: string[], raw: string): string[] {
  const out = [...list];
  for (const part of raw.split(/[\s,]+/)) {
    const login = cleanLogin(part);
    if (login && !/[:"]/.test(login) && !out.some(x => x.toLowerCase() === login.toLowerCase())) out.push(login);
  }
  return out;
}

// Editable list of PR authors: chips with ✕, click a chip to rename it, and an
// input to add more (comma/space separated input adds several at once).
const AuthorsEditor: React.FC<{
  value: string[];
  onChange: (authors: string[]) => void;
  checkpoints?: KBRepository['author_checkpoints'];
}> = ({ value, onChange, checkpoints }) => {
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState('');

  const commitEdit = () => {
    if (editing === null) return;
    const others = value.filter((_, i) => i !== editing);
    const login = cleanLogin(editText);
    const next = [...value];
    if (!login) next.splice(editing, 1);
    else if (!others.some(x => x.toLowerCase() === login.toLowerCase())) next[editing] = login;
    setEditing(null);
    if (next.join() !== value.join()) onChange(next.length ? next : ['@me']);
  };
  const add = () => {
    const next = addLogins(value, draft);
    setDraft('');
    if (next.length !== value.length) onChange(next);
  };

  return (
    <div className="flex flex-wrap items-center gap-1 max-w-[340px]">
      {value.map((a, i) => {
        const cp = checkpoints?.find(c => c.author.toLowerCase() === a.toLowerCase());
        const tip = cp?.checkpoint_updated_at
          ? `synced up to ${shortDate(cp.checkpoint_updated_at)}${cp.full_import_done ? '' : ' (history import in progress)'}`
          : 'not synced yet: full history on next sync';
        return editing === i ? (
          <input
            key={i}
            autoFocus
            value={editText}
            onChange={e => setEditText(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); commitEdit(); }
              if (e.key === 'Escape') setEditing(null);
            }}
            className={`${inputCls} w-24 py-0`}
          />
        ) : (
          <span key={a} className={`flex items-center gap-1 px-1.5 py-0.5 border rounded text-[11px] ${cp?.checkpoint_updated_at ? 'bg-zinc-800 border-zinc-700 text-zinc-200' : 'bg-amber-950/30 border-amber-900/60 text-amber-200'}`}>
            <button type="button" title={`${tip}. Click to edit.`} className="hover:underline" onClick={() => { setEditing(i); setEditText(a); }}>{a}</button>
            <button type="button" title={`Remove ${a}`} className="text-zinc-500 hover:text-red-400"
              onClick={() => onChange(value.length > 1 ? value.filter(x => x !== a) : ['@me'])}><X size={10} /></button>
          </span>
        );
      })}
      <input
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        onBlur={() => draft.trim() && add()}
        placeholder="+ login"
        title="Add GitHub logins (comma or space separated), Enter to add"
        className={`${inputCls} w-20 py-0`}
      />
    </div>
  );
};

export function useKBSettings() {
  const { version, setError } = useKnowledgeStore();
  const [settings, setSettings] = useState<KBSettings | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { kbApi()?.KBSettings().then(setSettings).catch(e => setError(String(e))); }, [version, setError]);
  const save = async (s: KBSettings) => {
    try {
      await kbApi()!.KBSaveSettings(s);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
      setSettings(await kbApi()!.KBSettings());
    } catch (e) {
      setError(String(e));
    }
  };
  return { settings, setSettings, save, saved };
}

export const SyncTab: React.FC = () => {
  const { running, runSync, retryFailed, version, bump, setError, events } = useKnowledgeStore();
  const [repos, setRepos] = useState<KBRepository[]>([]);
  const [runs, setRuns] = useState<KBSyncRun[]>([]);
  const [newRepo, setNewRepo] = useState('');
  const [newAuthors, setNewAuthors] = useState<string[]>(['@me']);
  // Author list copied from one repository, to paste into others.
  const [copied, setCopied] = useState<{ from: string; authors: string[] } | null>(null);
  const [newTime, setNewTime] = useState('09:00');
  const [newAuthorIgnore, setNewAuthorIgnore] = useState('');
  const { settings, setSettings, save, saved } = useKBSettings();
  // Adds a login to the ignore list (case-insensitive dedupe); saved with the panel's Save button.
  const addIgnored = () => {
    const login = newAuthorIgnore.trim().replace(/^@/, '');
    if (!settings || !login) return;
    if (!settings.ignored_authors.some(x => x.toLowerCase() === login.toLowerCase())) {
      setSettings({ ...settings, ignored_authors: [...settings.ignored_authors, login] });
    }
    setNewAuthorIgnore('');
  };

  const load = useCallback(async () => {
    const api = kbApi();
    if (!api) return;
    try {
      const [r, h] = await Promise.all([api.KBRepositories(), api.KBRuns(30)]);
      setRepos(r ?? []);
      setRuns(h ?? []);
    } catch (e) {
      setError(String(e));
    }
  }, [setError]);
  useEffect(() => { load(); }, [load, version]);
  // Refresh repo status live while a run is progressing.
  useEffect(() => { if (running) load(); }, [events.length]);

  const call = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      bump();
    } catch (e) {
      setError(String(e));
    }
  };

  const failed = repos.some(r => r.enabled && ['error', 'rate_limited', 'interrupted'].includes(r.sync_status));

  return (
    <div className="p-4 space-y-4 overflow-y-auto h-full">
      <Panel
        title="Repositories"
        actions={
          <>
            <Btn variant="primary" busy={running} onClick={() => runSync()}><Play size={11} /> Sync all now</Btn>
            <Btn disabled={!failed || running} onClick={retryFailed}><RotateCcw size={11} /> Retry failed</Btn>
          </>
        }
      >
        <table className="w-full text-[11px]">
          <thead className="text-[10px] uppercase tracking-wider text-zinc-500">
            <tr className="border-b border-zinc-800">
              <th className="py-1.5 text-left">Repository</th>
              <th className="py-1.5 text-left" title="Whose PRs are collected. Each author is searched separately with its own checkpoint; a newly added author gets a full history import. Amber = not synced yet.">PR authors</th>
              <th className="py-1.5 text-left">Status</th>
              <th className="py-1.5 text-right">PRs</th>
              <th className="py-1.5 text-right">Comments</th>
              <th className="py-1.5 text-left pl-3" title="Next incremental sync fetches PRs updated since this time">Checkpoint</th>
              <th className="py-1.5 text-left">Last success</th>
              <th className="py-1.5" />
            </tr>
          </thead>
          <tbody>
            {repos.map(r => (
              <tr key={r.id} className="border-b border-zinc-800/60 align-top">
                <td className="py-1.5 pr-2">
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={r.enabled} onChange={e => call(() => kbApi()!.KBUpdateRepository(r.id, e.target.checked, r.authors))} />
                    <span className={r.enabled ? 'text-gray-200' : 'text-zinc-500'}>{r.full_name}</span>
                  </label>
                  {r.last_error && <div className="text-[10px] text-red-400 mt-0.5 max-w-[420px] break-words select-text">{r.last_error}</div>}
                </td>
                <td className="py-1.5 pr-2">
                  <div className="flex items-start gap-1">
                    <AuthorsEditor
                      value={r.authors ?? ['@me']}
                      checkpoints={r.author_checkpoints}
                      onChange={list => call(() => kbApi()!.KBSetRepositoryAuthors([r.id], list))}
                    />
                    <Btn variant="ghost" title="Copy this author list (to paste into other repositories)" onClick={() => {
                      setCopied({ from: r.full_name, authors: r.authors });
                      navigator.clipboard?.writeText(r.authors.join(', ')).catch(() => {});
                    }}><Copy size={11} /></Btn>
                    {copied && copied.from !== r.full_name && copied.authors.join() !== (r.authors ?? []).join() && (
                      <Btn variant="ghost" title={`Paste authors copied from ${copied.from}: ${copied.authors.join(', ')}`}
                        onClick={() => call(() => kbApi()!.KBSetRepositoryAuthors([r.id], copied.authors))}><ClipboardPaste size={11} /></Btn>
                    )}
                  </div>
                </td>
                <td className="py-1.5 pr-2">
                  <Badge value={r.sync_status} />
                  {!r.full_import_done && r.sync_status !== 'never' && <div className="text-[10px] text-zinc-500 mt-0.5">history import in progress</div>}
                </td>
                <td className="py-1.5 text-right tabular-nums">{r.pr_count}</td>
                <td className="py-1.5 text-right tabular-nums">{r.comment_count}</td>
                <td className="py-1.5 pl-3 text-zinc-400">{shortDate(r.checkpoint_updated_at)}</td>
                <td className="py-1.5 text-zinc-400">{relTime(r.last_success_at)}</td>
                <td className="py-1.5 text-right whitespace-nowrap">
                  <Btn variant="ghost" disabled={running || !r.enabled} title="Sync this repository" onClick={() => runSync([r.id])}><RefreshCw size={11} /></Btn>
                  <Btn variant="ghost" title="Re-import full history on next sync (keeps data)" onClick={() => call(() => kbApi()!.KBResetRepository(r.id))}><RotateCcw size={11} /></Btn>
                  <Btn variant="ghost" title="Remove repository and its collected comments" onClick={() => {
                    if (confirm(`Remove ${r.full_name} and all its collected comments from the knowledge database?`)) call(() => kbApi()!.KBRemoveRepository(r.id));
                  }}><Trash2 size={11} /></Btn>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {repos.length === 0 && <Empty>Repositories added in the sidebar appear here automatically.</Empty>}
        {copied && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2 px-2 py-1.5 rounded border border-blue-900/60 bg-blue-950/20 text-[11px] text-zinc-300">
            <span>Copied from <span className="font-mono">{copied.from}</span>:</span>
            <span className="text-gray-200">{copied.authors.join(', ')}</span>
            <Btn variant="ghost" onClick={() => {
              const ids = repos.map(x => x.id);
              if (confirm(`Replace the PR authors of all ${ids.length} repositories with: ${copied.authors.join(', ')}?`)) call(() => kbApi()!.KBSetRepositoryAuthors(ids, copied.authors));
            }}><ClipboardPaste size={11} /> Paste to all repositories</Btn>
            <Btn variant="ghost" onClick={() => setNewAuthors(copied.authors)}><ClipboardPaste size={11} /> Use for new repository</Btn>
            <Btn variant="ghost" title="Clear" onClick={() => setCopied(null)}><X size={11} /></Btn>
          </div>
        )}
        <form
          onSubmit={e => { e.preventDefault(); call(async () => { await kbApi()!.KBAddRepository(newRepo, newAuthors); setNewRepo(''); }); }}
          className="flex items-center gap-1.5 mt-3"
        >
          <input value={newRepo} onChange={e => setNewRepo(e.target.value)} placeholder="owner/name (no local clone needed)" className={`${inputCls} w-64`} />
          <AuthorsEditor value={newAuthors} onChange={setNewAuthors} />
          <Btn type="submit" disabled={!newRepo.includes('/')}><Plus size={11} /> Add</Btn>
        </form>
      </Panel>

      {settings && (
        <Panel title="Schedule & extraction" actions={<Btn variant="primary" onClick={() => save(settings)}><Save size={11} /> {saved ? 'Saved' : 'Save'}</Btn>}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Field label="Scheduled sync" hint="Runs at these times only while review-dock is open, like the scheduled rebase. Nothing runs when the app is closed.">
              <label className="flex items-center gap-1.5 text-[11px] text-gray-200">
                <input type="checkbox" checked={settings.schedule_enabled} onChange={e => setSettings({ ...settings, schedule_enabled: e.target.checked })} /> enabled
              </label>
            </Field>
            <Field label="Times" hint="Sync → extract → publish skill at each time.">
              <div className="flex flex-wrap items-center gap-1">
                {(settings.schedule_times ?? []).map(t => (
                  <span key={t} className="flex items-center gap-1 px-1.5 py-0.5 bg-zinc-800 border border-zinc-700 rounded text-[11px] text-zinc-200">
                    {t}
                    <button type="button" title="Remove" className="text-zinc-500 hover:text-red-400"
                      onClick={() => setSettings({ ...settings, schedule_times: settings.schedule_times.filter(x => x !== t) })}>✕</button>
                  </span>
                ))}
                <input type="time" value={newTime} onChange={e => setNewTime(e.target.value)} className={`${inputCls} w-24`} />
                <Btn disabled={!newTime} onClick={() => {
                  const t = to12h(newTime);
                  if (!settings.schedule_times.includes(t)) setSettings({ ...settings, schedule_times: [...settings.schedule_times, t] });
                }}><Plus size={11} /> Add</Btn>
              </div>
            </Field>
            <Field label="Ignored authors" hint="Bots and merge bots whose comments are never treated as review feedback. [bot] accounts are always ignored." className="col-span-2">
              <div className="flex flex-wrap items-center gap-1">
                {settings.ignored_authors.map(a => (
                  <span key={a} className="flex items-center gap-1 px-1.5 py-0.5 bg-zinc-800 border border-zinc-700 rounded text-[11px] text-zinc-200">
                    {a}
                    <button type="button" title={`Remove ${a}`} className="text-zinc-500 hover:text-red-400"
                      onClick={e => { e.preventDefault(); setSettings({ ...settings, ignored_authors: settings.ignored_authors.filter(x => x !== a) }); }}>✕</button>
                  </span>
                ))}
                {settings.ignored_authors.length === 0 && <span className="text-[11px] text-zinc-600 italic">none</span>}
              </div>
              <div className="flex items-center gap-1.5">
                <input value={newAuthorIgnore} onChange={e => setNewAuthorIgnore(e.target.value)} placeholder="login"
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addIgnored(); } }}
                  className={`${inputCls} w-40`} />
                <Btn disabled={!newAuthorIgnore.trim()} onClick={addIgnored}><Plus size={11} /> Add</Btn>
              </div>
            </Field>
            <Field label="Auto-approve" hint="0 = never. Otherwise taxonomy rules seen in at least N PRs are approved automatically.">
              <input type="number" min={0} value={settings.auto_approve_min_prs} onChange={e => setSettings({ ...settings, auto_approve_min_prs: Number(e.target.value) })} className={inputCls} />
            </Field>
          </div>
        </Panel>
      )}

      <Panel title="Synchronization history">
        {runs.length === 0 ? <Empty>No runs yet.</Empty> : (
          <table className="w-full text-[11px]">
            <thead className="text-[10px] uppercase tracking-wider text-zinc-500">
              <tr className="border-b border-zinc-800">
                <th className="py-1.5 text-left">#</th>
                <th className="py-1.5 text-left">Started</th>
                <th className="py-1.5 text-left">Trigger</th>
                <th className="py-1.5 text-left">Status</th>
                <th className="py-1.5 text-right">Repos</th>
                <th className="py-1.5 text-right">PRs</th>
                <th className="py-1.5 text-right">Changed</th>
                <th className="py-1.5 text-right">Deleted</th>
                <th className="py-1.5 text-right">Rules</th>
              </tr>
            </thead>
            <tbody>
              {runs.map(run => (
                <React.Fragment key={run.id}>
                  <tr className="border-b border-zinc-800/40">
                    <td className="py-1.5 text-zinc-500">{run.id}</td>
                    <td className="py-1.5" title={run.started_at}>{relTime(run.started_at)}</td>
                    <td className="py-1.5 text-zinc-400">{run.trigger}</td>
                    <td className="py-1.5"><Badge value={run.status} /></td>
                    <td className="py-1.5 text-right tabular-nums">{run.repos_total}{run.repos_failed ? <span className="text-red-400"> ({run.repos_failed}✗)</span> : null}</td>
                    <td className="py-1.5 text-right tabular-nums">{run.prs_synced}</td>
                    <td className="py-1.5 text-right tabular-nums">{run.comments_upserted}</td>
                    <td className="py-1.5 text-right tabular-nums">{run.comments_deleted}</td>
                    <td className="py-1.5 text-right tabular-nums">{run.rules_total}</td>
                  </tr>
                  {(run.error || (run.repos ?? []).some(x => x.error)) && (
                    <tr className="border-b border-zinc-800/60">
                      <td />
                      <td colSpan={8} className="pb-1.5 text-[10px] text-red-400 select-text break-words">
                        {(run.repos ?? []).filter(x => x.error).map(x => <div key={x.repo_id}>{x.full_name}: {x.error}</div>)}
                        {!(run.repos ?? []).some(x => x.error) && run.error}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
};
