import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, Info, RefreshCw, RotateCw, X } from 'lucide-react';
import type { AppInfo, UpdateInfo } from '../stores/appStore';

/** Header icon with a dot when a new release is out; opens the About dialog. */
export const AboutButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [app, setApp] = useState<AppInfo | null>(null);
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [percent, setPercent] = useState<number | null>(null); // null = not downloading

  // Subscribed here rather than in the dialog, so the dot also appears while it is closed.
  useEffect(() => {
    if (!window.runtime || !window.go?.core) return;
    const service = window.go.core.Service;
    window.runtime.EventsOn('core:update', (info: UpdateInfo) => {
      setUpdate(info);
      setPercent(null);
    });
    window.runtime.EventsOn('core:update-progress', (p: { percent: number }) => setPercent(p.percent));
    service.AppInfo().then(setApp).catch(() => {});
    service.UpdateInfo().then(setUpdate).catch(() => {});
    return () => {
      window.runtime.EventsOff('core:update');
      window.runtime.EventsOff('core:update-progress');
    };
  }, []);

  const pending = update?.state === 'update_available' || update?.state === 'installed';
  const title = update?.state === 'installed'
    ? 'About – restart to finish the update'
    : pending ? `About – version ${update?.latestVersion} is available` : 'About';

  return (
    <>
      <button
        id="about-button"
        onClick={() => setOpen(true)}
        className={`relative p-1.5 rounded transition ${open ? 'bg-zinc-700 text-blue-400' : 'hover:bg-zinc-800 text-zinc-500 hover:text-gray-300'}`}
        title={title}
        aria-label={title}
      >
        <Info size={15} />
        {pending && (
          <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-[#161b22]" />
        )}
      </button>
      {open && <AboutDialog app={app} update={update} percent={percent} onClose={() => setOpen(false)} />}
    </>
  );
};

interface AboutDialogProps {
  app: AppInfo | null;
  update: UpdateInfo | null;
  percent: number | null;
  onClose: () => void;
}

const AboutDialog: React.FC<AboutDialogProps> = ({ app, update, percent, onClose }) => {
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const check = async () => {
    setChecking(true);
    setError('');
    try {
      await window.go.core.Service.CheckForUpdate(); // the result arrives as an event
      setChecked(true);
    } catch (e) {
      setError(String(e));
    } finally {
      setChecking(false);
    }
  };

  const install = () => {
    setError('');
    window.go.core.Service.InstallUpdate();
  };

  const state = update?.state;
  const downloading = percent !== null;
  const installing = state === 'installing';
  const available = state === 'update_available';
  const message = error || update?.error;

  const primary = 'flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded transition';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div role="dialog" aria-label="About" className="bg-[#161b22] border border-zinc-800 rounded-xl w-full max-w-md shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800 bg-[#0d1117]/40">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-zinc-800 rounded text-blue-400"><Info size={15} /></div>
            <h2 className="text-sm font-bold text-gray-100 tracking-tight">About</h2>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-zinc-800 text-zinc-500 hover:text-white rounded transition" title="Close">
            <X size={15} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-base font-bold text-gray-100">{app?.name}</span>
              <span className="text-xs text-zinc-400">
                {app?.version === 'dev' ? 'development build' : `version ${app?.version ?? ''}`}
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-1">{app?.description}</p>
            {app && (
              <button
                onClick={() => window.runtime.BrowserOpenURL(app.url)}
                className="flex items-center gap-1 mt-2 text-xs text-blue-400 hover:text-blue-300 transition"
              >
                <ExternalLink size={12} /> View on GitHub
              </button>
            )}
          </div>

          <div className="border border-zinc-800 rounded-lg p-3.5 bg-[#0d1117]/50 space-y-3">
            {downloading ? (
              <div>
                <p className="text-xs text-gray-200 mb-2">Downloading version {update?.latestVersion}… {percent}%</p>
                <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 transition-all" style={{ width: `${percent}%` }} />
                </div>
              </div>
            ) : installing ? (
              <p className="flex items-center gap-2 text-xs text-gray-200">
                <RefreshCw size={13} className="animate-spin" /> Installing… confirm the password prompt.
              </p>
            ) : state === 'installed' ? (
              <>
                <p className="text-xs text-gray-200">Version {update?.latestVersion} is installed. Restart to use it.</p>
                <button onClick={install} className={primary}><RotateCw size={13} /> Restart</button>
              </>
            ) : available ? (
              <>
                <p className="text-xs font-semibold text-gray-100">Version {update?.latestVersion} is available</p>
                {update?.notes && (
                  <p className="text-[11px] text-zinc-400 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">{update.notes}</p>
                )}
                <button onClick={install} className={primary}><Download size={13} /> Update now</button>
              </>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-xs text-zinc-400">
                  {checked && !message && <><CheckCircle2 size={13} className="text-green-500" /> You have the latest version</>}
                </span>
                <button
                  onClick={check}
                  disabled={checking}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-60 text-gray-200 text-xs font-medium rounded transition"
                >
                  <RefreshCw size={13} className={checking ? 'animate-spin' : ''} />
                  {checking ? 'Checking…' : 'Check for updates'}
                </button>
              </div>
            )}
            {message && !downloading && !installing && (
              <p className="text-[11px] text-red-400 break-words">{message}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
