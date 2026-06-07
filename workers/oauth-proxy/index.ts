export interface Env {
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  GEMINI_API_KEY: string;
  EXTENSION_SECRET: string;
  PROFILES_KV: KVNamespace;
}

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    // CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": origin || "*",
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, X-Extension-Secret",
        },
      });
    }

    const commonHeaders = {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin || "*",
    };

    // ──────────────────────────────────────────────────────────────
    // Public routes — no secret required
    // ──────────────────────────────────────────────────────────────

    // GET /profile/:username
    if (url.pathname.startsWith("/profile/") && request.method === "GET") {
      const username = url.pathname.replace("/profile/", "").trim();
      if (!username) return new Response("Missing username", { status: 400 });
      const val = await env.PROFILES_KV.get(username);
      if (!val) return new Response(JSON.stringify({ error: "Profile not found" }), { status: 404, headers: commonHeaders });
      return new Response(val, {
        headers: { ...commonHeaders, "Cache-Control": "public, max-age=300" },
      });
    }

    // GET /badge/:username/streak
    if (url.pathname.match(/^\/badge\/[^/]+\/streak$/) && request.method === "GET") {
      return handleBadge(url, env, commonHeaders, "streak");
    }

    // GET /badge/:username/topics
    if (url.pathname.match(/^\/badge\/[^/]+\/topics$/) && request.method === "GET") {
      return handleBadge(url, env, commonHeaders, "topics");
    }

    // ──────────────────────────────────────────────────────────────
    // Protected routes — X-Extension-Secret required
    // ──────────────────────────────────────────────────────────────

    const reqSecret = request.headers.get("X-Extension-Secret");
    if (!env.EXTENSION_SECRET || reqSecret !== env.EXTENSION_SECRET) {
      return new Response("Forbidden: Invalid extension secret", { status: 403 });
    }

    if (origin && !origin.startsWith("chrome-extension://")) {
      return new Response("Forbidden: Invalid origin", { status: 403 });
    }

    // --- GitHub Token Exchange ---
    if (url.pathname === "/github/token" && request.method === "POST") {
      try {
        const { code } = await request.json() as { code: string };
        if (!code) return new Response("Missing code", { status: 400 });

        const response = await fetch("https://github.com/login/oauth/access_token", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            client_id: env.GITHUB_CLIENT_ID,
            client_secret: env.GITHUB_CLIENT_SECRET,
            code,
          }),
        });
        return new Response(JSON.stringify(await response.json()), { headers: commonHeaders });
      } catch (err: any) {
        return new Response(err.message, { status: 500 });
      }
    }

    // --- Gemini: AI Enhancement ---
    if (url.pathname === "/gemini/enhance" && request.method === "POST") {
      return callGemini(request, env, commonHeaders);
    }

    // --- Gemini: Quiz Generation ---
    if (url.pathname === "/gemini/quiz" && request.method === "POST") {
      try {
        const body = await request.json() as {
          topicName: string;
          roadmapDomain: string;
          summary?: string;
          keyConcepts?: string[];
          simplified?: boolean; // for leech assist
        };

        const questionCount = body.simplified ? 2 : 5;
        const focusNote = body.simplified
          ? "Focus on the most fundamental concepts. Keep questions straightforward."
          : "Test genuine understanding, not just definition recall.";

        const prompt = `You are an expert technical quiz generator.
A developer just learned about "${body.topicName}" on the ${body.roadmapDomain} learning path.
${body.summary ? `Topic summary: ${body.summary}` : ""}
${body.keyConcepts?.length ? `Key concepts: ${body.keyConcepts.join(", ")}` : ""}

Generate exactly ${questionCount} multiple-choice quiz questions.
${focusNote}

Rules:
- Each question has exactly 4 answer options
- Exactly one option is correct
- Include a brief explanation (1-2 sentences) for the correct answer
- Questions should test application and understanding, not memorization

Return ONLY valid JSON in this exact shape (no markdown fences):
{
  "questions": [
    {
      "question": "...",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanation": "..."
    }
  ]
}`;

        const geminiBody = {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7 },
        };

        const resp = await fetch(
          `${GEMINI_BASE}/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(geminiBody) }
        );

        const data = await resp.json() as any;
        const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        const cleaned = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

        try {
          const quiz = JSON.parse(cleaned);
          return new Response(JSON.stringify(quiz), { headers: commonHeaders });
        } catch {
          return new Response(JSON.stringify({ error: "Failed to parse quiz response", raw: cleaned }), { status: 500, headers: commonHeaders });
        }
      } catch (err: any) {
        return new Response(err.message, { status: 500 });
      }
    }

    // --- Profile: Store ---
    if (url.pathname === "/profile" && request.method === "PUT") {
      try {
        const profile = await request.json() as any;
        if (!profile.username) return new Response("Missing username", { status: 400 });
        await env.PROFILES_KV.put(profile.username, JSON.stringify(profile), {
          expirationTtl: 30 * 24 * 60 * 60, // 30 days
        });
        return new Response(JSON.stringify({ success: true }), { headers: commonHeaders });
      } catch (err: any) {
        return new Response(err.message, { status: 500 });
      }
    }

    // --- Profile: Delete ---
    if (url.pathname === "/profile" && request.method === "DELETE") {
      try {
        const { username } = await request.json() as { username: string };
        if (!username) return new Response("Missing username", { status: 400 });
        await env.PROFILES_KV.delete(username);
        return new Response(JSON.stringify({ success: true }), { headers: commonHeaders });
      } catch (err: any) {
        return new Response(err.message, { status: 500 });
      }
    }

    return new Response("Not Found", { status: 404 });
  },
};

// ──────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────

async function callGemini(request: Request, env: Env, commonHeaders: Record<string, string>): Promise<Response> {
  try {
    const body = await request.json();
    const resp = await fetch(
      `${GEMINI_BASE}/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    );
    return new Response(JSON.stringify(await resp.json()), { headers: commonHeaders });
  } catch (err: any) {
    return new Response(err.message, { status: 500 });
  }
}

