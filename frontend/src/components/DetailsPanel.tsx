import React, { useEffect, useState, useCallback } from 'react';
import { AlertCircle, BarChart3, Bot, Check, CheckCircle2, Copy, ExternalLink, Eye, FileDiff, Info, Loader2, RefreshCw, Upload, X, XCircle } from 'lucide-react';
import { Badge, Button, CopyButton, Dialog, DiffView, Empty, IconButton, Loading, ResizeHandle, TabItem, Tabs, Tone, openURL, relTime } from '@core/ui';
import { useAppStore, PRStats } from '../stores/appStore';
import { DEFAULT_REVIEW_TEMPLATE } from '../reviewTemplate';

type PanelTab = 'details' | 'statistics';

const TABS: TabItem<PanelTab>[] = [
  { id: 'details', label: 'Details', icon: <Info size={13} /> },
  { id: 'statistics', label: 'Statistics', icon: <BarChart3 size={13} /> },
];

const REVIEW_STATES: Record<string, { label: string; tone: Tone }> = {
  APPROVED: { label: 'Approved', tone: 'ok' },
  CHANGES_REQUESTED: { label: 'Changes requested', tone: 'danger' },
  COMMENTED: { label: 'Commented', tone: 'info' },
  DISMISSED: { label: 'Dismissed', tone: 'neutral' },
};

const PR_STATE_TONE: Record<string, Tone> = { open: 'ok', draft: 'warn', merged: 'violet' };

const CI: Record<string, { icon: React.ReactNode; label: string }> = {
  success: { icon: <CheckCircle2 size={14} className="text-ok" />, label: 'All checks passed' },
  failure: { icon: <XCircle size={14} className="text-danger" />, label: 'Checks failed' },
  running: { icon: <Loader2 size={14} className="animate-spin text-warn" />, label: 'Checks running' },
  loading: { icon: <Loader2 size={14} className="animate-spin text-subtle" />, label: 'Loading checks…' },
};

const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section>
    <h4 className="mb-2 text-xs font-semibold text-fg">{title}</h4>
    {children}
  </section>
);

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex min-h-8 items-center justify-between gap-4 border-b border-line/70 py-1 last:border-0">
    <dt className="shrink-0 text-subtle">{label}</dt>
    <dd className="flex min-w-0 flex-wrap items-center justify-end gap-1 break-words text-right text-soft">{children}</dd>
  </div>
);

const Num: React.FC<{ children: React.ReactNode }> = ({ children }) => <span className="font-mono tabular-nums text-fg">{children}</span>;

// ─── Statistics tab ───────────────────────────────────────────────────────────
const StatisticsTab: React.FC<{ stats: PRStats | null; loading: boolean; onRefresh: () => void }> = ({ stats, loading, onRefresh }) => {
  if (!stats) return loading ? <Loading>Computing statistics…</Loading> : <Empty>No statistics yet.</Empty>;

  const reviewers = Object.entries(stats.reviewer_states);
  const age = stats.pr_age_days < 1 ? `${Math.round(stats.pr_age_days * 24)}h` : `${Math.round(stats.pr_age_days)}d`;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-[11px] text-subtle">
        {stats.from_cache ? 'Cached' : 'Fetched'} {relTime(stats.last_updated)}
        <Button size="sm" busy={loading} icon={<RefreshCw size={12} />} onClick={onRefresh}>Refresh</Button>
      </div>
      <Section title="Changes">
        <dl>
          <Row label="Lines">
            <span className="font-mono tabular-nums text-ok">+{stats.additions.toLocaleString()}</span>
            <span className="font-mono tabular-nums text-danger">−{stats.deletions.toLocaleString()}</span>
          </Row>
          <Row label="Files"><Num>{stats.changed_files}</Num></Row>
          <Row label="Commits"><Num>{stats.commits}</Num></Row>
          <Row label="Age"><Num>{age}</Num></Row>
        </dl>
      </Section>
      <Section title="Comments">
        <dl>
          <Row label="Total on GitHub"><Num>{stats.total_comments}</Num></Row>
          <Row label="In the conversation"><Num>{stats.pr_conversation_comments}</Num></Row>
          <Row label="In reviews"><Num>{stats.review_comments}</Num></Row>
          <Row label="Replies by the author"><Num>{stats.author_replies}</Num></Row>
        </dl>
      </Section>
      {reviewers.length > 0 && (
        <Section title="Reviewers">
          <dl>
            {reviewers.map(([login, state]) => {
              const comments = stats.review_comments_by_reviewer?.[login] ?? 0;
              const s = REVIEW_STATES[state] ?? { label: state, tone: 'neutral' as Tone };
              return (
                <Row key={login} label={login}>
                  {comments > 0 && <span className="mr-1 text-[11px] text-subtle">{comments} comment{comments !== 1 ? 's' : ''}</span>}
                  <Badge tone={s.tone}>{s.label}</Badge>
                </Row>
              );
            })}
          </dl>
        </Section>
      )}
    </div>
  );
};

