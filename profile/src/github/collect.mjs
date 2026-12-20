// Collects a normalized stats snapshot from GitHub GraphQL (when GH_TOKEN is set)
// or falls back gracefully to the public GitHub REST API when GH_TOKEN is absent.
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { graphql, rest, getToken, fetchWithRetry } from "./client.mjs";
import { USER_META, CONTRIB_YEAR, CONTRIB_RECENT, REPOS_PAGE, REPO_META, CONTRIB_TOTAL, OSS_PRS } from "./queries.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const STATS_PATH = resolve(__dirname, "../../data/stats.json");
const iso = (d) => d.toISOString();

export async function collect(profile, { offline = false } = {}) {
  if (offline) {
    const raw = await readFile(STATS_PATH, "utf8");
    return JSON.parse(raw);
  }
  if (getToken()) {
    return collectGraphQL(profile);
  }
  console.error("GH_TOKEN not set; falling back to public GitHub REST API.");
  return collectRest(profile);
}

async function collectGraphQL(profile) {
  const login = profile.handle;
  const meta = (await graphql(USER_META, { login })).user;
  const createdAt = new Date(meta.createdAt);
  const now = new Date();

  const allTime = {
    contributions: 0, commits: 0, prs: 0, issues: 0, reviews: 0, restricted: 0,
  };
  let recentCC = null;
  for (let from = new Date(createdAt); from < now; ) {
    const to = new Date(Math.min(from.getTime() + 365 * 86400000, now.getTime()));
    const isLast = to.getTime() >= now.getTime();
    const q = isLast ? CONTRIB_RECENT : CONTRIB_YEAR;
    const f = isLast ? new Date(now.getTime() - 365 * 86400000) : from;
    const cc = (await graphql(q, { login, from: iso(f), to: iso(to) })).user.contributionsCollection;
    if (isLast) {
      recentCC = cc;
      const overlapDays = cc.contributionCalendar.weeks
        .flatMap((w) => w.contributionDays)
        .filter((d) => new Date(d.date + "T00:00:00Z") < from);
      allTime.contributions -= overlapDays.reduce((a, d) => a + d.contributionCount, 0);
    }
    allTime.contributions += cc.contributionCalendar.totalContributions;
    allTime.commits += cc.totalCommitContributions;
    allTime.prs += cc.totalPullRequestContributions;
    allTime.issues += cc.totalIssueContributions;
    allTime.reviews += cc.totalPullRequestReviewContributions;
    allTime.restricted += cc.restrictedContributionsCount;
    from = to;
  }
  allTime.commits += allTime.restricted;

  let cursor = null, repoNodes = [], repoTotal = 0;
  do {
    const page = (await graphql(REPOS_PAGE, { login, cursor })).user.repositories;
    repoTotal = page.totalCount;
    repoNodes = repoNodes.concat(page.nodes);
    cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (cursor);

  const publicRepos = repoNodes.filter((r) => !r.isPrivate);
  const repos = {
    total: repoTotal,
    public: publicRepos.length,
    private: repoTotal - publicRepos.length,
    stars: publicRepos.reduce((a, r) => a + r.stargazerCount, 0),
    forks: publicRepos.reduce((a, r) => a + r.forkCount, 0),
    publicLanguages: publicRepos
      .filter((r) => !r.isFork)
      .map((r) => ({ weight: 1, edges: r.languages.edges })),
  };

  const auto = profile.projects_auto;
  const featured = new Set((profile.projects || []).map((p) => p.repo?.split("/")[1]).filter(Boolean));
  const excluded = new Set(auto?.exclude || []);
  const recentRepos = auto?.enabled
    ? publicRepos
        .filter((r) => !r.isFork && !featured.has(r.name) && !excluded.has(r.name))
        .sort((a, b) => String(b.pushedAt).localeCompare(String(a.pushedAt)))
        .slice(0, auto.limit || 6)
        .map((r) => ({
          name: r.name,
          url: r.url,
          description: r.description || null,
          language: r.primaryLanguage?.name || null,
          stars: r.stargazerCount,
          pushedAt: r.pushedAt?.slice(0, 10) || null,
        }))
    : [];

  const latest = publicRepos
    .filter((r) => !r.isFork && !excluded.has(r.name))
    .sort((a, b) => String(b.pushedAt).localeCompare(String(a.pushedAt)))[0];
  const latestRepo = latest
    ? { name: latest.name, url: latest.url, description: latest.description || null, pushedAt: latest.pushedAt?.slice(0, 10) }
    : null;

  const cal = recentCC.contributionCalendar;
  const recent = {
    contributions: cal.totalContributions,
    commits: recentCC.totalCommitContributions + recentCC.restrictedContributionsCount,
    prs: recentCC.totalPullRequestContributions,
    issues: recentCC.totalIssueContributions,
    reviews: recentCC.totalPullRequestReviewContributions,
    restricted: recentCC.restrictedContributionsCount,
    days: cal.weeks.flatMap((w) => w.contributionDays),
    languageWeights: (recentCC.commitContributionsByRepository || []).map((r) => ({
      weight: r.contributions.totalCount,
      edges: r.repository.languages.edges,
    })),
  };

  const projects = {};
  for (const p of profile.projects || []) {
    if (!p.repo) continue;
    const [owner, name] = p.repo.split("/");
    try {
      const r = (await graphql(REPO_META, { owner, name })).repository;
      if (r) {
        projects[p.repo] = {
          stars: r.stargazerCount,
          forks: r.forkCount,
          language: r.primaryLanguage?.name || null,
          pushedAt: r.pushedAt,
        };
      }
    } catch (err) {
      console.error(`repo meta failed for ${p.repo}: ${err.message}`);
    }
  }

  const posts = await collectPostsSafe(profile);
  const yearly = await nonFatal("yearly totals", () => collectYearly(login, createdAt, now));
  const oss = await nonFatal("open source PRs", () => collectOss(login));
  const wakatime = profile.wakatime?.user ? await nonFatal("wakatime", () => collectWakatime(profile.wakatime.user)) : null;

  return {
    source: "graphql",
    collectedAt: now.toISOString(),
    login,
    yearly,
    oss,
    wakatime,
    latestRepo,
    createdAt: meta.createdAt,
    followers: meta.followers.totalCount,
    following: meta.following.totalCount,
    allTime,
    recent,
    repos,
    recentRepos,
    projects,
    posts,
  };
}

async function collectRest(profile) {
  const login = profile.handle;
  const now = new Date();
  const user = await rest(`/users/${login}`);
  const rawRepos = await rest(`/users/${login}/repos?per_page=100`);
  const events = await nonFatal("public events", () => rest(`/users/${login}/events/public?per_page=100`)) || [];

  const publicRepos = Array.isArray(rawRepos) ? rawRepos.filter((r) => !r.private) : [];
  const repoByName = new Map(publicRepos.map((r) => [r.name, r]));

  const repos = {
    total: user.public_repos ?? publicRepos.length,
    public: publicRepos.length,
    private: 0,
    stars: publicRepos.reduce((a, r) => a + (r.stargazers_count || 0), 0),
    forks: publicRepos.reduce((a, r) => a + (r.forks_count || 0), 0),
    publicLanguages: publicRepos
      .filter((r) => !r.fork && r.language)
      .map((r) => ({ weight: 1, edges: [{ size: r.size || 1, node: { name: r.language } }] })),
  };

  const auto = profile.projects_auto;
  const featured = new Set((profile.projects || []).map((p) => p.repo?.split("/")[1]).filter(Boolean));
  const excluded = new Set(auto?.exclude || []);
  const recentRepos = auto?.enabled
    ? publicRepos
        .filter((r) => !r.fork && !featured.has(r.name) && !excluded.has(r.name))
        .sort((a, b) => String(b.pushed_at).localeCompare(String(a.pushed_at)))
        .slice(0, auto.limit || 6)
        .map((r) => ({
          name: r.name,
          url: r.html_url,
          description: r.description || null,
          language: r.language || null,
          stars: r.stargazers_count || 0,
          pushedAt: r.pushed_at?.slice(0, 10) || null,
        }))
    : [];

  const latest = publicRepos
    .filter((r) => !r.fork && !excluded.has(r.name))
    .sort((a, b) => String(b.pushed_at).localeCompare(String(a.pushed_at)))[0];
  const latestRepo = latest
    ? { name: latest.name, url: latest.html_url, description: latest.description || null, pushedAt: latest.pushed_at?.slice(0, 10) }
    : null;

  // Build 365-day calendar from public events
  const dayMap = new Map();
  const days = [];
  for (let i = 364; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const date = d.toISOString().slice(0, 10);
    const entry = { date, contributionCount: 0, weekday: d.getUTCDay() };
    dayMap.set(date, entry);
    days.push(entry);
  }

  let commits = 0, prs = 0, issues = 0, reviews = 0;
  const repoWeights = new Map();
  const ossRepos = new Map();
  let ossOpened = 0, ossMerged = 0;

  for (const ev of events) {
    const date = ev.created_at?.slice(0, 10);
    const day = dayMap.get(date);
    let count = 0;
    if (ev.type === "PushEvent") {
      count = ev.payload?.size || ev.payload?.commits?.length || 1;
      commits += count;
    } else if (ev.type === "PullRequestEvent") {
      count = 1;
      if (ev.payload?.action === "opened") prs++;
      if (ev.repo?.name && !ev.repo.name.toLowerCase().startsWith(`${login.toLowerCase()}/`)) {
        const merged = Boolean(ev.payload?.pull_request?.merged);
        if (ev.payload?.action === "opened") {
          ossOpened++;
          if (merged) ossMerged++;
          const k = ev.repo.name;
          const r = ossRepos.get(k) || { name: k, url: `https://github.com/${k}`, owner: k.split("/")[0], prs: 0, merged: 0 };
          r.prs++;
          if (merged) r.merged++;
          ossRepos.set(k, r);
        }
      }
    } else if (ev.type === "IssuesEvent") {
      count = 1;
      if (ev.payload?.action === "opened") issues++;
    } else if (ev.type === "PullRequestReviewEvent") {
      count = 1;
      reviews++;
    } else if (ev.type === "CreateEvent" || ev.type === "ReleaseEvent") {
      count = 1;
    }
    if (day && count > 0) day.contributionCount += count;
    const repoShort = ev.repo?.name?.split("/")[1];
    if (count > 0 && repoShort && repoByName.has(repoShort)) {
      repoWeights.set(repoShort, (repoWeights.get(repoShort) || 0) + count);
    }
  }

  const totalRecent = days.reduce((a, d) => a + d.contributionCount, 0);
  const eventLangWeights = [...repoWeights.entries()]
    .map(([name, weight]) => {
      const r = repoByName.get(name);
      if (!r?.language) return null;
      return { weight, edges: [{ size: r.size || 1, node: { name: r.language } }] };
    })
    .filter(Boolean);
  const distinctEventLangs = new Set(eventLangWeights.map((w) => w.edges[0].node.name));
  const languageWeights = distinctEventLangs.size >= 3 ? eventLangWeights : repos.publicLanguages;

  const recent = {
    contributions: totalRecent,
    commits,
    prs,
    issues,
    reviews,
    restricted: 0,
    days,
    languageWeights,
  };

  const allTime = {
    contributions: totalRecent,
    commits,
    prs,
    issues,
    reviews,
    restricted: 0,
  };

  const createdYear = new Date(user.created_at).getUTCFullYear();
  const yearlyMap = new Map();
  for (let y = createdYear; y <= now.getUTCFullYear(); y++) yearlyMap.set(y, 0);
  for (const d of days) {
    const y = Number(d.date.slice(0, 4));
    if (yearlyMap.has(y)) yearlyMap.set(y, yearlyMap.get(y) + d.contributionCount);
  }
  const yearly = [...yearlyMap.entries()].map(([year, count]) => ({ year, count }));

  const projects = {};
  for (const p of profile.projects || []) {
    if (!p.repo) continue;
    const [owner, name] = p.repo.split("/");
    const local = owner.toLowerCase() === login.toLowerCase() ? repoByName.get(name) : null;
    const r = local || (await nonFatal(`repo ${p.repo}`, () => rest(`/repos/${p.repo}`)));
    if (r) {
      projects[p.repo] = {
        stars: r.stargazers_count || 0,
        forks: r.forks_count || 0,
        language: r.language || null,
        pushedAt: r.pushed_at || null,
      };
    }
  }

  const topOss = [...ossRepos.values()].sort((a, b) => b.prs - a.prs || a.name.localeCompare(b.name));
  const oss = {
    opened: ossOpened,
    merged: ossMerged,
    repoCount: ossRepos.size,
    top: topOss.slice(0, 8),
    orgs: [...new Set(topOss.map((r) => r.owner))].slice(0, 6),
  };

  const posts = await collectPostsSafe(profile);
  const wakatime = profile.wakatime?.user ? await nonFatal("wakatime", () => collectWakatime(profile.wakatime.user)) : null;

  return {
    source: "rest",
    collectedAt: now.toISOString(),
    login,
    yearly,
    oss,
    wakatime,
    latestRepo,
    createdAt: user.created_at,
    followers: user.followers || 0,
    following: user.following || 0,
    allTime,
    recent,
    repos,
    recentRepos,
    projects,
    posts,
  };
}

async function collectPostsSafe(profile) {
  if (!profile.blog?.feed && !profile.blog?.sitemap && !profile.blog?.url && !profile.website) return [];
  try {
    return await collectPosts(profile.blog?.feed || profile.blog?.sitemap || profile.blog?.url || profile.website);
  } catch (err) {
    console.error(`blog collection failed (non-fatal): ${err.message}`);
    return null;
  }
}

const stripEmoji = (s) =>
  s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();

const meta = (html, prop) =>
  html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']*)["']`, "i"))?.[1] ||
  html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${prop}["']`, "i"))?.[1] || null;

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");

