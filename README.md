# Tech Rejects

The Next.js website for the Tech Rejects podcast.

**Website:** [lmcjt37.github.io/TechRejects](https://lmcjt37.github.io/TechRejects/)

## Run locally

Install dependencies, then start a local server from the repository root:

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000/).

## Development checks

With Node.js 22.22.x or 24.8.0 and later, install the development tools with `npm ci`, then run `npm run check` to check formatting, TypeScript, HTML and the podcast feed. Use `npm run format` to apply formatting. `npm run build` compiles the browser TypeScript and exports the site to `out/`. The browser scripts are committed and checked for changes.

Run `npm test` to test episode release times or `npm run check:feed` to validate the current feed. You can also run `npm run typecheck`, `npm run lint:js` and `npm run lint:html` individually.

## Deploy to GitHub Pages

The deployment workflow rebuilds and validates the RSS feed, then builds and publishes the static site on every push to `main`, including merges. In **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source. The workflow can also be run manually from the Actions tab.

Episode files in `episodes/` supply the video archive and latest video. Add a `youtube` URL, a UTC `date`, and optional comma-separated `tags` to an episode file. Only videos whose publication time has passed when the site is built are shown; scheduled episodes require another deployment after their release time. See [the publishing guide](docs/podcast-flow.md).
