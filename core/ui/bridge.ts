// Access to the Wails runtime and to core.Service (core/service.go). Falls back
// to browser APIs, so the UI also works in a plain browser during development.

export interface AppInfo {
  name: string;
  description: string;
  version: string;
  url: string;
}

export interface UpdateInfo {
  state: 'idle' | 'update_available' | 'failed' | 'installed' | 'checking' | 'downloading' | 'installing';
  currentVersion: string;
  latestVersion: string;
  notes: string;
  error?: string;
}

interface CoreService {
  AppInfo(): Promise<AppInfo>;
  UpdateInfo(): Promise<UpdateInfo>;
  CheckForUpdate(): Promise<UpdateInfo>;
  InstallUpdate(): Promise<void>;
}

interface Runtime {
  EventsOn(name: string, callback: (...args: any[]) => void): void;
  EventsOff(name: string): void;
  BrowserOpenURL(url: string): void;
  ClipboardSetText(text: string): Promise<boolean>;
}

const host = window as unknown as { go?: { core?: { Service: CoreService } }; runtime?: Runtime };

export const coreService = (): CoreService | undefined => host.go?.core?.Service;

/** Subscribes to an event. Wails removes all listeners of a name at once, so use one subscriber per event. */
export function onEvent<T>(name: string, callback: (payload: T) => void): () => void {
  host.runtime?.EventsOn(name, callback);
  return () => host.runtime?.EventsOff(name);
}

export function openURL(url: string) {
  if (!url) return;
  if (host.runtime?.BrowserOpenURL) host.runtime.BrowserOpenURL(url);
  else window.open(url, '_blank', 'noopener');
}

export function copyText(text: string) {
  if (host.runtime?.ClipboardSetText) host.runtime.ClipboardSetText(text);
  else navigator.clipboard?.writeText(text);
}
