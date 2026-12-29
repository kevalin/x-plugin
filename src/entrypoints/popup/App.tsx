import { useEffect, useId, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { getMessages, resolveLocale, type LanguagePreference } from '@/lib/i18n';
import { formatCompactNumber } from '@/lib/metrics';
import {
  OBSIDIAN_BASE_YAML,
  OBSIDIAN_CLIPPER_TEMPLATE_JSON,
} from '@/lib/obsidian-template';
import { settingsStorage, statsStorage, type SessionStats } from '@/lib/storage';
import { DEFAULT_SETTINGS, type ScoringMode, type UserSettings } from '@/lib/types';

const GITHUB_REPO_URL = 'https://github.com/kevalin/x-plugin';

function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" className={className}>
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

interface SwitchRowProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

function SwitchRow({ label, checked, disabled = false, onChange }: SwitchRowProps) {
  const id = useId();
  return (
    <div
      className={`flex items-center justify-between h-8 transition-colors ${
        disabled ? 'opacity-40' : ''
      }`}
    >
      <label
        htmlFor={id}
        className={`text-[13px] leading-[18px] text-[var(--xm-fg-primary)] select-none ${
          disabled ? 'cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        {label}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        style={
          checked
            ? { backgroundColor: 'var(--xm-accent)', borderColor: 'var(--xm-accent)' }
            : { backgroundColor: 'var(--xm-switch-off)', borderColor: 'var(--xm-switch-off-border)' }
        }
        className={`relative inline-flex h-[18px] w-[32px] shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[#1d9bf0] focus-visible:outline-offset-2 active:scale-[0.97] ${
          disabled ? 'cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <span
          className={`inline-block size-3 rounded-full bg-white shadow-xs transition-transform duration-150 ${
            checked ? 'translate-x-[15px]' : 'translate-x-[2px]'
          }`}
        />
      </button>
    </div>
  );
}

export default function App() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [stats, setStats] = useState<SessionStats>({ tweetsCaptured: 0, lastUpdated: 0 });
  const [copiedTarget, setCopiedTarget] = useState<'clipper' | 'base' | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [s, st] = await Promise.all([
        settingsStorage.getValue().catch(() => DEFAULT_SETTINGS),
        statsStorage.getValue().catch(() => ({ tweetsCaptured: 0, lastUpdated: 0 })),
      ]);
      if (!active) return;
      setSettings({ ...DEFAULT_SETTINGS, ...s });
      setStats(st);
    })();

    const unwatchSettings = settingsStorage.watch((next) => {
      if (next) setSettings({ ...DEFAULT_SETTINGS, ...next });
    });
    const unwatchStats = statsStorage.watch((next) => {
      if (next) setStats(next);
    });

    return () => {
      active = false;
      unwatchSettings();
      unwatchStats();
    };
  }, []);

  const locale = resolveLocale(settings.language);
  const t = getMessages(locale);

  const updateSetting = async <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
    const next = { ...settings, [key]: value };
    setSettings(next);
    await settingsStorage.setValue(next);
  };

  const copyText = async (target: 'clipper' | 'base', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((cur) => (cur === target ? null : cur));
      }, 1800);
    } catch {
      // Clipboard write may fail if popup loses focus
    }
  };

  const modeOptions: Array<{ value: ScoringMode; label: string }> = [
    { value: 'curated', label: t.popupModeCurated },
    { value: 'algorithm', label: t.popupModeAlgo },
  ];

  const langOptions: Array<{ value: LanguagePreference; label: string }> = [
    { value: 'auto', label: t.popupLangAuto },
    { value: 'zh', label: t.popupLangZh },
    { value: 'en', label: t.popupLangEn },
  ];

  return (
    <div className="bg-[var(--xm-bg-0)] text-[var(--xm-fg-primary)] flex flex-col">
      {/* Header — strong 16px left/right alignment axes */}
      <header className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--xm-border-subtle)]">
        <div>
          <div className="flex items-center gap-1.5">
            <h1 className="text-[14px] leading-[18px] font-semibold tracking-[-0.01em] text-[var(--xm-fg-primary)] m-0">
              x-plugin
            </h1>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer noopener"
              title={t.popupGithubTitle}
              aria-label={t.popupGithubTitle}
              className="inline-flex items-center justify-center size-5 rounded-[6px] text-[var(--xm-fg-tertiary)] hover:text-[var(--xm-fg-primary)] hover:bg-[var(--xm-bg-2-hover)] transition-colors focus-visible:outline-2 focus-visible:outline-[#1d9bf0] focus-visible:outline-offset-1"
            >
              <GitHubMark className="size-3.5" />
            </a>
          </div>
          <p className="text-[11px] leading-[15px] text-[var(--xm-fg-tertiary)] mt-0.5 m-0">
            {stats.tweetsCaptured > 0
              ? t.popupTweetsIndexed(formatCompactNumber(stats.tweetsCaptured, locale))
              : t.popupWaitingTimeline}
          </p>
        </div>

        <button
          type="button"
          data-active={settings.enabled ? 'true' : 'false'}
          onClick={() => void updateSetting('enabled', !settings.enabled)}
          title={settings.enabled ? t.popupDisableTitle : t.popupEnableTitle}
          className="xm-action-pill h-7 px-2.5 rounded-[8px] text-[12px] font-medium border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1d9bf0] focus-visible:outline-offset-2 active:scale-[0.97]"
        >
          {settings.enabled ? t.popupActive : t.popupPaused}
        </button>
      </header>

      {/* Main Content — 3 logical groups separated by whitespace (CRAP Proximity) */}
      <main className="px-4 py-4 flex flex-col gap-5">
        {/* Group 1: Timeline Display */}
        <section className="flex flex-col gap-1">
          <h2 className="text-[11px] leading-[15px] font-medium text-[var(--xm-fg-tertiary)] m-0 mb-1">
            {t.popupGroupTimeline}
          </h2>
          <SwitchRow
            label={t.popupViewsTitle}
            checked={settings.showViews}
            disabled={!settings.enabled}
            onChange={(v) => void updateSetting('showViews', v)}
          />
          <SwitchRow
            label={t.popupVelocityTitle}
            checked={settings.showVelocity}
            disabled={!settings.enabled}
            onChange={(v) => void updateSetting('showVelocity', v)}
          />
          <SwitchRow
            label={t.popupMutualTitle}
            checked={settings.showMutual}
            disabled={!settings.enabled}
            onChange={(v) => void updateSetting('showMutual', v)}
          />
          {settings.showMutual && (
            <div className="pl-3 ml-1 border-l border-[var(--xm-border-subtle)]">
              <SwitchRow
                label={t.popupShowFollowingOnlyTitle}
                checked={settings.showFollowingOnly}
                disabled={!settings.enabled}
                onChange={(v) => void updateSetting('showFollowingOnly', v)}
              />
            </div>
          )}
          <SwitchRow
            label={t.popupHovercardTitle}
            checked={settings.showHovercard}
            disabled={!settings.enabled}
            onChange={(v) => void updateSetting('showHovercard', v)}
          />
          <SwitchRow
            label={t.popupVideoDownloadTitle}
            checked={settings.showVideoDownload}
            disabled={!settings.enabled}
            onChange={(v) => void updateSetting('showVideoDownload', v)}
          />
        </section>

        {/* Group 2: Viral Score Model & Threshold */}
        <section className={`flex flex-col gap-2.5 ${!settings.enabled ? 'opacity-40' : ''}`}>
          <h2 className="text-[11px] leading-[15px] font-medium text-[var(--xm-fg-tertiary)] m-0">
            {t.popupGroupScoring}
          </h2>

          <SwitchRow
            label={t.popupViralTitle}
            checked={settings.showViral}
            disabled={!settings.enabled}
            onChange={(v) => void updateSetting('showViral', v)}
          />

          {settings.showViral && (
            <div className="flex flex-col gap-3 pt-0.5">
              {/* Model Switcher */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-[var(--xm-fg-secondary)]">
                    {t.popupScoringModeLabel}
                  </span>
                  <div
                    role="radiogroup"
                    aria-label={t.popupScoringModeLabel}
                    className="inline-flex items-center p-0.5 rounded-[8px] bg-[var(--xm-bg-2)] border border-[var(--xm-border-subtle)]"
                  >
                    {modeOptions.map((opt) => {
                      const active = settings.scoringMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          disabled={!settings.enabled}
                          onClick={() => void updateSetting('scoringMode', opt.value)}
                          className={`px-2.5 py-1 rounded-[6px] text-[11px] leading-[14px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1d9bf0] focus-visible:outline-offset-1 ${
                            active
                              ? 'xm-seg-active-accent'
                              : 'text-[var(--xm-fg-tertiary)] hover:text-[var(--xm-fg-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="text-[11px] leading-[15px] text-[var(--xm-fg-tertiary)] text-pretty m-0">
                  {settings.scoringMode === 'algorithm'
                    ? t.popupModeAlgoHint
                    : t.popupModeCuratedHint}
                </p>
              </div>

              {/* Threshold Slider */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[var(--xm-fg-secondary)]">{t.popupThresholdLabel}</span>
                  <span className="text-[12px] font-semibold text-[var(--xm-accent-text)]">
                    ≥ {settings.viralThreshold}
                  </span>
                </div>
                <input
                  type="range"
                  min={35}
                  max={85}
                  step={5}
                  disabled={!settings.enabled}
                  value={settings.viralThreshold}
                  onChange={(e) => void updateSetting('viralThreshold', Number(e.target.value))}
                  className="xm-slider"
                  aria-label={t.popupThresholdLabel}
                />
              </div>
            </div>
          )}
        </section>

        {/* Group 3: Preferences & Obsidian */}
        <section className="flex flex-col gap-2">
          <h2 className="text-[11px] leading-[15px] font-medium text-[var(--xm-fg-tertiary)] m-0">
            {t.popupGroupSystem}
          </h2>

          <SwitchRow
            label={t.popupMarkdownTitle}
            checked={settings.markdownComposer}
            disabled={!settings.enabled}
            onChange={(v) => void updateSetting('markdownComposer', v)}
          />

          <SwitchRow
            label={t.popupObsidianHooksTitle}
            checked={settings.obsidianHooks}
            disabled={!settings.enabled}
            onChange={(v) => void updateSetting('obsidianHooks', v)}
          />

          <div className="flex items-center justify-between h-8">
            <span className="text-[13px] text-[var(--xm-fg-primary)]">{t.popupLanguageLabel}</span>
            <div
              role="radiogroup"
              aria-label={t.popupLanguageLabel}
              className="inline-flex items-center p-0.5 rounded-[8px] bg-[var(--xm-bg-2)] border border-[var(--xm-border-subtle)]"
            >
              {langOptions.map((opt) => {
                const active = settings.language === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => void updateSetting('language', opt.value)}
                    className={`px-2 py-1 rounded-[6px] text-[11px] leading-[14px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1d9bf0] focus-visible:outline-offset-1 ${
                      active
                        ? 'xm-seg-active-neutral'
                        : 'text-[var(--xm-fg-tertiary)] hover:text-[var(--xm-fg-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Footer — Quiet Obsidian Template Actions */}
      <footer className="px-4 py-3 bg-[var(--xm-bg-1)] border-t border-[var(--xm-border-subtle)] flex flex-col gap-2">
        <span className="text-[11px] leading-[15px] font-medium text-[var(--xm-fg-tertiary)]">
          {t.popupObsidianSection}
        </span>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void copyText('clipper', OBSIDIAN_CLIPPER_TEMPLATE_JSON)}
            className="xm-secondary-btn flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-[8px] text-[12px] font-medium border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1d9bf0] focus-visible:outline-offset-2 active:scale-[0.97]"
          >
            {copiedTarget === 'clipper' ? (
              <>
                <Check className="size-3.5 text-[var(--xm-success)]" strokeWidth={1.75} />
                <span className="text-[var(--xm-success)]">{t.popupCopiedJson}</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 text-[var(--xm-fg-tertiary)]" strokeWidth={1.6} />
                <span>{t.popupCopyClipper}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void copyText('base', OBSIDIAN_BASE_YAML)}
            className="xm-secondary-btn flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-[8px] text-[12px] font-medium border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1d9bf0] focus-visible:outline-offset-2 active:scale-[0.97]"
          >
            {copiedTarget === 'base' ? (
              <>
                <Check className="size-3.5 text-[var(--xm-success)]" strokeWidth={1.75} />
                <span className="text-[var(--xm-success)]">{t.popupCopiedBase}</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 text-[var(--xm-fg-tertiary)]" strokeWidth={1.6} />
                <span>{t.popupCopyBase}</span>
              </>
            )}
          </button>
        </div>
      </footer>
    </div>
  );
}
