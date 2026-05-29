# Client-Specific Slate Reporting Dashboard (Demo)

Public portfolio build of the **Slate Reporting** dashboard. Uses **synthetic contact data** from `mock-data.js` — no Domo required.

## Live site

After deploy: **https://lcmghub.github.io/oe-dash-demo/**

## Local preview

```bash
npx --yes serve .
```

## GitHub Pages

1. Push triggers **Deploy demo to GitHub Pages** (updates `gh-pages`).
2. **Settings → Pages → Deploy from a branch** → `gh-pages` / **(root)**.

## Files

| File | Purpose |
|------|---------|
| `index.html` | Dashboard shell |
| `slate-dashboard.css` / `slate-dashboard.js` | UI, charts, table |
| `mock-data.js` | Sample Slate contact rows |

Internal Domo source: `Ghub_oe_dash`.
