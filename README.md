# Monochrome Technologies website

The marketing site for Monochrome Technologies LLC.
It is a static site built with Astro and hosted on Cloudflare Workers as static assets.
The only client-side JavaScript is the hero light cycle animation, plus the Cloudflare Web Analytics beacon that Cloudflare adds when it serves the site.

## Develop

The Node version is pinned in `.nvmrc`, and CI reads the same file.
Run `nvm use` first.
npm refuses to run under any other major version of Node or npm.

- `npm install` installs dependencies.
- `npm run dev` starts the dev server.
- `npm run build` writes the site to `dist/`.
- `npm run preview` serves `dist/` locally.

## Checks

- `npm run lint` runs ESLint.
- `npm run lint:css` runs Stylelint on CSS files and `.astro` style blocks.
- `npm run format` writes Prettier fixes, and `npm run format:check` only checks.
- `npm run check` runs `astro check` for types.

CI runs both linters, format check, type check and build on every open pull request.

## Deploy

### One-time setup

Wrangler reads `wrangler.jsonc`, which serves `dist/` as static assets and `404.html` for missing pages.
The first deploy creates the Worker.

Add two repository secrets for CI:

- `CLOUDFLARE_API_TOKEN`: a token with the Workers Scripts edit permission.
- `CLOUDFLARE_ACCOUNT_ID`: the account that owns the Worker.

Add `monochrometechnologies.com` as a custom domain on the Worker.

After the domain is on Cloudflare, change these settings in the dashboard:

- Turn off AI crawler blocking, so AI tools can read the site.
- Turn off Email Address Obfuscation under Scrape Shield. When it is on, Cloudflare rewrites `mailto:` links and adds a script, so crawlers see a placeholder instead of the email.
- Redirect `www` to the bare domain.
- Turn on Always Use HTTPS.

Then register the site in Google Search Console and Bing Webmaster Tools.
Submit `/sitemap-index.xml` as the sitemap in both.

### Deploying

The Deploy workflow builds and deploys to production on every push to `main`.
It does not rerun the checks, so merge through pull requests.

To deploy by hand, run `npx wrangler login` once, then `npm run deploy`.
It builds the site and deploys `dist/` to production from any branch, including uncommitted changes.

The footer year is set at build time, so deploy once in January to update it.

## Domain and email

The domain and contact email live in `src/site.ts`, which feeds every page, the sitemap, `robots.txt` and `llms.txt`.

## License

The source code is MIT licensed.
The copy, name, logo, photos and design files are not licensed for reuse.
See [LICENSE](LICENSE) for the details.