export async function collectPosts(siteOrFeedUrl) {
  if (/dev\.to\/api\/articles/i.test(siteOrFeedUrl)) {
    const res = await fetchWithRetry(siteOrFeedUrl, { headers: { "User-Agent": "profile-cards" } });
    if (!res.ok) throw new Error(`dev.to API HTTP ${res.status}`);
    const items = await res.json();
    return (Array.isArray(items) ? items : [])
      .map((a) => ({
        title: stripEmoji(a.title || ""),
        description: stripEmoji(a.description || ""),
        date: a.published_at ? a.published_at.slice(0, 10) : null,
        url: a.url,
      }))
      .filter((a) => a.title && a.url)
      .slice(0, 6);
  }

  const origin = new URL(siteOrFeedUrl).origin;
  const res = await fetchWithRetry(`${origin}/sitemap.xml`, { headers: { "User-Agent": "profile-cards" } });
  if (!res.ok) throw new Error(`sitemap HTTP ${res.status}`);
  const xml = await res.text();
  const urls = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)]
    .map((m) => m[1])
    .filter((u) => /\/blog\/[^/]+\/?$/.test(u));

  const posts = [];
  for (let i = 0; i < urls.length; i += 4) {
    const batch = urls.slice(i, i + 4).map(async (url) => {
      try {
        const r = await fetchWithRetry(url, { headers: { "User-Agent": "profile-cards" } }, { retries: 2 });
        if (!r.ok) return null;
        const html = await r.text();
        let title = meta(html, "og:title") || html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || "";
        title = stripEmoji(decode(title.replace(/\s*[|–-]\s*Mark Angel.*$/i, "").trim()));
        const description = stripEmoji(decode(meta(html, "og:description") || ""));
        const date = html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1] || meta(html, "article:published_time") || null;
        return title ? { title, description, date, url } : null;
      } catch {
        return null;
      }
    });
    posts.push(...(await Promise.all(batch)));
  }
  const seen = new Set();
  return posts
    .filter(Boolean)
    .filter((p) => (seen.has(p.title) ? false : seen.add(p.title)))
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
    .slice(0, 6);
}

