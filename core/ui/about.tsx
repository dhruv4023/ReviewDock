import { useEffect, useState } from 'react';
import { ArrowRight, Box, CheckCircle2, Download, Github, Info, Loader2, RefreshCw, RotateCw } from 'lucide-react';
import { AppInfo, UpdateInfo, coreService, onEvent, openURL } from './bridge';
import { Button, IconButton } from './button';
import { Progress } from './charts';
import { Dialog } from './dialog';
import { Notice } from './surface';

/** Icon with a dot when a new release is out; opens the About and update dialog. Use it once per app. */
export function AboutButton({ logo }: { logo?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [app, setApp] = useState<AppInfo | null>(null);
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [percent, setPercent] = useState<number | null>(null); // null = not downloading

  // Subscribed here rather than in the dialog, so the dot also appears while it is closed.
  useEffect(() => {
    const offUpdate = onEvent<UpdateInfo>('core:update', info => {
      setUpdate(info);
      setPercent(null);
    });
    const offProgress = onEvent<{ percent: number }>('core:update-progress', p => setPercent(p.percent));
    coreService()?.AppInfo().then(setApp).catch(() => {});
    coreService()?.UpdateInfo().then(setUpdate).catch(() => {});
    return () => { offUpdate(); offProgress(); };
  }, []);

  const pending = update?.state === 'update_available' || update?.state === 'installed';
  const label = update?.state === 'installed'
    ? 'About – restart to finish the update'
    : pending ? `About – version ${update?.latestVersion} is available` : 'About';

  return (
    <>
      <IconButton id="about-button" label={label} active={open} dot={pending} onClick={() => setOpen(true)}><Info size={16} /></IconButton>
      {open && <AboutDialog logo={logo} app={app} update={update} percent={percent} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Release notes as written on GitHub: headings, bullets and paragraphs, without the raw Markdown marks. */
function ReleaseNotes({ text }: { text: string }) {
  const plain = (line: string) => line.replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/ in https:\/\/\S+\/pull\/(\d+)/g, ' (#$1)');
  return (
    <div className="max-h-44 select-text space-y-1.5 overflow-y-auto break-words text-xs leading-relaxed text-muted">
      {text.split(/\r?\n/).filter(l => l.trim()).map((l, i) => {
        const heading = l.match(/^#+\s+(.*)/);
        if (heading) return <p key={i} className="pt-1 font-medium text-soft first:pt-0">{plain(heading[1])}</p>;
        const bullet = l.match(/^\s*[-*]\s+(.*)/);
        if (bullet) return <p key={i} className="relative pl-3.5 before:absolute before:left-0.5 before:top-[7px] before:h-1 before:w-1 before:rounded-full before:bg-accent">{plain(bullet[1])}</p>;
        return <p key={i}>{plain(l)}</p>;
      })}
    </div>
  );
}

function AboutDialog({ logo, app, update, percent, onClose }: {
  logo?: React.ReactNode; app: AppInfo | null; update: UpdateInfo | null; percent: number | null; onClose: () => void;
}) {
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');

  const check = async () => {
    setChecking(true);
    setError('');
    try {
      await coreService()?.CheckForUpdate(); // the result arrives as an event
      setChecked(true);
    } catch (e) {
      setError(String(e));
    } finally {
      setChecking(false);
    }
  };

  const install = () => {
    setError('');
    coreService()?.InstallUpdate();
  };

  const state = update?.state;
  const latest = update?.latestVersion;
  const working = percent !== null || state === 'installing';
  const message = working ? '' : error || update?.error;
  const hasUpdate = working || state === 'update_available' || state === 'installed';

  return (
    <Dialog title={`About ${app?.name ?? ''}`} bare onClose={onClose} bodyClassName="">
      <div className="relative overflow-hidden px-6 pb-6 pt-9 text-center">
        <div className="grid-field pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute left-1/2 top-0 h-44 w-72 -translate-x-1/2 rounded-full bg-accent/15 blur-3xl" />
        <div className="relative">
          <div className="mx-auto flex h-[72px] w-[72px] items-center justify-center rounded-2xl border border-accent/30 bg-canvas text-accent shadow-glow [&>svg]:h-9 [&>svg]:w-9">
            {logo ?? <Box strokeWidth={1.6} />}
          </div>
          <h2 className="mt-5 text-xl font-semibold tracking-tight text-fg">{app?.name}</h2>
          <p className="mx-auto mt-1 max-w-xs text-[13px] leading-relaxed text-muted">{app?.description}</p>
          <span className="mt-3.5 inline-block rounded-full border border-line-strong/70 bg-canvas px-3 py-0.5 font-mono text-xs text-soft">
            {app?.version === 'dev' ? 'development build' : `v${app?.version ?? ''}`}
          </span>
        </div>
      </div>

      {(hasUpdate || message) && (
        <div className="space-y-4 border-t border-line px-6 py-5">
          {percent !== null ? (
            <div className="space-y-2.5">
              <p className="flex justify-between text-[13px] text-soft">Downloading v{latest}<span className="font-mono text-fg">{percent}%</span></p>
              <Progress percent={percent} />
            </div>
          ) : state === 'installing' ? (
            <p className="flex items-center gap-2.5 text-[13px] text-soft"><Loader2 size={15} className="animate-spin text-accent" /> Installing v{latest}. Confirm the password prompt.</p>
          ) : state === 'installed' ? (
            <>
              <p className="flex items-center gap-2.5 text-[13px] text-soft"><CheckCircle2 size={16} className="text-ok" /> v{latest} is installed. Restart to use it.</p>
              <Button variant="primary" size="lg" className="w-full" icon={<RotateCw size={15} />} onClick={install}>Restart now</Button>
            </>
          ) : state === 'update_available' && (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-fg">Update available</h3>
                <span className="flex items-center gap-1.5 font-mono text-xs text-subtle">
                  {update?.currentVersion} <ArrowRight size={12} /> <span className="text-accent">{latest}</span>
                </span>
              </div>
              {update?.notes && <ReleaseNotes text={update.notes} />}
              <Button variant="primary" size="lg" className="w-full" icon={<Download size={15} />} onClick={install}>Update to v{latest}</Button>
            </>
          )}
          {message && <Notice>{message}</Notice>}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-line bg-canvas/40 px-4 py-2.5">
        <Button variant="ghost" size="sm" icon={<Github size={14} />} disabled={!app} onClick={() => app && openURL(app.url)}>GitHub</Button>
        {!hasUpdate && (checked && !message
          ? <span className="flex h-7 items-center gap-1.5 px-2.5 text-xs text-soft"><CheckCircle2 size={14} className="text-ok" /> Up to date</span>
          : <Button size="sm" busy={checking} icon={<RefreshCw size={13} />} onClick={check}>{checking ? 'Checking…' : 'Check for updates'}</Button>)}
      </div>
    </Dialog>
  );
}
