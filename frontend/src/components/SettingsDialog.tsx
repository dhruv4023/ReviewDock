import React, { useState, useEffect, useCallback } from 'react';
import { useAppStore } from '../stores/appStore';
import { DEFAULT_REVIEW_TEMPLATE, TEMPLATE_PLACEHOLDERS } from '../reviewTemplate';
import { Bot, Check, Plus, RotateCcw, Save, Settings, SlidersHorizontal, X } from 'lucide-react';
import { Button, Dialog, Field, IconButton, Input, Notice, Select, SwitchRow, TabItem, Tabs } from '@core/ui';

const DEFAULT_TEMPLATE = DEFAULT_REVIEW_TEMPLATE;

interface SettingsDialogProps {
  onClose: () => void;
}

type Tab = 'general' | 'template';

const TABS: TabItem<Tab>[] = [
  { id: 'template', label: 'AI review template', icon: <Bot size={14} /> },
  { id: 'general', label: 'General', icon: <SlidersHorizontal size={14} /> },
];

const pad = (n: number) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 12 }, (_, i) => pad(i + 1));
const MINUTES = Array.from({ length: 60 }, (_, i) => pad(i));
const options = (values: string[]) => values.map(v => <option key={v} value={v}>{v}</option>);

export const SettingsDialog: React.FC<SettingsDialogProps> = ({ onClose }) => {
  const { settings, setSettings, reviewTemplate, saveReviewTemplate } = useAppStore();

  const [activeTab, setActiveTab] = useState<Tab>('template');

  // General settings state
  const [concurrency, setConcurrency] = useState<number>(settings?.concurrency_limit ?? 3);
  const [amendTimestamp, setAmendTimestamp] = useState<boolean>(settings?.amend_commit_timestamp ?? true);
  const [forcePush, setForcePush] = useState<boolean>(settings?.force_push_after_rebase ?? false);
  const [cronEnabled, setCronEnabled] = useState<boolean>(settings?.cron_enabled ?? false);
  const [cronTimes, setCronTimes] = useState<string[]>(settings?.cron_times ?? []);
  const [cronIncludeDrafts, setCronIncludeDrafts] = useState<boolean>(settings?.cron_include_drafts ?? false);
  const [cronMinBehind, setCronMinBehind] = useState<number>(settings?.cron_min_behind || 100);

  // Time picker dropdown state
  const [newHour, setNewHour] = useState<string>('09');
  const [newMinute, setNewMinute] = useState<string>('00');
  const [newPeriod, setNewPeriod] = useState<string>('AM');

  // Template state
  const [template, setTemplate] = useState<string>('');
  const [templateSaved, setTemplateSaved] = useState(false);
  const [templateError, setTemplateError] = useState<string | null>(null);

  // General settings saved state
  const [generalSaved, setGeneralSaved] = useState(false);

  // Initialise template from store when dialog opens
  useEffect(() => {
    setTemplate(reviewTemplate || DEFAULT_TEMPLATE);
  }, [reviewTemplate]);

  // Reset form if settings change from outside
  useEffect(() => {
    if (settings) {
      setConcurrency(settings.concurrency_limit);
      setAmendTimestamp(settings.amend_commit_timestamp);
      setForcePush(settings.force_push_after_rebase);
      setCronEnabled(settings.cron_enabled ?? false);
      setCronTimes(settings.cron_times ?? []);
      setCronIncludeDrafts(settings.cron_include_drafts ?? false);
      setCronMinBehind(settings.cron_min_behind || 100);
    }
  }, [settings]);

  const handleAddCronTime = useCallback(() => {
    const formatted = `${newHour}:${newMinute} ${newPeriod}`;
    if (!cronTimes.includes(formatted)) {
      setCronTimes([...cronTimes, formatted]);
    }
  }, [newHour, newMinute, newPeriod, cronTimes]);

  const handleRemoveCronTime = useCallback((timeToRemove: string) => {
    setCronTimes(cronTimes.filter(t => t !== timeToRemove));
  }, [cronTimes]);

  const handleSaveGeneral = useCallback(async () => {
    if (!settings) return;
    const updated = {
      ...settings,
      concurrency_limit: concurrency,
      amend_commit_timestamp: amendTimestamp,
      force_push_after_rebase: forcePush,
      cron_enabled: cronEnabled,
      cron_times: cronTimes,
      cron_include_drafts: cronIncludeDrafts,
      cron_min_behind: Math.max(1, Math.round(cronMinBehind) || 100),
    };
    await setSettings(updated);
    setGeneralSaved(true);
    setTimeout(() => setGeneralSaved(false), 2000);
  }, [settings, concurrency, amendTimestamp, forcePush, cronEnabled, cronTimes, cronIncludeDrafts, cronMinBehind, setSettings]);

  const handleSaveTemplate = useCallback(async () => {
    setTemplateError(null);
    try {
      await saveReviewTemplate(template);
      setTemplateSaved(true);
      setTimeout(() => setTemplateSaved(false), 2000);
    } catch {
      setTemplateError('Failed to save template. Please try again.');
    }
  }, [template, saveReviewTemplate]);

  const handleResetTemplate = useCallback(() => {
    setTemplate(DEFAULT_TEMPLATE);
  }, []);

  const saved = activeTab === 'template' ? templateSaved : generalSaved;

  return (
    <Dialog
      title="Settings"
      icon={<Settings size={16} />}
      onClose={onClose}
      size="lg"
      bodyClassName=""
      footer={
        <>
          {activeTab === 'template' && (
            <Button variant="ghost" className="mr-auto" icon={<RotateCcw size={13} />} onClick={handleResetTemplate}>Reset to default</Button>
          )}
          <Button
            variant={saved ? 'success' : 'primary'}
            icon={saved ? <Check size={13} /> : <Save size={13} />}
            onClick={activeTab === 'template' ? handleSaveTemplate : handleSaveGeneral}
          >
            {saved ? 'Saved' : activeTab === 'template' ? 'Save template' : 'Save settings'}
          </Button>
        </>
      }
    >
      <Tabs items={TABS} value={activeTab} onChange={setActiveTab} className="sticky top-0 z-10 border-b border-line bg-surface px-3" />

      {activeTab === 'template' ? (
        <div className="space-y-4 p-5">
          <p className="text-xs leading-relaxed text-muted">
            The prompt you get from <span className="text-fg">Copy AI review prompt</span> on a PR. These placeholders are filled in for you:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {TEMPLATE_PLACEHOLDERS.map(ph => (
              <code key={ph} className="select-all rounded border border-line-strong/70 bg-raised px-2 py-0.5 font-mono text-[11px] text-accent">{ph}</code>
            ))}
          </div>
          <textarea
            id="review-template-textarea"
            aria-label="Review prompt template"
            value={template}
            onChange={e => setTemplate(e.target.value)}
            className="field h-80 w-full resize-none !p-3 font-mono leading-relaxed"
            placeholder={DEFAULT_TEMPLATE}
            spellCheck={false}
          />
          {templateError && <Notice>{templateError}</Notice>}
        </div>
      ) : (
        <div className="space-y-6 p-5">
          <Field label="Parallel rebases" hint="How many rebase jobs run at the same time." className="items-start">
            <Input type="number" min={1} max={20} value={concurrency} onChange={e => setConcurrency(Number(e.target.value))} className="w-24" />
          </Field>
          <SwitchRow
            id="amend-timestamp-toggle"
            label="Amend commit timestamp"
            description="Update the commit timestamp when rebasing."
            checked={amendTimestamp}
            onChange={setAmendTimestamp}
          />
          <SwitchRow
            id="force-push-toggle"
            label="Force-push after rebase"
            description="Push the branch after a successful manual rebase."
            checked={forcePush}
            onChange={setForcePush}
          />
          <SwitchRow
            id="cron-enabled-toggle"
            label="Scheduled rebase and push"
            description="Rebase and force-push tracked open branches at the times below, while Review Dock is running."
            checked={cronEnabled}
            onChange={setCronEnabled}
          />

          {cronEnabled && (
            <div className="space-y-5 rounded-lg border border-line bg-canvas p-4">
              <Field
                label="Rebase when behind by more than"
                hint="A branch is included if one of its PRs is missing more commits than this from its base. All PRs on that branch are then done together. The PR list marks them as Needs rebase."
              >
                <span className="flex items-center gap-2 text-xs text-muted">
                  <Input type="number" min={1} value={cronMinBehind} onChange={e => setCronMinBehind(Number(e.target.value))} className="w-24" /> commits
                </span>
              </Field>
              <SwitchRow
                id="cron-include-drafts-toggle"
                label="Include draft PRs"
                description="Drafts on those branches are rebased and force-pushed too."
                checked={cronIncludeDrafts}
                onChange={setCronIncludeDrafts}
              />
              <div className="space-y-2.5">
                <span className="text-xs font-medium text-soft">Times</span>
                <div className="flex flex-wrap items-center gap-2">
                  {cronTimes.length === 0 && <span className="text-xs text-subtle">No times yet, so nothing runs.</span>}
                  {cronTimes.map(time => (
                    <span key={time} className="inline-flex items-center gap-1 rounded-md border border-line-strong/70 bg-raised pl-2.5 font-mono text-xs text-fg">
                      {time}
                      <IconButton label={`Remove ${time}`} onClick={() => handleRemoveCronTime(time)}><X size={12} /></IconButton>
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <Select value={newHour} onChange={setNewHour} aria-label="Hour">{options(HOURS)}</Select>
                  <span className="text-subtle">:</span>
                  <Select value={newMinute} onChange={setNewMinute} aria-label="Minute">{options(MINUTES)}</Select>
                  <Select value={newPeriod} onChange={setNewPeriod} aria-label="AM or PM">{options(['AM', 'PM'])}</Select>
                  <Button icon={<Plus size={13} />} onClick={handleAddCronTime}>Add time</Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
};
