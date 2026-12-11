## Publish a podcast episode

The podcast RSS feed is `https://www.techrejects.dev/feed.xml`. The **Podcast feed** workflow (`.github/workflows/podcast-feed.yml`) builds it from the files in `episodes/` with `scripts/build-feed.mjs`, and commits the result to `main`.

To publish an episode:

1. **Add the audio.** Put the episode in `audio/`, for example `audio/2026-12-18-hype-and-hardware.m4a`.
2. **Add an episode file.** Run `just episode` to create one for every new file in `audio/`, or copy `episodes/_template.md` yourself. The recipe fills in the title (from the file name), the date (now), the audio path, the next episode number and, if `ffprobe` is installed, the duration. Then check the details and write the show notes:

   ```markdown
   ---
   title: Hype, hardware and other rejects
   date: 2026-12-18T09:00:00Z
   audio: audio/2026-12-18-hype-and-hardware.mp3
   duration: 52:14
   season: 1
   episode: 3
   explicit: yes
   ---
   This week we talk about... Markdown [links](https://example.com) work.
   ```

   `title`, `date` and `audio` are required, and `audio` is the MP3's path in the repository; the rest are optional. `explicit` overrides the show setting in `podcast.json` for one episode. Dates are in UTC.
3. **Commit both files and push to `main`.** Within a few minutes the workflow updates `feed.xml`, and podcast apps pick up the episode on their next check, usually within hours.

Notes:

- The file name (without `.md`) is the episode's permanent ID in podcast apps. Don't rename the file after publishing, or apps will treat it as a new episode. To rename it anyway, add `id:` with the old name.
- An episode dated in the future is published by the hourly run after that time.
- The build fails if an episode's audio file is missing or a required detail is wrong, so a broken episode never reaches the feed. Check the workflow under **Actions** if a new episode doesn't appear.
- Files starting with `_` are ignored.
- GitHub rejects files over 100 MB, and GitHub Pages sites should stay under 1 GB. A one-hour MP3 at 128 kbps is about 58 MB. Every episode stays in the repository's history for good, so the repository grows with each one.
- Show details (title, description, cover art, category, owner email) are in `podcast.json`.

To build the feed locally:

```sh
node scripts/build-feed.mjs feed.xml
```

