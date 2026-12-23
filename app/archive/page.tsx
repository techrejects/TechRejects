import { getVideos, renderVideo } from "../../lib/videos";

export const metadata = { title: "Video archive | Tech Rejects" };

export default function Archive() {
  const videos = getVideos();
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
