'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { clock, youtubeEmbedUrl, youtubeWatchUrl, type SiteVideo } from '@/lib/video';

/**
 * A YouTube video that loads nothing from YouTube until the visitor presses play. The poster is a
 * still served by this site, and the play button and chapters are links to youtube.com, so they
 * still work with scripts off or opened in a new tab. A plain click swaps in the
 * youtube-nocookie.com player, started at that chapter. See lib/video.ts.
 */
export function VideoBlock({ video, wide = false }: { video: SiteVideo; wide?: boolean }) {
  const [start, setStart] = useState<number | null>(null);
  const [load, setLoad] = useState(0); // a new player each time a chapter is chosen
  const frame = useRef<HTMLIFrameElement>(null);
  const length = clock(video.seconds);

  useEffect(() => {
    if (load) frame.current?.focus();
  }, [load]);

  const play = (at: number) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab or window
    e.preventDefault();
    setStart(at);
    setLoad((n) => n + 1);
  };

  return (
    <div className={wide ? 'video wide' : 'video'}>
      <div className="video-stage">
        {start === null ? (
          <a
            className="video-poster"
            href={youtubeWatchUrl(video.id)}
            onClick={play(0)}
            aria-label={`Play the video: ${video.title} (${length}). Loads the YouTube player.`}
          >
            <img
              src={video.poster.src}
              width={video.poster.width}
              height={video.poster.height}
              alt=""
              loading="lazy"
              decoding="async"
            />
            <span className="video-play" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M8.5 5.6v12.8a.6.6 0 0 0 .9.5l10-6.4a.6.6 0 0 0 0-1L9.4 5.1a.6.6 0 0 0-.9.5Z" />
              </svg>
            </span>
            <span className="video-length" aria-hidden="true">
              {length}
            </span>
          </a>
        ) : (
          <iframe
            key={load}
            ref={frame}
            src={youtubeEmbedUrl(video.id, start)}
            title={video.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        )}
      </div>
      <div className="video-side">
        <p className="video-chapters-title">In this video</p>
        <ol className="video-chapters">
          {video.chapters.map((c) => (
            <li key={c.start}>
              <a href={youtubeWatchUrl(video.id, c.start)} onClick={play(c.start)}>
                <time dateTime={`PT${c.start}S`}>{clock(c.start)}</time>
                <span>{c.label}</span>
              </a>
            </li>
          ))}
        </ol>
        <p className="video-note">
          Nothing loads from YouTube until you press play. Then the player comes from YouTube’s
          privacy-enhanced mode; see <a href="/privacy/#videos">Privacy</a>.
        </p>
      </div>
    </div>
  );
}
