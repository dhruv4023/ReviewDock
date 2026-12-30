import React, { useEffect, useState } from 'react';
import { ExternalLink, Github, Loader2 } from 'lucide-react';
import { Button, CopyButton, Notice, openURL } from '@core/ui';
import { useAppStore } from '../stores/appStore';
import { Logo } from './Logo';

export const LoginScreen: React.FC = () => {
  const { login, oauthError, deviceCode, deviceUrl } = useAppStore();
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    if (oauthError) setIsLoggingIn(false);
  }, [oauthError]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    await login();
  };

  const url = deviceUrl || 'https://github.com/login/device';

  return (
    <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-canvas">
      <div className="grid-field pointer-events-none absolute inset-0" />
      <div className="panel relative w-full max-w-sm animate-rise p-8 shadow-pop">
        <Logo size={36} />
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">Review Dock</h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
          Rebase your pull requests across repositories and learn from your reviews.
        </p>

        <div className="mt-7">
          {!isLoggingIn ? (
            <div className="space-y-3">
              {oauthError && <Notice>{oauthError}</Notice>}
              <Button variant="primary" size="lg" className="w-full" icon={<Github size={16} />} onClick={handleLogin}>
                Sign in with GitHub CLI
              </Button>
              <p className="text-xs leading-relaxed text-subtle">
                Uses <code className="font-mono text-soft">gh auth login</code> with a one-time code. No browser is opened automatically.
              </p>
            </div>
          ) : deviceCode ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-accent/30 bg-accent/5 px-4 py-3">
                <span className="eyebrow">One-time code</span>
                <div className="mt-1 flex items-center justify-between">
                  <span className="select-all font-mono text-2xl font-medium tracking-[.14em] text-accent">{deviceCode}</span>
                  <CopyButton text={deviceCode} label="Copy code" />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-muted">Copy the code, open the page below and paste it there to authorize Review Dock.</p>
              <Button className="w-full" icon={<ExternalLink size={13} />} onClick={() => openURL(url)}>
                {url.replace('https://', '')}
              </Button>
              <p className="flex items-center gap-2 text-xs text-subtle">
                <Loader2 size={13} className="animate-spin text-accent" /> Waiting for your confirmation on GitHub…
              </p>
            </div>
          ) : (
            <p className="flex items-center gap-2 text-xs text-muted">
              <Loader2 size={14} className="animate-spin text-accent" /> Requesting a one-time code…
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
