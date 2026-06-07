import { defineManifest } from "@crxjs/vite-plugin";

export default defineManifest({
  manifest_version: 3,
  name: "RoadmapHub – roadmap.sh → GitHub",
  description: "Auto-commit your roadmap.sh learning to GitHub with AI notes, spaced repetition, and a shareable public portfolio.",
  version: "1.0.0",
  icons: {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png",
  },
  action: {
    default_popup: "src/popup/index.html",
    default_icon: {
      "16": "icons/icon16.png",
      "48": "icons/icon48.png",
    },
  },
  options_ui: {
    page: "src/options/index.html",
    open_in_tab: true,
  },
  permissions: [
    "storage",
    "activeTab",
    "scripting",
    "identity",
    "alarms",
    "tabs",
    "notifications",
  ],
  host_permissions: [
    "https://roadmap.sh/*",
    "https://api.github.com/*",
    "https://github.com/*",
    "https://*.workers.dev/*",
  ],
  background: {
    service_worker: "src/background/index.ts",
    type: "module" as const,
  },
  content_scripts: [
    {
      matches: ["https://roadmap.sh/*"],
      js: ["src/content/index.tsx"],
      css: [],
      run_at: "document_idle",
    },
  ],
});
