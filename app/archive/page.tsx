import type { Metadata } from "next";
import { getVideos, renderVideo, type Video } from "../../lib/videos";

export const metadata: Metadata = { title: "Video archive | Tech Rejects" };

export default function Archive(): React.JSX.Element {
  const videos: Video[] = getVideos();
  return (
    <main id="top" className="section archive">
      <p className="eyebrow">
        <span></span> Watch &amp; listen
      </p>
      <h1>
        Video <em>archive.</em>
      </h1>
      <p>Catch up on every Tech Rejects video.</p>
      <div
        className="archive-videos"
        dangerouslySetInnerHTML={{
          __html: videos.length
            ? videos.map(renderVideo).join("")
            : "<p>No videos available yet.</p>",
        }}
      />
    </main>
  );
}
