import React, { useCallback, useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { Notice, TabItem, Tabs } from '@core/ui';
import { useKnowledgeStore } from '../../stores/knowledgeStore';
import { OverviewTab } from './OverviewTab';
import { CommentsTab } from './CommentsTab';
import { RulesTab } from './RulesTab';
import { SyncTab } from './SyncTab';
import { SkillTab } from './SkillTab';
import { Btn } from './ui';

type Tab = 'overview' | 'comments' | 'rules' | 'sync' | 'skill';
const TABS: TabItem<Tab>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'comments', label: 'Comments' },
  { id: 'rules', label: 'Rules' },
  { id: 'sync', label: 'Sync' },
  { id: 'skill', label: 'Skill' },
];

const LS_TAB = 'knowledge:tab';

export const KnowledgeView: React.FC = () => {
  const { init, running, events, error, setError, runSync } = useKnowledgeStore();
  const [tab, setTab] = useState<Tab>(() => {
    try { return (localStorage.getItem(LS_TAB) as Tab) || 'overview'; } catch { return 'overview'; }
  });
  const [focusRule, setFocusRule] = useState<number | null>(null);

  useEffect(() => { init(); }, [init]);
  useEffect(() => { try { localStorage.setItem(LS_TAB, tab); } catch { /* ignore */ } }, [tab]);

  const openRule = useCallback((id: number) => { setFocusRule(id); setTab('rules'); }, []);
  const clearFocus = useCallback(() => setFocusRule(null), []);
  const last = events[events.length - 1];

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex shrink-0 items-center gap-4 border-b border-line bg-surface/60 px-3">
        <Tabs items={TABS} value={tab} onChange={setTab} />
        <div className="ml-auto flex min-w-0 items-center gap-3">
          {running && last && (
            <span className="max-w-[420px] truncate text-xs text-accent" title={last.message}>{last.message}</span>
          )}
          <Btn variant="primary" busy={running} icon={<Play size={12} />} onClick={() => runSync()}>{running ? 'Syncing…' : 'Sync now'}</Btn>
        </div>
      </div>

      {error && <Notice className="m-3 mb-0" onDismiss={() => setError(null)}>{error}</Notice>}

      <div className="flex-1 min-h-0">
        {tab === 'overview' && <OverviewTab onOpenRule={openRule} />}
        {tab === 'comments' && <CommentsTab onOpenRule={openRule} />}
        {tab === 'rules' && <RulesTab focusRuleId={focusRule} onFocusHandled={clearFocus} />}
        {tab === 'sync' && <SyncTab />}
        {tab === 'skill' && <SkillTab />}
      </div>
    </div>
  );
};
