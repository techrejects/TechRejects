## Publish a podcast episode

The podcast RSS feed is `https://www.techrejects.dev/feed.xml`. It is built from the episode files in `episodes/` by `scripts/build-feed.mjs`. The audio files are committed to `audio/` and served by the website.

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
   duration: 0:29:02
   season: 1
   episode: 1
   ---

   Show notes, in Markdown. [Links](https://example.com) work.
   ```

   `title`, `date` and `audio` are required. Optional: `duration`, `season`, `episode`, `explicit` (overrides the show setting in `podcast.json` for this episode) and `id` (see below). Use a UTC timestamp with seconds and a trailing `Z`, as shown above.

4. Run `npm ci` once to install the development tools, then `npm run check` to validate the feed. Use `just feed` if you want a local preview.

### 2. Publish

Commit the audio and episode files and open a pull request. Once it merges into `main`, GitHub Actions builds the site and publishes any episodes that are due. The workflow generates `feed.xml` during deployment, so leave it out of your commit.

For a future release, merge the episode ahead of time. The workflow checks every 15 minutes, starting at two minutes past the hour. An episode dated 18:00 UTC is due on the 18:02 run. GitHub can delay scheduled runs, and podcast apps refresh on their own schedules.

The date only controls when the episode appears in RSS. The audio and show notes are public as soon as you push them.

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
- **Show notes:** paragraphs, line breaks and links come through. Other Markdown, such as bullet lists, shows as plain lines.
- **Artwork:** every episode uses the show's cover art (`assets/glitch-wordmark.png`). There is no per-episode artwork.
- **Size limits:** GitHub rejects files over 100 MB, and a GitHub Pages site should stay under 1 GB. A 30-minute episode is about 35 MB. Every audio file stays in the repository's history, so the repository grows with each episode.
- **Show details** (title, description, cover art, category, explicit, owner email) are in `podcast.json`. Add the owner email before submitting the feed to Apple Podcasts or Spotify.
- Files in `episodes/` starting with `_`, such as `_template.md`, are ignored.
