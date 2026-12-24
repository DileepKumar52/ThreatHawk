# Website Manager

Fresh static Astro project foundation for **Website Manager**, hosted via Cloudflare Workers Static Assets under the existing deployment identity.

## Technology Stack

- **Framework:** [Astro](https://astro.build/) (pure static output)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com/) via `@tailwindcss/vite`
- **Language:** TypeScript (strict Astro config)
- **Deployment Target:** Cloudflare Workers Static Assets (`wrangler.jsonc`)

## Commands

```bash
npm install     # Install dependencies
npm run dev     # Start local Astro dev server
npm run check   # Run Astro TypeScript & template diagnostics
npm run build   # Build static output into ./dist
npm run preview # Preview the built static site locally
npm test        # Test runner placeholder (no tests configured yet)
```

## Build Output

- Static HTML and assets are generated directly into `./dist`.
- There is no server-side rendering (`dist/server/`) or API runtime route.

## Deployment Identity

- **Domain:** `https://threathawk.net`
- **Cloudflare Worker Name:** `threathawk` (configured in `wrangler.jsonc`)
- **Static Assets Directory:** `./dist`
- **Git Branch:** `migration/astro`
- **Archive Tag (prior ThreatHawk state):** `archive/threathawk-final`
