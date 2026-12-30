import React, { useCallback, useEffect, useState } from 'react';
import { BarChart2, BookOpen, GitPullRequest, LogOut, PanelRight, Settings } from 'lucide-react';
import { AboutButton, AppShell, IconButton, Loading, NavItem, useResizable } from '@core/ui';
import { useAppStore, PullRequest } from './stores/appStore';
import { Dashboard } from './components/Dashboard';
import { DetailsPanel } from './components/DetailsPanel';
import { KnowledgeView } from './components/knowledge/KnowledgeView';
import { LoginScreen } from './components/LoginScreen';
import { Logo } from './components/Logo';
import { PRTable } from './components/PRTable';
import { SettingsDialog } from './components/SettingsDialog';
import { Sidebar } from './components/Sidebar';
import { TerminalPanel } from './components/TerminalPanel';

type View = 'prs' | 'dashboard' | 'knowledge';

const NAV: NavItem<View>[] = [
  { id: 'prs', label: 'PRs', icon: <GitPullRequest size={18} /> },
  { id: 'dashboard', label: 'Dashboard', icon: <BarChart2 size={18} /> },
  { id: 'knowledge', label: 'Knowledge', icon: <BookOpen size={18} /> },
];

const LS_SIDEBAR = 'layout:sidebarCollapsed';

export const App: React.FC = () => {
  const { session, init, logout, setSelectedPR, isCheckingSession } = useAppStore();
  const [view, setView] = useState<View>('prs');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false); // always start closed
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem(LS_SIDEBAR) === 'true');
  const details = useResizable({ storageKey: 'layout:detailsWidth', axis: 'x', initial: 360, min: 300, max: 640 });
  const terminal = useResizable({ storageKey: 'layout:terminalHeight', axis: 'y', initial: 220, min: 80, max: 600 });

  useEffect(() => { init(); }, []);
  useEffect(() => { localStorage.setItem(LS_SIDEBAR, String(sidebarCollapsed)); }, [sidebarCollapsed]);

  const handleRowClick = useCallback((pr: PullRequest) => {
    setSelectedPR(pr);
    setDetailsOpen(true);
  }, []);

  const handleDetailsClose = useCallback(() => {
    setDetailsOpen(false);
    setSelectedPR(null);
  }, []);

  if (isCheckingSession) {
    return <div className="flex h-screen"><Loading>Checking your GitHub session…</Loading></div>;
  }
  if (!session) return <LoginScreen />;

  return (
    <>
      <AppShell
        logo={<Logo />}
        title="Review Dock"
        nav={NAV}
        value={view}
        onNavigate={setView}
        actions={
          <>
            {view === 'prs' && (
              <IconButton label={detailsOpen ? 'Hide details panel' : 'Show details panel'} active={detailsOpen} onClick={() => setDetailsOpen(o => !o)}>
                <PanelRight size={16} />
              </IconButton>
            )}
            <IconButton id="settings-button" label="Settings" active={settingsOpen} onClick={() => setSettingsOpen(true)}>
              <Settings size={16} />
            </IconButton>
            <AboutButton logo={<Logo />} />
            <span className="mx-2 h-5 w-px bg-line-strong" />
            <img src={session.user.avatar_url} alt="" className="h-6 w-6 rounded-full border border-line-strong bg-raised" />
            <span className="mr-1 text-xs font-medium text-soft">{session.user.login}</span>
            <IconButton label="Log out" onClick={logout}><LogOut size={15} /></IconButton>
          </>
        }
        bottom={<TerminalPanel height={terminal.size} onResizeStart={terminal.onResizeStart} />}
      >
        {/* Repositories only affect the PR list and dashboard */}
        {view !== 'knowledge' && (
          <Sidebar collapsed={sidebarCollapsed} onToggleCollapse={() => setSidebarCollapsed(c => !c)} />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {view === 'prs' && <PRTable onRowClick={handleRowClick} />}
          {view === 'dashboard' && <Dashboard />}
          {view === 'knowledge' && <KnowledgeView />}
        </div>
        {detailsOpen && view === 'prs' && (
          <DetailsPanel width={details.size} onClose={handleDetailsClose} onResizeStart={details.onResizeStart} />
        )}
      </AppShell>
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </>
  );
};
export default App;