async function nonFatal(what, fn) {
  try {
    return await fn();
  } catch (err) {
    console.error(`${what} failed (non-fatal): ${err.message}`);
    return null;
  }
}

export async function collectYearly(login, createdAt, now) {
  const out = [];
  for (let y = createdAt.getUTCFullYear(); y <= now.getUTCFullYear(); y++) {
    const from = new Date(Math.max(Date.UTC(y, 0, 1), createdAt.getTime()));
    const to = new Date(Math.min(Date.UTC(y, 11, 31, 23, 59, 59), now.getTime()));
    const cc = (await graphql(CONTRIB_TOTAL, { login, from: iso(from), to: iso(to) })).user.contributionsCollection;
    out.push({ year: y, count: cc.contributionCalendar.totalContributions });
  }
  return out;
}

export async function collectOss(login) {
  const q = `is:pr author:${login} -user:${login} is:public`;
  let cursor = null, opened = 0, merged = 0;
  const repos = new Map();
  for (let page = 0; page < 10; page++) {
    const s = (await graphql(OSS_PRS, { q, cursor })).search;
    for (const n of s.nodes) {
      if (!n?.repository || n.repository.isPrivate) continue;
      opened++;
      if (n.merged) merged++;
      const k = n.repository.nameWithOwner;
      const r = repos.get(k) || { name: k, url: n.repository.url, owner: n.repository.owner.login, prs: 0, merged: 0 };
      r.prs++;
      if (n.merged) r.merged++;
      repos.set(k, r);
    }
    if (!s.pageInfo.hasNextPage) break;
    cursor = s.pageInfo.endCursor;
  }
  const top = [...repos.values()].sort((a, b) => b.prs - a.prs || a.name.localeCompare(b.name));
  const orgs = [...new Set(top.map((r) => r.owner))];
  return { opened, merged, repoCount: repos.size, top: top.slice(0, 8), orgs: orgs.slice(0, 6) };
}

export async function collectWakatime(user) {
  const res = await fetchWithRetry(`https://wakatime.com/api/v1/users/@${user}/stats/all_time`, { headers: { "User-Agent": "profile-cards" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = (await res.json()).data;
  if (!d?.total_seconds) throw new Error("no data (stats still computing?)");
  const top = (arr, n) => (arr || []).slice(0, n).map((x) => ({ name: x.name, pct: Math.round(x.percent), hours: Math.round(x.total_seconds / 3600) }));
  return {
    hours: Math.round(d.total_seconds / 3600),
    dailyAvg: d.human_readable_daily_average || null,
    since: d.human_readable_range || null,
    languages: top(d.languages, 4),
    editors: top(d.editors, 3),
    os: top(d.operating_systems, 3),
  };
}
