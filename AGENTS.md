# Agent instructions

The marketing site for Monochrome Technologies LLC.
It is a static Astro site, deployed to Cloudflare Workers as static assets.
This repo is public.

## Commands

- Run `nvm use` first. npm refuses to run under any Node version but the one in `.nvmrc`.
- `npm run dev` starts the dev server.
- `npm run lint`, `npm run lint:css`, `npm run format:check`, `npm run check` and `npm run build` are the checks CI runs.
- `npm run deploy` deploys to Cloudflare Workers. Do not run it unless asked.

There are no tests, by design.

## Content

- The copy is final. Ask Connor before changing any wording, on any page.
- New copy, such as error pages or metadata, needs Connor's approval before it ships.
- Do not use the em dash in copy, code or docs. Use a plain dash.
- Contact details, the domain and other site constants live in `src/site.ts`. Do not repeat them elsewhere.

## Pages

- Pages must work without JavaScript. Every piece of text must be in the HTML at build time.
- The only client-side JavaScript is the light cycle animation, plus the Cloudflare Web Analytics beacon that Cloudflare injects. The CSP in `public/_headers` allows it. Ask before adding more.
- Respect `prefers-reduced-motion`.
- Keep the site readable for search engines and AI tools: semantic HTML, one `h1` per page, a `main` landmark, and accurate meta tags and JSON-LD.

## Design

- The approved design is in `docs/handoff/`, which is kept out of the repo. Match it exactly: spacing, type and colour. If the folder is missing, ask Connor for it.
- Use the design tokens in `src/styles/`. Do not hard-code colours or spacing that a token covers.
- The site uses the dark theme only.
