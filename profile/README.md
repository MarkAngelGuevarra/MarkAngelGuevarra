# MarkAngelGuevarra Profile Generator

Animated SVG Bento-grid profile generator for Mark Angel M. Guevarra (`MarkAngelGuevarra`).

## Usage

```powershell
cd profile
npm install
node src/index.mjs           # fetch live GitHub + Dev.to data and render all SVG tiles + root README.md
node src/index.mjs --offline # render deterministically from profile/data/stats.json
node src/index.mjs --only=hero # render only tiles matching key prefix
npm test                     # run self-check verification suite
```

## Structure

- `data/profile.json` — curated profile data, projects, experience, education, certifications, and socials
- `data/stats.json` — cached GitHub & Dev.to snapshot for deterministic `--offline` builds
- `src/cards/` — individual Bento-grid SVG card modules
- `src/render/` — theme tokens, font subsetting, and CSS-animated SVG primitives
- `templates/README.md` — layout template expanded by `src/readme.mjs` into the root `README.md`
- `dist/cards/` — generated light/dark and theme-independent SVG tiles
