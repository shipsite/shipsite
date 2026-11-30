<p align="center">
  <img src="https://shipsite.dev/images/logo.svg" alt="ShipSite" width="80" height="80" />
</p>

<h1 align="center">ShipSite</h1>

<h3 align="center">Marketing websites that update themselves.</h3>

<p align="center">
  CLI + structured MDX + OpenClaw ChatOps.<br>
  Blazing fast. 100/100 Lighthouse. Fully automatable.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@shipsite.dev/cli"><img src="https://img.shields.io/npm/v/@shipsite.dev/cli.svg" alt="npm version" /></a>
  <a href="https://github.com/shipsite/shipsite/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <a href="https://github.com/shipsite/shipsite/stargazers"><img src="https://img.shields.io/github/stars/shipsite/shipsite.svg?style=social" alt="GitHub stars" /></a>
  <img src="https://img.shields.io/badge/Lighthouse-100%2F100-brightgreen" alt="100/100 Lighthouse" />
</p>

---

## Quick Start (60 seconds)

```bash
npx create-shipsite@latest my-website
cd my-website
npm install
npm run dev
```

Your site is running at `http://localhost:3000`.

**[Live Demo](https://shipsite.dev) · [Docs](https://shipsite.dev/docs)**

---

## Why ShipSite?

| Feature                    | Benefit                                           |
|----------------------------|---------------------------------------------------|
| **46+ ready-made blocks**  | Hero, Pricing, FAQ, Blog, Legal, Bento… ready to use |
| **Single Source of Truth** | One `shipsite.json` controls your entire site     |
| **100/100 Lighthouse**     | Statically generated — extremely fast by default  |
| **Built-in multilingual**  | Automatic language paths + hreflang               |
| **Full blog system**       | Authors, categories, reading time, RSS            |
| **Automatic SEO**          | Sitemap, robots.txt (AI-crawler friendly), meta, Open Graph |
| **shipsite validate**      | Quality check before every deploy                 |
| **OpenClaw ChatOps**       | Control your website via chat (Telegram, Slack, Discord…) |

---

## OpenClaw ChatOps – Your website listens to chat

The real game-changer.

Just write in Telegram, Slack, WhatsApp or Discord:

> “Hey OpenClaw, create a new landing page for Berlin with current pricing and deploy it.”

→ OpenClaw creates the MDX file, adds it to `shipsite.json`, commits and opens a PR — fully automatic.

**Perfect for:**
- Marketing teams without technical knowledge
- Continuous SEO optimization
- Local campaigns (50 city pages)
- Fast price or feature updates

---

## How it works

```
shipsite.json          content/             @shipsite/components
   ↓                       ↓                        ↓
Single Source of Truth + structured MDX + 46 ready components
   ↓
          shipsite build (Next.js 16 SSG)
   ↓
     Static HTML/CSS → 100/100 Lighthouse
```

Every change is Git-versioned, reviewable and rollback-safe — even when an AI bot made it.

---

## Typical use cases

**Startup website**  
Landing page + features + pricing + blog in under 3 hours.

**Programmatic SEO**  
Generate 50 city landing pages with one small script.

**Multilingual expansion**  
German, English, Spanish — fully automatic sync.

**Chat-controlled website**  
“Hey OpenClaw, increase all prices by 10 %” → live in minutes.

---

## Technical overview

- **Next.js 16** (App Router + Static Generation)
- **Content Collections** + full type safety
- **Tailwind CSS 4**
- **Zod**-validated `shipsite.json`
- Fully extensible with your own React components

---

## shipsite.json – Example

```json
{
  "$schema": "https://schema.shipsite.dev/v1.json",
  "name": "My SaaS",
  "url": "https://mysaas.com",
  "i18n": { "defaultLocale": "en", "locales": ["en", "de"] },
  "navigation": { ... },
  "pages": [
    { "slug": "", "type": "landing", "content": "landing", "locales": ["en", "de"] },
    { "slug": "blog", "type": "blog-index", "content": "blog" }
  ]
}
```

---

## Deploy

**[ShipSite Cloud](https://shipsite.dev/cloud)** — The easiest way to deploy. Connect your GitHub repo and get auto-deploy, SEO dashboard, and a web editor.

Or self-host anywhere:

- **Vercel**
- **Cloudflare Pages**
- **Netlify**
- Static export

### Static export

```bash
SHIPSITE_OUTPUT=export npm run build
```

The static site is written to `.next/` in your project root. Upload that folder to any static host. The pages of the default language are at the root (`/`, `/pricing`), other languages keep their prefix (`/de/preise`). Files in `public/` keep their address; a file there with the same address as a page stops the build. Your own `robots.txt`, `sitemap.xml`, `llms.txt` and `llms-full.txt` in `public/` are used as they are instead of the generated ones. `localePrefix: "always"` does not work with a static export; use `as-needed`.

Pages are written as `pricing.html`, so the host has to serve `/pricing` from that file. If yours cannot, set `trailingSlash: true` in your own `next.config.ts` to get `pricing/index.html`. A static export has no server: the language redirects of the proxy do not run.

---

## CLI commands

```bash
npm run dev                                 # Development
npm run build                               # Production build
npm run validate                            # Quality check
npx --no -- shipsite add page <name>        # New page
npx --no -- shipsite add blog "<title>"     # New blog article
```

Never leave out `--no --`: an unrelated npm package is also called `shipsite`, and npx would download and run it if ShipSite is not installed in the folder.

---

## ShipSite Cloud

Want a managed experience? **[ShipSite Cloud](https://shipsite.dev/cloud)** gives you:

- Web-based MDX editor
- Auto-deploy on git push
- SEO dashboard with validation scores
- Custom domain management
- Built-in analytics

[Get started for free](https://shipsite.dev/cloud)

---

## Community

ShipSite is open source (MIT) and actively developed.

- [GitHub Discussions](https://github.com/shipsite/shipsite/discussions)
- [Report a bug](https://github.com/shipsite/shipsite/issues)

---

## License

MIT — see [LICENSE](./LICENSE)
