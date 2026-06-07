import React, { useState, useEffect } from "react";
import { MSG } from "@/lib/constants";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import type { ExtensionSettings } from "@/lib/types";

const TOKEN_HELP = `Available tokens:
  {action}  → "learn" or "update"
  {roadmap} → roadmap slug (e.g. "backend")
  {topic}   → topic name (e.g. "ACID Properties")
  {date}    → today's date (YYYY-MM-DD)`;

const NOTION_GUIDE = `How to connect Notion:
1. Go to https://www.notion.so/my-integrations → New Integration
2. Give it a name (e.g. "RoadmapHub"), select your workspace → Submit
3. Copy the "Internal Integration Secret"
4. Open your Notion database → Share → Invite your integration
5. Copy the database ID from the URL:
   notion.so/workspace/{DATABASE_ID}?v=...`;

export function OptionsApp() {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [notionTesting, setNotionTesting] = useState(false);
  const [notionTestResult, setNotionTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [showNotionGuide, setShowNotionGuide] = useState(false);

  useEffect(() => {
    chrome.runtime.sendMessage({ type: MSG.GET_SETTINGS }, (s: ExtensionSettings) => {
      if (s) setSettings(s);
    });
  }, []);

  const handleSave = () => {
    chrome.runtime.sendMessage(
      { type: MSG.SAVE_SETTINGS, payload: settings },
      () => {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }
    );
  };

  const handleClearData = () => {
    if (!window.confirm("This will clear all local progress data. Your GitHub repo is not affected. Continue?")) return;
    setClearing(true);
    chrome.storage.local.remove(
      ["roadmap_progress", "roadmaphub_streak", "onboarding_dismissed", "official_topic_counts", "roadmaphub_sr_cards", "roadmaphub_sr_leeches"],
      () => {
        setClearing(false);
        setCleared(true);
        setTimeout(() => setCleared(false), 3000);
      }
    );
  };

  const handleTestNotion = () => {
    setNotionTesting(true);
    setNotionTestResult(null);
    chrome.runtime.sendMessage(
      { type: "TEST_NOTION_CONNECTION", token: settings.notionToken, databaseId: settings.notionDatabaseId },
      (resp: { success: boolean; databaseName?: string; error?: string }) => {
        setNotionTesting(false);
        setNotionTestResult(
          resp?.success
            ? { ok: true, msg: `Connected to "${resp.databaseName}"` }
            : { ok: false, msg: resp?.error || "Connection failed." }
        );
      }
    );
  };

  const update = (patch: Partial<ExtensionSettings>) =>
    setSettings((prev) => ({ ...prev, ...patch }));

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <div className="max-w-2xl mx-auto px-6 py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-bold bg-gradient-to-r from-green-400 to-blue-500 bg-clip-text text-transparent">
            🗺️ RoadmapHub Settings
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Customize how RoadmapHub tracks and commits your learning.
          </p>
        </div>

        <div className="space-y-6">
          {/* GitHub Repo */}
          <Section title="GitHub Repository">
            <Field label="Repository Name" description="The GitHub repo where your learning notes are stored.">
              <input
                type="text"
                value={settings.repoName}
                onChange={(e) => update({ repoName: e.target.value.trim() || DEFAULT_SETTINGS.repoName })}
                className="input"
                placeholder="dev-learning-log"
              />
            </Field>
          </Section>

          {/* Commit Message */}
          <Section title="Commit Message Format">
            <Field label="Format Template" description={TOKEN_HELP}>
              <input
                type="text"
                value={settings.commitMessageFormat}
                onChange={(e) => update({ commitMessageFormat: e.target.value || DEFAULT_SETTINGS.commitMessageFormat })}
                className="input"
                placeholder="{action}({roadmap}): {topic}"
              />
            </Field>
            <div className="mt-2 px-3 py-2 bg-gray-900 rounded-lg text-xs text-gray-400 font-mono">
              Preview:{" "}
              <span className="text-green-400">
                {settings.commitMessageFormat
                  .replace("{action}", "learn")
                  .replace("{roadmap}", "backend")
                  .replace("{topic}", "ACID Properties")
                  .replace("{date}", new Date().toISOString().split("T")[0])}
              </span>
            </div>
          </Section>

          {/* AI */}
          <Section title="AI Enhancement">
            <Field label="Enable AI Summaries" description="Use Gemini AI to auto-generate summaries, key concepts, and quiz questions after committing a topic.">
              <Toggle value={settings.aiEnabled} onChange={(v) => update({ aiEnabled: v })} />
            </Field>
          </Section>

          {/* Spaced Repetition */}
          <Section title="Spaced Repetition">
            <Field label="Enable Review Reminders" description="Schedule SM-2 spaced repetition reviews for committed topics.">
              <Toggle value={settings.spacedRepetitionEnabled} onChange={(v) => update({ spacedRepetitionEnabled: v })} />
            </Field>
            {settings.spacedRepetitionEnabled && (
              <Field label="Daily Review Cap" description="Maximum reviews surfaced per day (weakest cards prioritized).">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={settings.srsDailyReviewCap}
                  onChange={(e) => update({ srsDailyReviewCap: Math.max(1, parseInt(e.target.value) || 20) })}
                  className="input"
                  style={{ maxWidth: "120px" }}
                />
              </Field>
            )}
          </Section>

          {/* Streak */}
          <Section title="Streak">
            <Field label="Weekend Freeze" description="Saturday and Sunday don't break your streak. A streak active on Friday remains active on Monday.">
              <Toggle value={settings.weekendFreezeEnabled} onChange={(v) => update({ weekendFreezeEnabled: v })} />
            </Field>
          </Section>

          {/* Panel Position */}
          <Section title="Floating Panel">
            <Field label="Panel Position" description="Which side of the screen the commit panel slides in from.">
              <div className="flex gap-3">
                {(["right", "left"] as const).map((pos) => (
                  <button
                    key={pos}
                    onClick={() => update({ panelPosition: pos })}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-all ${
                      settings.panelPosition === pos
                        ? "bg-blue-600 border-blue-500 text-white"
                        : "bg-gray-900 border-gray-700 text-gray-400 hover:border-gray-500"
                    }`}
                  >
                    {pos === "right" ? "→ Right" : "← Left"}
                  </button>
                ))}
              </div>
            </Field>
          </Section>

          {/* Note Template */}
          <Section title="Note Template">
            <Field label="Default Notes Placeholder" description="Appears as a placeholder in the Personal Notes field. Leave empty for the default hint.">
              <textarea
                value={settings.noteTemplate}
                onChange={(e) => update({ noteTemplate: e.target.value })}
                rows={3}
                className="input resize-y"
                placeholder="e.g. ## What I learned\n\n## Questions I still have"
              />
            </Field>
          </Section>

          {/* Custom Roadmaps */}
          <Section title="Custom Roadmaps">
            <Field label="Enable Custom Roadmap Support" description="Activate the panel on /r/:slug custom roadmap URLs.">
              <Toggle value={settings.customRoadmapSupport} onChange={(v) => update({ customRoadmapSupport: v })} />
            </Field>
          </Section>

          {/* Public Profile */}
          <Section title="Public Profile">
            <Field label="Enable Public Profile" description="Sync your learning progress to a public profile URL hosted by the RoadmapHub Cloudflare Worker.">
              <Toggle value={settings.publicProfileEnabled} onChange={(v) => update({ publicProfileEnabled: v })} />
            </Field>
          </Section>

          {/* Notion Integration */}
          <Section title="Notion Integration">
            <Field label="Enable Notion Export" description="Auto-create a Notion page for each committed topic.">
              <Toggle
                value={settings.notionIntegrationEnabled}
                onChange={(v) => update({ notionIntegrationEnabled: v })}
              />
            </Field>
            {settings.notionIntegrationEnabled && (
              <>
                <Field label="Integration Token">
                  <input
                    type="password"
                    value={settings.notionToken}
                    onChange={(e) => update({ notionToken: e.target.value.trim() })}
                    className="input"
                    placeholder="secret_..."
                  />
                </Field>
                <Field label="Database ID">
                  <input
                    type="text"
                    value={settings.notionDatabaseId}
                    onChange={(e) => update({ notionDatabaseId: e.target.value.trim() })}
                    className="input"
                    placeholder="32-character database ID"
                  />
                </Field>
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleTestNotion}
                    disabled={notionTesting || !settings.notionToken || !settings.notionDatabaseId}
                    className="px-4 py-2 rounded-lg text-sm font-semibold bg-blue-900/50 border border-blue-800 text-blue-300 hover:bg-blue-900 disabled:opacity-50 transition-all"
                  >
                    {notionTesting ? "Testing…" : "Test Connection"}
                  </button>
                  {notionTestResult && (
                    <span className={`text-xs font-medium ${notionTestResult.ok ? "text-green-400" : "text-red-400"}`}>
                      {notionTestResult.ok ? "✅" : "❌"} {notionTestResult.msg}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => setShowNotionGuide((v) => !v)}
                  className="text-xs text-gray-500 hover:text-gray-300 transition-colors mt-1"
                >
                  {showNotionGuide ? "Hide setup guide ▲" : "Show setup guide ▼"}
                </button>
                {showNotionGuide && (
                  <pre className="text-[11px] text-gray-400 bg-gray-900 rounded-lg p-3 whitespace-pre-wrap leading-relaxed">
                    {NOTION_GUIDE}
                  </pre>
                )}
              </>
            )}
          </Section>

          {/* Data Management */}
          <Section title="Data Management">
            <Field label="Clear Local Progress Data" description="Removes locally stored progress, streak, SR cards, and cache. Your GitHub repo is not affected.">
              <button
                onClick={handleClearData}
                disabled={clearing}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-red-950/50 border border-red-900/50 text-red-400 hover:bg-red-950 hover:border-red-800 transition-all disabled:opacity-50"
              >
                {clearing ? "Clearing..." : cleared ? "✅ Cleared!" : "Clear Local Data"}
              </button>
            </Field>
          </Section>
        </div>

        <div className="mt-8 flex items-center gap-4">
          <button
            onClick={handleSave}
            className="px-6 py-2.5 rounded-xl bg-green-700 hover:bg-green-600 text-white font-bold text-sm transition-all active:scale-[0.98]"
          >
            Save Settings
          </button>
          {saved && (
            <span className="text-sm text-green-400 font-medium animate-pulse">✅ Saved!</span>
          )}
        </div>

        <p className="mt-8 text-[11px] text-gray-700 text-center font-medium">ROADMAPHUB v2.2.0</p>
      </div>

      <style>{`
        .input {
          width: 100%;
          background: #1e293b;
          border: 1px solid #334155;
          border-radius: 8px;
          color: #e2e8f0;
          font-size: 13px;
          padding: 8px 12px;
          outline: none;
          font-family: inherit;
          transition: border-color 0.15s;
        }
        .input:focus { border-color: #3b82f6; }
      `}</style>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-gray-900/40 border border-gray-800 rounded-xl p-5 space-y-4">
      <h2 className="text-xs font-bold text-gray-400 uppercase tracking-[0.1em]">{title}</h2>
      {children}
    </div>
  );
}

function Field({ label, description, children }: { label: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div>
        <label className="text-sm font-semibold text-gray-200">{label}</label>
        {description && (
          <p className="text-xs text-gray-500 mt-0.5 whitespace-pre-line">{description}</p>
        )}
      </div>
      {children}
    </div>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
        value ? "bg-green-600" : "bg-gray-700"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
          value ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}
