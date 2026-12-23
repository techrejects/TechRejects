## Publish a podcast episode

The podcast RSS feed is `https://www.techrejects.dev/feed.xml`. It is built from the episode files in `episodes/` by `scripts/build-feed.ts`. The audio files are committed to `audio/` and served by the website.

### 1. Add the episode

1. Put the audio file in `audio/`. Start its name with the publish date, for example `audio/2026-12-09-episode-1-pilot.m4a`.
2. Run `just episode`. For each audio file in `audio/` that has no episode file yet, it creates one in `episodes/` and then rebuilds `feed.xml`. It fills in:
   - **title** and **show notes** from the audio file's tags (title, then comment, synopsis or description), or a title made from the file name and the template's notes if there are no tags
   - **date** from the start of the file name, at 18:00 UTC, or the current time if the name has no date
   - **audio** path, next **episode** number and **duration** (needs `ffprobe`, part of ffmpeg)
3. Check the episode file. It looks like this:

   ```markdown
   ---
   title: Episode 1: Pilot
   date: 2026-12-09T18:00:00Z
   audio: audio/2026-12-09-episode-1-pilot.m4a
   youtube: https://www.youtube.com/watch?v=R763D6Z2B-8
   tags: technology, AI
   duration: 0:29:02
   season: 1
   episode: 1
   ---

   Show notes, in Markdown. [Links](https://example.com) work.
   ```

   `title`, `date` and `audio` are required. Optional: `youtube` (an HTTPS YouTube episode URL used for sharing), `tags` (comma-separated topics displayed beneath the video), `duration`, `season`, `episode`, `explicit` (overrides the show setting in `podcast.json` for this episode) and `id` (see below). Use a UTC timestamp with seconds and a trailing `Z`, as shown above.

4. After editing an episode or `podcast.json`, run `just feed` to rebuild `feed.xml`. You can also run `npm run build:feed` directly.
5. Run `npm ci` once to install the development tools, then `npm run check`. This runs the same checks as a pull request. It tests release timing automatically and checks that `feed.xml` is valid and up to date without changing your files.

### 2. Publish

Commit the audio file, the episode file and `feed.xml`, and push to `main`. The GitHub Actions workflow rebuilds and validates the feed, then builds and publishes the site within a few minutes. The deployment does not commit its generated feed back to the repository, so continue to commit the locally rebuilt `feed.xml` for the repository checks. The latest published episode with a YouTube URL appears on the home page; all such episodes appear in the video archive. Podcast apps pick up the episode on their next check, usually within hours.

### Commands

| Command                     | What it does                                                                  |
| --------------------------- | ----------------------------------------------------------------------------- |
| `just run`                  | Serves the site at `http://localhost:8000` (`just run 3000` for another port) |
| `just episode`              | Creates episode files for new audio in `audio/`, then rebuilds the feed       |
| `just episode audio/<file>` | Does the same for one file only                                               |
| `just feed`                 | Rebuilds `feed.xml`                                                           |
| `npm run check`             | Runs all checks, including the release tests and feed validation              |

### Notes

- **Permanent IDs:** the episode file's name (without `.md`) is the episode's ID in podcast apps. Don't rename it after publishing, or apps will treat it as a new episode. To rename it anyway, add `id:` with the old name.
- **Future dates:** `just feed` leaves out an episode dated in the future and prints "Skipping … in the future". This includes an episode added on its release day before 18:00 UTC. Run `just feed` and push again after that time, or set an earlier time in the episode file. The website also excludes future-dated videos at build time, so redeploy after their release time.
- **Show notes:** paragraphs, line breaks and links come through. Other Markdown, such as bullet lists, shows as plain lines.
- **Artwork:** every episode uses the show's cover art (`assets/glitch-wordmark.png`). There is no per-episode artwork.
- **Size limits:** GitHub rejects files over 100 MB, and a GitHub Pages site should stay under 1 GB. A 30-minute episode is about 35 MB. Every audio file stays in the repository's history, so the repository grows with each episode.
- **Show details** (title, description, cover art, category, explicit, owner email) are in `podcast.json`. Add the owner email before submitting the feed to Apple Podcasts or Spotify.
- Files in `episodes/` starting with `_`, such as `_template.md`, are ignored.