// ─── Panel ────────────────────────────────────────────────────────────────────
interface DetailsPanelProps {
  width: number;
  onClose: () => void;
  onResizeStart: (e: React.MouseEvent) => void;
}

export const DetailsPanel: React.FC<DetailsPanelProps> = ({ width, onClose, onResizeStart }) => {
  const {
    selectedPR,
    rebaseSinglePR,
    isRebasing,
    reviewTemplate,
    prStats,
    isPRStatsLoading,
    fetchPRStats,
    clearPRStats,
  } = useAppStore();

  const [activeTab, setActiveTab] = useState<PanelTab>('details');
  const [ciStatus, setCiStatus] = useState<string>('loading');
  const [isRefreshingCi, setIsRefreshingCi] = useState(false);

  // Copy feedback states
  const [copiedDiff, setCopiedDiff] = useState(false);
  const [copiedReviewPrompt, setCopiedReviewPrompt] = useState(false);
  const [isGeneratingPrompt, setIsGeneratingPrompt] = useState(false);

  // Diff modal states
  const [isDiffModalOpen, setIsDiffModalOpen] = useState(false);
  const [diffText, setDiffText] = useState('');
  const [isLoadingDiff, setIsLoadingDiff] = useState(false);

  // Reset to Details tab when selected PR changes
  useEffect(() => {
    if (selectedPR) {
      setActiveTab('details');
      setCiStatus('loading');
      fetchCI();
      setIsDiffModalOpen(false);
      setDiffText('');
    }
  }, [selectedPR?.id]);

  // Fetch stats when Statistics tab becomes active
  useEffect(() => {
    if (activeTab === 'statistics' && selectedPR) {
      fetchPRStats(selectedPR);
    }
  }, [activeTab, selectedPR?.id]);

  const fetchCI = async () => {
    if (!selectedPR) return;
    setIsRefreshingCi(true);
    try {
      const status = await window.go.main.App.GetPRCIStatus(selectedPR.repo_id, selectedPR.head_branch);
      setCiStatus(status);
    } catch {
      setCiStatus('unknown');
    } finally {
      setIsRefreshingCi(false);
    }
  };

  const handleAction = async (amend: boolean, push: boolean) => {
    if (!selectedPR) return;
    await rebaseSinglePR(selectedPR.id, amend, push);
  };

  const copyToClipboard = useCallback((text: string, setCopiedState: (v: boolean) => void) => {
    navigator.clipboard.writeText(text);
    setCopiedState(true);
    setTimeout(() => setCopiedState(false), 1500);
  }, []);

  const handleViewDiff = async () => {
    if (!selectedPR) return;
    setIsDiffModalOpen(true);
    setIsLoadingDiff(true);
    try {
      const baseRef = selectedPR.base_label || selectedPR.base_branch;
      const diff = await window.go.main.App.GetPRDiff(selectedPR.repo_id, baseRef, selectedPR.head_branch);
      setDiffText(diff);
    } catch (err) {
      setDiffText(`Failed to load diff: ${err}`);
    } finally {
      setIsLoadingDiff(false);
    }
  };

  const handleCopyDiff = async () => {
    if (!selectedPR) return;
    try {
      const baseRef = selectedPR.base_label || selectedPR.base_branch;
      const diff = await window.go.main.App.GetPRDiff(selectedPR.repo_id, baseRef, selectedPR.head_branch);
      copyToClipboard(diff || 'No changes / Empty diff', setCopiedDiff);
    } catch (err) {
      alert(`Failed to fetch and copy diff: ${err}`);
    }
  };


  const handleCopyReviewPrompt = async () => {
    if (!selectedPR || isGeneratingPrompt) return;
    setIsGeneratingPrompt(true);
    try {
      const baseRef = selectedPR.base_label || selectedPR.base_branch;
      const diff = await window.go.main.App.GetPRDiff(selectedPR.repo_id, baseRef, selectedPR.head_branch);
      const tmpl = reviewTemplate || DEFAULT_REVIEW_TEMPLATE;
      // Rules come from the published review skill (empty if none yet).
      const rules = tmpl.includes('{{REVIEW_RULES}}')
        ? await window.go.main.App.KBReviewRules().catch(() => '')
        : '';
      const prompt = tmpl
        .replace(/\{\{REVIEW_RULES\}\}/g, rules || 'No published review rules yet.')
        .replace(/\{\{PR_TITLE\}\}/g, selectedPR.title || '')
        .replace(/\{\{PR_DESCRIPTION\}\}/g, selectedPR.description || 'No description provided.')
        .replace(/\{\{PR_DIFF\}\}/g, diff || 'No diff available.');
      copyToClipboard(prompt, setCopiedReviewPrompt);
    } catch (err) {
      alert(`Failed to generate review prompt: ${err}`);
    } finally {
      setIsGeneratingPrompt(false);
    }
  };

  const ci = CI[ciStatus] ?? { icon: <AlertCircle size={14} className="text-subtle" />, label: 'No status checks' };

  return (
    <aside className="relative flex shrink-0 flex-col overflow-hidden border-l border-line bg-surface text-xs" style={{ width }}>
      <ResizeHandle axis="x" onMouseDown={onResizeStart} />

      <header className="shrink-0 px-4 pb-3 pt-2.5">
        <div className="flex items-center justify-between">
          <span className="truncate font-mono text-[11px] text-subtle">
            {selectedPR ? `${selectedPR.repo_name} #${selectedPR.number}` : 'Details'}
          </span>
          <div className="flex items-center">
            {selectedPR && <IconButton label="Open on GitHub" onClick={() => openURL(selectedPR.html_url)}><ExternalLink size={14} /></IconButton>}
            <IconButton label="Close panel" onClick={onClose}><X size={15} /></IconButton>
          </div>
        </div>
        {selectedPR && <h3 className="mt-1 select-text break-words text-sm font-semibold leading-snug text-fg">{selectedPR.title}</h3>}
      </header>

      {!selectedPR ? (
        <Empty fill>Click a pull request to see its details.</Empty>
      ) : (
        <>
          <Tabs items={TABS} value={activeTab} onChange={setActiveTab} className="border-b border-line px-2" />

          <div className="flex flex-1 flex-col overflow-y-auto p-4">
            {activeTab === 'details' ? (
              <div className="space-y-5">
                <div className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-1.5 text-soft">
                  {ci.icon} {ci.label}
                  <IconButton label="Refresh checks" className="ml-auto" onClick={fetchCI}>
                    <RefreshCw size={12} className={isRefreshingCi ? 'animate-spin' : ''} />
                  </IconButton>
                </div>

                <Section title="Branches">
                  <dl>
                    {([['Head', selectedPR.head_label, selectedPR.head_branch], ['Base', selectedPR.base_label, selectedPR.base_branch]] as const).map(([label, full, branch]) => (
                      <div key={label} className="flex min-h-8 items-center gap-3 border-b border-line/70">
                        <dt className="shrink-0 text-subtle">{label}</dt>
                        <dd className="ml-auto flex min-w-0 items-center gap-1">
                          <span className="truncate font-mono text-[11px] text-soft" title={full || branch}>{full || branch}</span>
                          <CopyButton text={branch} label="Copy branch name" />
                        </dd>
                      </div>
                    ))}
                    <Row label="Merge">
                      {selectedPR.mergeable_status === 'mergeable' ? <Badge tone="ok">Clean</Badge>
                        : selectedPR.mergeable_status === 'conflicting' ? <Badge tone="danger">Conflict</Badge>
                        : <Badge>Unknown</Badge>}
                    </Row>
                  </dl>
                </Section>

                <Section title="Review">
                  <div className="grid grid-cols-2 gap-2">
                    <Button icon={<Eye size={13} />} onClick={handleViewDiff}>View diff</Button>
                    <Button icon={copiedDiff ? <Check size={13} className="text-ok" /> : <Copy size={13} />} onClick={handleCopyDiff}>
                      {copiedDiff ? 'Copied' : 'Copy diff'}
                    </Button>
                    <Button
                      variant="ai"
                      className="col-span-2"
                      busy={isGeneratingPrompt}
                      icon={copiedReviewPrompt ? <Check size={13} /> : <Bot size={14} />}
                      onClick={handleCopyReviewPrompt}
                    >
                      {copiedReviewPrompt ? 'Prompt copied' : 'Copy AI review prompt'}
                    </Button>
                  </div>
                </Section>

                <Section title="Information">
                  <dl>
                    <Row label="Status"><Badge tone={PR_STATE_TONE[selectedPR.is_draft ? 'draft' : selectedPR.state]} className="capitalize">{selectedPR.is_draft ? 'draft' : selectedPR.state}</Badge></Row>
                    <Row label="Author">{selectedPR.author || '—'}</Row>
                    <Row label="Reviewers">{selectedPR.requested_reviewers?.length ? selectedPR.requested_reviewers.map(r => <Badge key={r}>{r}</Badge>) : '—'}</Row>
                    <Row label="Labels">{selectedPR.labels?.length ? selectedPR.labels.map(l => <Badge key={l}>{l}</Badge>) : '—'}</Row>
                    <Row label="Created">{formatDate(selectedPR.created_at)}</Row>
                    <Row label="Updated">{formatDate(selectedPR.updated_at)}</Row>
                  </dl>
                </Section>

                <Section title="Description">
                  <p className="select-text whitespace-pre-wrap break-words leading-relaxed text-muted">{selectedPR.description || 'No description.'}</p>
                </Section>
              </div>
            ) : (
              <StatisticsTab
                stats={prStats}
                loading={isPRStatsLoading}
                onRefresh={() => {
                  clearPRStats();
                  fetchPRStats(selectedPR);
                }}
              />
            )}
          </div>

          {activeTab === 'details' && (
            <footer className="grid shrink-0 grid-cols-2 gap-2 border-t border-line p-3">
              <Button variant="primary" busy={isRebasing} onClick={() => handleAction(true, false)}>Rebase</Button>
              <Button variant="success" busy={isRebasing} icon={<Upload size={13} />} onClick={() => handleAction(true, true)}>Rebase & force-push</Button>
            </footer>
          )}
        </>
      )}

      {isDiffModalOpen && selectedPR && (
        <Dialog
          title={`Changes in #${selectedPR.number}`}
          subtitle={<span className="font-mono">{selectedPR.base_branch} → {selectedPR.head_branch}</span>}
          icon={<FileDiff size={16} />}
          actions={diffText && !isLoadingDiff && <CopyButton text={diffText} label="Copy the whole diff" />}
          onClose={() => setIsDiffModalOpen(false)}
          size="xl"
          className="h-[86vh]"
          bodyClassName="flex flex-col bg-void"
        >
          {isLoadingDiff ? <Loading>Computing the diff…</Loading>
            : !diffText ? <Empty fill icon={<CheckCircle2 size={20} />} title="No differences">The branches are identical.</Empty>
            : <DiffView text={diffText} wrap className="!rounded-none !border-0 !text-xs" />}
        </Dialog>
      )}
    </aside>
  );
};