async function handleBadge(
  url: URL,
  env: Env,
  commonHeaders: Record<string, string>,
  metric: "streak" | "topics"
): Promise<Response> {
  const parts = url.pathname.split("/");
  const username = parts[2];

  const val = await env.PROFILES_KV.get(username);
  let value = 0;
  let label = "";

  if (val) {
    const profile = JSON.parse(val);
    if (metric === "streak") {
      value = profile.currentStreak ?? 0;
      label = "streak";
    } else {
      value = profile.totalTopics ?? 0;
      label = "topics";
    }
  }

  const color = value > 0 ? "22c55e" : "6b7280";
  const svg = buildShieldsSVG(label, String(value), color);

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

function buildShieldsSVG(label: string, value: string, color: string): string {
  const labelWidth = label.length * 6 + 12;
  const valueWidth = value.length * 6 + 12;
  const totalWidth = labelWidth + valueWidth;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="20">
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r"><rect width="${totalWidth}" height="20" rx="3" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="${labelWidth}" height="20" fill="#555"/>
    <rect x="${labelWidth}" width="${valueWidth}" height="20" fill="#${color}"/>
    <rect width="${totalWidth}" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="DejaVu Sans,Verdana,Geneva,sans-serif" font-size="11">
    <text x="${labelWidth / 2}" y="15" fill="#010101" fill-opacity=".3">${label}</text>
    <text x="${labelWidth / 2}" y="14">${label}</text>
    <text x="${labelWidth + valueWidth / 2}" y="15" fill="#010101" fill-opacity=".3">${value}</text>
    <text x="${labelWidth + valueWidth / 2}" y="14">${value}</text>
  </g>
</svg>`;
}
