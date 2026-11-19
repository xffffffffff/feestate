'use client';

import { useEffect, useRef, useState } from 'react';

interface Still {
  src: string;
  width: number;
  height: number;
}

/**
 * A screenshot of the checker that turns into a short silent demo when the visitor asks for it.
 * Nothing plays on its own and the video is not downloaded until then; the static HTML has the
 * screenshot, so the page reads the same without JavaScript or with reduced motion.
 */
export function HomeDemo({
  desktop,
  mobile,
  alt,
  video,
}: {
  desktop: Still;
  mobile: Still;
  alt: string;
  video: { mp4: string; poster: string; width: number; height: number; seconds: number; label: string };
}) {
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (playing) ref.current?.focus();
  }, [playing]);

  if (playing) {
    return (
      <video
        ref={ref}
        className="home-shot home-demo-video"
        src={video.mp4}
        poster={video.poster}
        width={video.width}
        height={video.height}
        aria-label={video.label}
        controls
        autoPlay
        muted
        playsInline
      />
    );
  }

  return (
    <div className="home-demo">
      <picture>
        <source media="(max-width: 640px)" srcSet={mobile.src} width={mobile.width} height={mobile.height} />
        <img
          className="home-shot"
          src={desktop.src}
          width={desktop.width}
          height={desktop.height}
          alt={alt}
          loading="lazy"
          decoding="async"
        />
      </picture>
      <button type="button" className="btn secondary home-demo-play" onClick={() => setPlaying(true)}>
        <span aria-hidden="true">▶</span> Watch the {Math.round(video.seconds)}-second demo
      </button>
    </div>
  );
}
