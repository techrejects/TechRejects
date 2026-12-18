# Tech Rejects

The single-page TypeScript website for the Tech Rejects podcast.

**Website:** [lmcjt37.github.io/TechRejects](https://lmcjt37.github.io/TechRejects/)

## Run locally

Install dependencies, then start a local server from the repository root:

```sh
npm ci
npm run dev
```

Open [localhost:8000](http://localhost:8000/).

## Development checks

With Node.js 22.22.x or 24.8.0 and later, install the development tools with `npm ci`, then run `npm run check` to check formatting, TypeScript, HTML and the podcast feed. Use `npm run format` to apply formatting. `npm run build` compiles the browser TypeScript into the committed `script.js` and `player.js` files used by GitHub Pages.

Run `npm test` to test episode release times or `npm run check:feed` to validate the current feed. You can also run `npm run typecheck`, `npm run lint:js` and `npm run lint:html` individually.

## Deploy to GitHub Pages

The repository is set up for a branch-based GitHub Pages deployment from the root of `main`:

1. In the GitHub repository, open **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Select the `main` branch and `/ (root)` folder, then save.
4. Commit and push changes to `main`. GitHub Pages will publish the updated files automatically; allow a few minutes for the deployment to finish.

Check the deployment status under **Actions** or **Settings → Pages**. The `.nojekyll` file ensures GitHub serves the static files directly.
