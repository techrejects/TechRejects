# Tech Rejects

The single-page website for the Tech Rejects podcast.

**Website:** [lmcjt37.github.io/TechRejects](https://lmcjt37.github.io/TechRejects/)

## Run locally

The site is plain HTML, CSS and JavaScript and has no dependencies or build step. From the repository root, start a local server:

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000/).

## Deploy to GitHub Pages

The repository is set up for a branch-based GitHub Pages deployment from the root of `main`:

1. In the GitHub repository, open **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Select the `main` branch and `/ (root)` folder, then save.
4. Commit and push changes to `main`. GitHub Pages will publish the updated files automatically; allow a few minutes for the deployment to finish.

Check the deployment status under **Actions** or **Settings → Pages**. The `.nojekyll` file ensures GitHub serves the static files directly.
