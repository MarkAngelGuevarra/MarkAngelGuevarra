// Tech-stack icons from skillicons.dev, fetched once, sanitized and cached in assets/icons/skillicons/,
// so builds work offline and cards never reference external URLs.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "assets", "icons", "skillicons");

const SKILLICON_ALIAS = {
  python: "py",
  typescript: "ts",
  javascript: "js",
  csharp: "cs",
  postgresql: "postgres",
};

async function fetchWithRetry(url, opts = {}, { retries = 3, delayMs = 500 } = {}) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, opts);
      if (res.ok || res.status === 404) return res;
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    if (i < retries - 1) await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
  }
  throw lastErr;
}

// Strip anything that could load or run something; keep only the inner drawing of the 256x256 icon.
// Ids are namespaced per icon so many icons can share one SVG document.
export function sanitizeIcon(svg, ns) {
  let s = String(svg)
    .replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->/gi, "")
    .replace(/<(script|foreignObject|image|style|use|a)\b[\s\S]*?(<\/\1>|\/>)/gi, "")
    .replace(/\s(on\w+|xlink:href|href|style|class)\s*=\s*("[^"]*"|'[^']*')/gi, "");
  const open = s.lastIndexOf("<svg");
  if (open >= 0) {
    const start = s.indexOf(">", open) + 1;
    s = s.slice(start, s.indexOf("</svg>", start));
  }
  s = s.replace(/\bid="([^"]+)"/g, `id="${ns}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#${ns}-$1)`);
  if (/https?:\/\/|data:/i.test(s.replace(/xmlns(:\w+)?="[^"]*"/g, ""))) {
    throw new Error(`icon ${ns} still has an external reference`);
  }
  return s.trim();
}

export async function loadStackIcons(profile, { offline = false } = {}) {
  await mkdir(DIR, { recursive: true });
  const ids = [...new Set(
    Object.values(profile.skillicons || {})
      .flatMap((v) => v.split(",").map((s) => s.trim()).filter(Boolean)),
  )];
  const out = {};
  for (const id of ids) {
    const slug = SKILLICON_ALIAS[id] || id;
    for (const theme of ["light", "dark"]) {
      const file = path.join(DIR, `${id}-${theme}.svg`);
      let raw = await readFile(file, "utf8").catch(() => null);
      if (!raw && !offline) {
        try {
          const res = await fetchWithRetry(
            `https://skillicons.dev/icons?i=${encodeURIComponent(slug)}&theme=${theme}`,
            { headers: { "User-Agent": "profile-cards" } },
            { retries: 3 },
          );
          if (res.ok) {
            raw = await res.text();
            await writeFile(file, raw);
          }
        } catch (err) {
          console.error(`skillicon ${id} (${theme}) failed: ${err.message}`);
        }
      }
      if (raw) (out[id] ||= {})[theme] = sanitizeIcon(raw, `i-${id}-${theme[0]}`);
    }
  }
  return out;
}
