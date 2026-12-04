// Videos hosted on YouTube. A page shows a still served by this site until the visitor presses
// play; only then is the player loaded, from youtube-nocookie.com (YouTube's privacy-enhanced
// mode). The CSP in app/layout.tsx allows that one frame origin, and the privacy page describes
// it: change the three together. The structured data (videoNode) is in lib/structuredData.ts, so
// this module stays small enough for the client player (components/VideoBlock.tsx).

export interface VideoChapter {
  /** Seconds from the start; also the YouTube description's chapter timestamp. */
  start: number;
  label: string;
}

export interface SiteVideo {
  id: string;
  /** The title on YouTube. */
  title: string;
  /** The first line of the YouTube description. */
  description: string;
  /** From the watch page (uploadDate). */
  uploadDate: string;
  seconds: number;
  /** A still served by this site, shown until the visitor presses play. */
  poster: { src: string; width: number; height: number };
  /** The chapters in the YouTube description: first at 0, ascending, each at least 10 seconds. */
  chapters: VideoChapter[];
}

export const YOUTUBE_FRAME_ORIGIN = 'https://www.youtube-nocookie.com';

export function youtubeWatchUrl(id: string, start = 0): string {
  return `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}`;
}

/** The player, started at `start` seconds. Loaded only after the visitor presses play, so it autoplays. */
export function youtubeEmbedUrl(id: string, start = 0): string {
  return `${YOUTUBE_FRAME_ORIGIN}/embed/${id}?autoplay=1&rel=0${start ? `&start=${start}` : ''}`;
}

/** 100 → "1:40". */
export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** 100 → "PT1M40S". */
export function isoDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `PT${m ? `${m}M` : ''}${s ? `${s}S` : ''}`;
}
