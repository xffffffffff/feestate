import { VideoBlock } from '@/components/VideoBlock';
import type { SiteVideo } from '@/lib/video';

/**
 * A video with its caption. The player, chapters and note are marked data-nontext, so
 * lib/plainText.ts leaves them out of llms-full.txt; the caption is page text and stays.
 * A page that shows a video also sets ContentPage.video, for its VideoObject structured data.
 */
export function VideoFigure({ video, caption, wide = false }: { video: SiteVideo; caption: string; wide?: boolean }) {
  return (
    <figure className="video-figure no-print">
      <div data-nontext="">
        <VideoBlock video={video} wide={wide} />
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
