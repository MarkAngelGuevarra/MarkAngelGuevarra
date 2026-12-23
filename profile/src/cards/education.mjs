import { text, label, anim, tile, sq, rollNumber, shapes, deco, id } from "../render/svg.mjs";
import { truncate, width } from "../render/fonts.mjs";
import { GROUP, accentText, R } from "../render/theme.mjs";
import { W } from "./kit.mjs";
import { ROW_H } from "./experience.mjs";

export function tiles({ profile }) {
  return [{ key: "education", slot: "half", group: "career", href: profile.linkedin?.certifications, alt: `Education and ${profile.certifications.length} certifications`, draw: (t) => draw(profile, t) }];
}

function draw(profile, t) {
  const w = W.half, h = ROW_H, P = R.pad + 8;
  const acc = accentText("education", t);
  let b = anim(label(P, P + 14, "Education", { fill: t.muted }), "rise");
  let y = P + 30;
  const tw = w - R.pad * 2;
  profile.education.slice(0, 2).forEach((e) => {
    let c = tile(0, 0, tw, 62, t);
    c += text(16, 26, truncate(e.school, "semibold", 14, tw - 110), { f: "semibold", size: 14, fill: t.text });
    c += text(tw - 16, 26, e.year, { f: "mono", size: 10.5, fill: t.faint, anchor: "end" });
    c += text(16, 46, truncate(e.degree, "regular", 12, tw - 32), { f: "regular", size: 12, fill: t.muted });
    b += anim(c, "rise", R.pad, y);
    y += 62 + 10;
  });

  // certifications: big count + smooth auto-scrolling viewport listing all credentials
  y += 14;
  const certs = profile.certifications || [];
  b += anim(label(P, y + 12, "Certifications", { fill: t.muted }), "rise");
  b += anim(label(P, y + 26, `ALL ${certs.length} · AUTO-SCROLLING`, { fill: t.faint, size: 9 }), "fade");
  b += anim(rollNumber(w - P, y + 32, String(certs.length), { size: 50, fill: acc, anchor: "end", delay: 0.4 }), "rise");

  const viewY = y + 46;
  const viewH = h - R.pad - viewY;
  const rowH = 26;
  const listW = tw - 16;
  const trackX = w - P - 2;
  const trackH = Math.max(40, viewH - 8);
  const totalH = Math.max(rowH, certs.length * rowH);
  const scrollable = totalH > viewH;
  const dur = `${Math.max(24, certs.length * 1.8).toFixed(1)}s`;
  const vpId = id("cvp");
  const fadeTopId = id("cft");
  const fadeBotId = id("cfb");

  const renderRows = (offsetY) => {
    let rows = "";
    certs.forEach((c, idx) => {
      const ry = offsetY + idx * rowH + 16;
      const right = [c.issuer, c.year].filter(Boolean).join(" · ");
      const right_ = truncate(right, "mono", 9, 118);
      const rw = width(right_, "mono", 9) + 12;
      rows += `<circle cx="${P + 4}" cy="${ry - 4}" r="2.3" fill="${GROUP.education.shape}"/>`;
      rows += text(P + 15, ry, truncate(c.name, "regular", 12, listW - 18 - rw), { size: 12, fill: t.text });
      rows += text(P + listW - 8, ry, right_, { f: "mono", size: 9, fill: t.faint, anchor: "end" });
    });
    return rows;
  };

  let inner = renderRows(0);
  if (scrollable) {
    inner += renderRows(totalH);
  }
  const scrollGroup = scrollable
    ? `<g class="cert-scroll" style="--dist:-${totalH}px;--dur:${dur}">${inner}</g>`
    : inner;

  b += `<defs>` +
    `<clipPath id="${vpId}"><rect x="${P - 4}" y="${viewY}" width="${listW + 8}" height="${viewH}"/></clipPath>` +
    `<linearGradient id="${fadeTopId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.surface}" stop-opacity="1"/><stop offset="1" stop-color="${t.surface}" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="${fadeBotId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.surface}" stop-opacity="0"/><stop offset="1" stop-color="${t.surface}" stop-opacity="1"/></linearGradient>` +
    `</defs>`;
  b += `<g clip-path="url(#${vpId})">${scrollGroup}` +
    `<rect x="${P - 4}" y="${viewY}" width="${listW + 8}" height="16" fill="url(#${fadeTopId})"/>` +
    `<rect x="${P - 4}" y="${viewY + viewH - 18}" width="${listW + 8}" height="18" fill="url(#${fadeBotId})"/>` +
    `</g>`;

  // Scrollbar track + animated thumb on the right edge of the viewport
  if (scrollable) {
    const thumbH = Math.max(28, Math.round((viewH / totalH) * trackH));
    const travel = Math.max(8, trackH - thumbH);
    b += sq(trackX, viewY + 4, 4, trackH, { r: "pill", fill: t.track });
    b += `<g class="cert-thumb" style="--thumb:${travel.toFixed(1)}px;--dur:${dur}">${sq(trackX, viewY + 4, 4, thumbH, { r: "pill", fill: GROUP.education.shape })}</g>`;
  }

  const decor = deco(shapes.rings(w + 6, -6, 34, GROUP.education.shape, 3, 12, 1.4, 0.7), "spin", 0.35);
  return { w, h, body: b, decor, bg: t.surface, stroke: t.stroke, title: `Education and ${certs.length} certifications` };
}
