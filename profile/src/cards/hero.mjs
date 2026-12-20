import { text, label, anim, sq, pill, shapes, deco, id, now } from "../render/svg.mjs";
import { width, fit, truncate } from "../render/fonts.mjs";
import { LOUD, PAL, R } from "../render/theme.mjs";
import { W } from "./kit.mjs";

const C = LOUD.hero;

export function tiles({ profile }) {
  return [{ key: "hero", slot: "full", href: profile.website, alt: `${profile.name}, ${profile.headline}`, draw: () => draw(profile) }];
}

function draw(profile) {
  const w = W.full, h = 420, P = 40;
  const textW = 540; // left column; shapes own the right side
  let b = "";

  b += anim(label(P, P + 12, `github.com/${profile.handle}`, { fill: C.sub }), "rise");

  // stacked display name, second part in paper with a shimmer sweep
  const parts = profile.name.split(" ");
  const first = parts.slice(0, 2).join(" ");
  const rest = parts.slice(2).join(" ");
  const size = Math.min(fit(first, "display", 82, textW), fit(rest, "display", 82, textW));
  const y1 = P + 30 + size * 0.82, y2 = y1 + size * 0.92;
  b += anim(text(P - 3, y1, first, { f: "display", size, fill: C.fg }), "rise");
  const cid = id("nm");
  const last = text(P - 3, y2, rest, { f: "display", size, fill: PAL.sky });
  const lw = width(rest, "display", size);
  b += anim(
    last +
      `<linearGradient id="${cid}g" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
      `<clipPath id="${cid}">${last}</clipPath><g clip-path="url(#${cid})"><rect class="shine" style="--to:${(lw + 260).toFixed(0)}px;animation-delay:.9s" x="${P - 180}" y="${y2 - size}" width="140" height="${size * 1.2}" fill="url(#${cid}g)" transform="skewX(-18)"/></g>`,
    "rise"
  );

  // headline + tagline
  let y = y2 + 42;
  b += anim(text(P, y, truncate(profile.headline, "displaySemi", 22, textW + 60), { f: "displaySemi", size: 22, fill: C.fg }), "rise");
  y += 26;
  b += anim(text(P, y, truncate(profile.tagline, "regular", 14.5, textW + 60), { size: 14.5, fill: C.sub }), "rise");

  // current / active roles as pills
  y += 22;
  const activeRoles = (profile.experience || []).filter((e) => !e.end).map((e) => `${e.role} @ ${e.company.replace(/\s*\(.*\)$/, "")}`);
  const roles = activeRoles.length
    ? activeRoles
    : profile.current
      ? [`${profile.current.role} @ ${profile.current.company.replace(/\s*\(.*\)$/, "")}`]
      : [];
  let px = P;
  for (const r of roles) {
    const p = pill(0, 0, r, { f: "semibold", size: 12.5, h: 30, upper: false, padX: 14, fill: PAL.obsidian, color: C.fg, stroke: PAL.slate });
    if (px + p.w > w - P - 60) break;
    b += anim(p.markup, "rise", px, y);
    px += p.w + 8;
  }

  // meta line pinned to the bottom with the same 40px margin as the top
  const metaY = h - P + 4;
  let x = P;
  [profile.location, profile.website.replace(/^https?:\/\//, ""), profile.email].forEach((it, i) => {
    if (i) { b += anim(`<circle cx="${x + 7}" cy="${metaY - 4}" r="2" fill="${PAL.sky}"/>`, "fade"); x += 22; }
    b += anim(text(x, metaY, it, { f: "mono", size: 12, fill: C.sub }), "fade");
    x += width(it, "mono", 12) + 6;
  });

  // availability pill, top right, with pulsing status dot
  const av = pill(0, 0, profile.availability, { size: 10.5, h: 28, fill: PAL.mint, color: PAL.ink, padX: 14 });
  const avW = av.w + 14;
  const avMarkup = sq(0, 0, avW, 28, { r: "pill", fill: PAL.mint }) +
    `<circle cx="16" cy="14" r="4" fill="${PAL.ink}"/><circle class="pulse" style="animation-delay:1.2s" cx="16" cy="14" r="4" fill="${PAL.ink}"/>` +
    label(28, 18, profile.availability, { fill: PAL.ink, size: 10.5 });
  b += anim(avMarkup, "pop", w - P - avW, P - 4, 0.3);

  // shapes: right half, partly off-edge, clipped by the card squircle
  const d0 = now();
  const decor =
    deco(shapes.blob(w - 140, 120, 150, PAL.obsidian, 0.65), "fade", 0) +
    deco(shapes.circle(w - 150, 205, 118, PAL.obsidian), "pop", d0 * 0 + 0.1, true) +
    deco(shapes.block(w - 300, 300, 112, -14, PAL.sky, R.tile + 8), "spin", 0.25) +
    deco(shapes.wedge(w, h, 170, PAL.mint, 180, 270), "drift", 0.35) +
    deco(shapes.sparkle(w - 70, 300, 30, PAL.paper), "spin", 0.55, true) +
    deco(shapes.rings(w - 150, 205, 140, PAL.paper, 3, 16, 1.2, 0.22), "fade", 0.5) +
    shapes.grain(w, h, 0.06);

  return { w, h, body: b, decor, bg: C.bg, title: `${profile.name}, ${profile.headline}` };
}
