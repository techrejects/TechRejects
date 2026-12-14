# Tech Rejects

The single-page website for the Tech Rejects podcast.

**Website:** [lmcjt37.github.io/TechRejects](https://lmcjt37.github.io/TechRejects/)

## Run locally

The site is plain HTML, CSS and JavaScript and has no runtime dependencies or build step. From the repository root, start a local server:

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000/). To preview the RSS feed locally, run `just feed` first.

## Development checks

With Node.js 22.22.x or 24.8.0 and later, install the development tools with `npm ci`, then run `npm run check` to check formatting, JavaScript, HTML and the podcast feed. Use `npm run format` to apply formatting.

Run `npm test` to test episode release times or `npm run check:feed` to validate the current feed. You can also run `npm run lint:js` and `npm run lint:html` individually.

## Deploy to GitHub Pages

[Publish site and podcast](.github/workflows/publish.yml) builds and validates the feed on each push to `main`. It also checks for [scheduled episodes](docs/podcast-flow.md) every 15 minutes. Only the upstream repository deploys.

To retry a failed deployment, go to **Actions → Publish site and podcast → Run workflow** and choose `main`. Check the [live feed](https://www.techrejects.dev/feed.xml) after the deployment finishes.
