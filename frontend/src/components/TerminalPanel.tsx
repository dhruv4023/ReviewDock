import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { Trash2, Terminal as TermIcon, ChevronDown, ChevronUp, Copy, Check } from 'lucide-react';
import { IconButton, ResizeHandle } from '@core/ui';
import '@xterm/xterm/css/xterm.css';

interface TerminalPanelProps {
  height: number;
  onResizeStart: (e: React.MouseEvent) => void;
}

export const TerminalPanel: React.FC<TerminalPanelProps> = ({ height, onResizeStart }) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermInstance = useRef<Terminal | null>(null);
  const fitAddonInstance = useRef<FitAddon | null>(null);
  // Starts collapsed (remembered across restarts) so the PR list gets the
  // space; the latest line is previewed in the title bar, and the panel opens
  // by itself when an error is logged.
  const [collapsed, setCollapsedState] = useState<boolean>(() => {
    try { return (localStorage.getItem('layout:terminalCollapsed') ?? 'true') === 'true'; } catch { return true; }
  });
  const setCollapsed = (v: boolean | ((c: boolean) => boolean)) => {
    setCollapsedState(prev => {
      const next = typeof v === 'function' ? v(prev) : v;
      try { localStorage.setItem('layout:terminalCollapsed', String(next)); } catch { /* ignore */ }
      if (!next) setUnseen(false);
      return next;
    });
  };
  const [lastLine, setLastLine] = useState('');
  const [unseen, setUnseen] = useState(false);
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;
  const [copiedLogs, setCopiedLogs] = useState(false);

  // Store clean text logs (stripped of ANSI escape codes) for Clipboard copy
  const logHistoryRef = useRef<string>('[SYSTEM] Review Dock activity log.\r\n');

  useEffect(() => {
    if (!terminalRef.current) return;

    const term = new Terminal({
      theme: {
        background: '#05080d',
        foreground: '#b9c5d6',
        cursor: '#5ce1f2',
        selectionBackground: '#5ce1f24d',
        black: '#151d2a',
        red: '#ff7a88',
        green: '#4ade9c',
        yellow: '#ffb84d',
        blue: '#7db2ff',
        magenta: '#b09aff',
        cyan: '#5ce1f2',
        white: '#e6edf6',
      },
      cursorBlink: false,
      fontSize: 11,
      fontFamily: '"Geist Mono Variable", monospace',
      convertEol: true,
      rows: 10,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(terminalRef.current);

    setTimeout(() => {
      try { fitAddon.fit(); } catch (_) {}
    }, 50);

    term.write('\u001b[36m[SYSTEM] Review Dock activity log.\u001b[0m\r\n');
    xtermInstance.current = term;
    fitAddonInstance.current = fitAddon;

    // Listen to copy shortcut key in terminal
    term.onKey((e) => {
      const isCopy = (e.key === '\u0003' || (e.domEvent.ctrlKey && e.domEvent.key === 'c') || (e.domEvent.metaKey && e.domEvent.key === 'c'));
      if (isCopy && term.hasSelection()) {
        const text = term.getSelection();
        navigator.clipboard.writeText(text);
      }
    });

    const logListener = (msg: string) => {
      term.write(msg);
      // Strip ANSI escape codes
      const clean = msg.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');
      logHistoryRef.current += clean;
      const line = clean.split(/\r?\n/).map(l => l.trim()).filter(Boolean).pop();
      if (line) setLastLine(line);
      if (collapsedRef.current) {
        setUnseen(true);
        // Errors are printed in red (31): show them without being asked.
        if (/\x1B\[31m/.test(msg)) setCollapsed(false);
      }
    };
    if (window.runtime) window.runtime.EventsOn('terminal:log', logListener);

    const handleResize = () => {
      try { fitAddon.fit(); } catch (_) {}
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (window.runtime) window.runtime.EventsOff('terminal:log');
      term.dispose();
    };
  }, []);

  // Refit xterm whenever height changes or panel is expanded
  useEffect(() => {
    if (collapsed) return;
    const t = setTimeout(() => {
      try { fitAddonInstance.current?.fit(); } catch (_) {}
    }, 30);
    return () => clearTimeout(t);
  }, [collapsed, height]);

  const handleClear = () => {
    if (xtermInstance.current) {
      xtermInstance.current.clear();
      xtermInstance.current.write('\u001b[36m[SYSTEM] Terminal logs cleared.\u001b[0m\r\n');
      logHistoryRef.current = '[SYSTEM] Terminal logs cleared.\r\n';
    }
  };

  const handleCopyLogs = () => {
    if (xtermInstance.current && xtermInstance.current.hasSelection()) {
      navigator.clipboard.writeText(xtermInstance.current.getSelection());
    } else {
      navigator.clipboard.writeText(logHistoryRef.current);
    }
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 1500);
  };

  const toggleLabel = collapsed ? 'Show the activity log' : 'Hide the activity log';

  return (
    <div className="relative flex shrink-0 flex-col overflow-hidden border-t border-line bg-void" style={{ height: collapsed ? 34 : height }}>
      {!collapsed && <ResizeHandle axis="y" onMouseDown={onResizeStart} />}

      <div className="flex h-[33px] shrink-0 items-center justify-between gap-3 border-b border-line bg-surface pl-4 pr-3">
        <button
          type="button"
          onClick={() => setCollapsed(c => !c)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs text-muted hover:text-fg"
          title={toggleLabel}
          aria-expanded={!collapsed}
        >
          <TermIcon size={13} className="shrink-0" />
          <span className="shrink-0 font-medium">Activity log</span>
          {unseen && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent shadow-glow" title="New output" />}
          {collapsed && lastLine && <span className="truncate font-mono text-[11px] text-subtle">{lastLine}</span>}
        </button>
        <div className="flex items-center">
          <IconButton label="Copy the selection, or the whole log" onClick={handleCopyLogs}>
            {copiedLogs ? <Check size={13} className="text-ok" /> : <Copy size={13} />}
          </IconButton>
          <IconButton label="Clear the log" onClick={handleClear}><Trash2 size={13} /></IconButton>
          <IconButton label={toggleLabel} onClick={() => setCollapsed(c => !c)}>
            {collapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </IconButton>
        </div>
      </div>

      <div ref={terminalRef} className="min-h-0 flex-1 overflow-hidden px-3 py-2" />
    </div>
  );
};
export default TerminalPanel;
