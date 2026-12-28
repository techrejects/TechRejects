import { home } from "../lib/template";
import { getVideos, renderVideo, type Video } from "../lib/videos";

export default function Home(): React.JSX.Element {
  const latest: Video | undefined = getVideos()[0];
  const video = latest ? renderVideo(latest) : "<p>No videos available yet.</p>";
  const content = home.replace(
    /<div class="video-card reveal">[\s\S]*?<\/iframe>\s*<\/div>\s*<\/div>/,
    video,
  );
  return <div dangerouslySetInnerHTML={{ __html: content }} />;
}
