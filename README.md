# Monochrome Technologies website

The marketing site for Monochrome Technologies LLC.
It is a static site built with Astro and hosted on Cloudflare Pages.

## Develop

You need Node 24 or later.

```sh
npm install
npm run dev
```

## Checks

```sh
npm run lint
npm run format:check
npm run check
npm run build
```

CI runs the same checks on every pull request and push to `main`.

## Deploy

CI deploys to Cloudflare Pages on every push to `main`.
It needs the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets.

To deploy by hand, run `npm run deploy`.
Deploying from a branch other than `main` creates a preview URL, not a production deploy.

## License

The source code is MIT licensed.
The copy, name, logo, photos and design files are not licensed for reuse.
See [LICENSE](LICENSE) for the details.
