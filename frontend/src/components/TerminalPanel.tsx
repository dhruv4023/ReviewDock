import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { Trash2, Terminal as TermIcon, ChevronDown, ChevronUp, Copy, Check } from 'lucide-react';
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
  const logHistoryRef = useRef<string>('[SYSTEM] Pull Request Rebase Manager live terminal session initialized.\r\n');

  useEffect(() => {
    if (!terminalRef.current) return;

    const term = new Terminal({
      theme: {
        background: '#0b0e14',
        foreground: '#f8f8f2',
        cursor: '#f8f8f0',
        black: '#000000',
        red: '#ff5555',
        green: '#50fa7b',
        yellow: '#f1fa8c',
        blue: '#bd93f9',
        magenta: '#ff79c6',
        cyan: '#8be9fd',
        white: '#bfbfbf',
      },
      cursorBlink: false,
      fontSize: 11,
      fontFamily: 'Menlo, Monaco, Consolas, "Courier New", monospace',
      convertEol: true,
      rows: 10,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(terminalRef.current);

    setTimeout(() => {
      try { fitAddon.fit(); } catch (_) {}
    }, 50);

    term.write('\u001b[36m[SYSTEM] Pull Request Rebase Manager live terminal session initialized.\u001b[0m\r\n');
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

  return (
    <div
      className="bg-[#0b0e14] border-t border-zinc-800 flex flex-col overflow-hidden relative"
      style={{ height: collapsed ? 32 : height }}
    >
      {/* Drag-resize handle on top edge — only when expanded */}
      {!collapsed && (
        <div
          onMouseDown={onResizeStart}
          className="absolute top-0 left-0 w-full h-1 cursor-row-resize hover:bg-blue-600/40 transition z-10 group"
          title="Drag to resize terminal"
        >
          <div className="absolute top-0 left-1/2 -translate-y-1/2 h-1 w-12 rounded-full bg-zinc-700 group-hover:bg-blue-500 transition opacity-0 group-hover:opacity-100" />
        </div>
      )}

      {/* Title bar */}
      <div className="h-8 shrink-0 px-4 border-b border-zinc-800 bg-[#161b22] flex items-center justify-between gap-3 select-none">
        <button
          onClick={() => setCollapsed(c => !c)}
          className="flex items-center gap-2 min-w-0 flex-1 text-left text-zinc-400 hover:text-zinc-200"
          title={collapsed ? 'Show the activity log' : 'Hide the activity log'}
        >
          <TermIcon size={13} className="shrink-0" />
          <span className="text-xs font-semibold uppercase tracking-wider shrink-0">Activity log</span>
          {unseen && <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" title="New output" />}
          {collapsed && lastLine && <span className="text-[11px] font-mono text-zinc-500 truncate normal-case">{lastLine}</span>}
        </button>
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleCopyLogs}
            className="text-zinc-500 hover:text-zinc-300 transition p-1 hover:bg-zinc-800 rounded flex items-center gap-1 text-[11px]"
            title="Copy Logs (Copies selection, or all logs if none selected)"
          >
            {copiedLogs ? <Check size={13} className="text-green-500" /> : <Copy size={13} />}
          </button>
          <button
            onClick={handleClear}
            className="text-zinc-500 hover:text-zinc-300 transition p-1 hover:bg-zinc-800 rounded"
            title="Clear Terminal Output"
          >
            <Trash2 size={13} />
          </button>
          <button
            onClick={() => setCollapsed(c => !c)}
            className="text-zinc-500 hover:text-zinc-300 transition p-1 hover:bg-zinc-800 rounded"
            title={collapsed ? 'Show the activity log' : 'Hide the activity log'}
          >
            {collapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
      </div>

      {/* Xterm viewport */}
      <div ref={terminalRef} className="flex-1 p-2 overflow-hidden bg-[#0b0e14]" />
    </div>
  );
};
export default TerminalPanel;

