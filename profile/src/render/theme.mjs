// Design tokens: Cybersecurity + Web3 signature identity — loud crimson/obsidian/cyan/emerald hero & signature cards alternating with clean GitHub Light & Dark neutral surfaces.

// Radius tokens. Corners are concentric: an inner radius is always outer radius - inset,
// so nested curves share one centre. All corners are drawn as continuous-curvature
// squircles by sq() in svg.mjs; pills use height/2.
//   card 36 -(pad 20)-> tile 16 -(inset 10)-> chip 6 ; pill = h/2 ; heatmap cell 2
export const R = { card: 36, pad: 20, tile: 16, inset: 10, chip: 6, cell: 2 };
R.tile = R.card - R.pad;
R.chip = R.tile - R.inset;

// Transparent outer padding baked into every SVG: two adjacent images => 2 * GUTTER visual gap (16px in 900-unit row grid).
export const GUTTER = 8;
export const GUTTER_Y = 8;
export const ROW = 900;

// Signature Cybersecurity + Web3 palette.
export const PAL = {
  obsidian: "#0F172A",
  ink: "#090D16",
  slate: "#1E293B",
  paper: "#F8FAFC",
  crimson: "#B91C1C",
  crimsonBright: "#EF4444",
  cyan: "#0284C7",
  sky: "#38BDF8",
  emerald: "#059669",
  mint: "#34D399",
};

// Per-card signature colours. fg = main text, sub = secondary text (>=4.5:1 on bg), accent = shapes/highlights.
export const LOUD = {
  hero: { bg: PAL.crimson, fg: PAL.paper, sub: "#FEE2E2", accent: PAL.obsidian },
  stats: { bg: PAL.obsidian, fg: PAL.paper, sub: "#94A3B8", accent: PAL.sky },
  activity: { bg: PAL.emerald, fg: PAL.ink, sub: "#052E16", accent: PAL.obsidian },
  languages: { bg: PAL.cyan, fg: PAL.ink, sub: "#082F49", accent: PAL.paper },
  wakatime: { bg: PAL.obsidian, fg: PAL.paper, sub: "#CBD5E1", accent: PAL.mint },
  history: { bg: PAL.slate, fg: PAL.paper, sub: "#CBD5E1", accent: PAL.crimsonBright },
  oss: { bg: PAL.emerald, fg: PAL.ink, sub: "#052E16", accent: PAL.obsidian },
  footer: { bg: PAL.obsidian, fg: PAL.paper, sub: "#94A3B8", accent: PAL.crimsonBright },
};

// Clean GitHub Light & Dark neutral card surfaces.
export const THEMES = {
  light: {
    name: "light",
    surface: "#F6F8FA",
    stroke: "#D0D7DE",
    tile: "#FFFFFF",
    text: "#0F172A",
    muted: "#475569",
    faint: "#64748B",
    track: "#E2E8F0",
  },
  dark: {
    name: "dark",
    surface: "#0D1117",
    stroke: "#30363D",
    tile: "#161B22",
    text: "#F8FAFC",
    muted: "#8B949E",
    faint: "#6E7681",
    track: "#21262D",
  },
};

// Calm cards each get ONE accent from their group's colour, with readable text tones per theme.
export const GROUP = {
  experience: { shape: PAL.crimson, light: PAL.crimson, dark: PAL.crimsonBright },
  education: { shape: PAL.cyan, light: PAL.cyan, dark: PAL.sky },
  stack: { shape: PAL.emerald, light: PAL.emerald, dark: PAL.mint },
  projects: { shape: PAL.cyan, light: PAL.cyan, dark: PAL.sky },
  shipped: { shape: PAL.emerald, light: PAL.emerald, dark: PAL.mint },
  writing: { shape: PAL.crimson, light: PAL.crimson, dark: PAL.crimsonBright },
  connect: { shape: PAL.cyan, light: PAL.cyan, dark: PAL.sky },
  now: { shape: PAL.emerald, light: PAL.emerald, dark: PAL.mint },
  more: { shape: PAL.obsidian, light: PAL.obsidian, dark: PAL.sky },
};
export const accentText = (group, t) => GROUP[group][t.name];

// Rotating colours for per-item tiles and chart series on loud cards.
export const CYCLE = [PAL.crimson, PAL.cyan, PAL.emerald, PAL.sky, PAL.mint, PAL.obsidian];
