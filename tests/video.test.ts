import { describe, expect, it } from 'vitest';
import { getPages } from '@/content';
import { INTRO_VIDEO } from '@/content/il/video';
import { videoNode } from '@/lib/structuredData';
import { clock, isoDuration, youtubeEmbedUrl, youtubeWatchUrl } from '@/lib/video';

describe('overview video', () => {
  it('has chapters YouTube accepts: first at 0:00, ascending, each at least 10 seconds, 3 to 5 under 3 minutes', () => {
    const c = INTRO_VIDEO.chapters;
    expect(c[0]!.start).toBe(0);
    expect(c.length).toBeGreaterThanOrEqual(3);
    expect(c.length).toBeLessThanOrEqual(5);
    for (let i = 0; i < c.length; i++) {
      const end = c[i + 1]?.start ?? INTRO_VIDEO.seconds;
      expect(end - c[i]!.start, c[i]!.label).toBeGreaterThanOrEqual(10);
    }
  });

  it('has a VideoObject whose clips cover the video in order', () => {
    const node = videoNode(INTRO_VIDEO, 'https://feestate.com/');
    expect(node.duration).toBe('PT1M40S');
    const clips = node.hasPart as { startOffset: number; endOffset: number; name: string }[];
    expect(clips.map((x) => x.name)).toEqual(INTRO_VIDEO.chapters.map((x) => x.label));
    expect(clips.at(-1)!.endOffset).toBe(INTRO_VIDEO.seconds);
    for (let i = 1; i < clips.length; i++) expect(clips[i]!.startOffset).toBe(clips[i - 1]!.endOffset);
  });

  it('builds YouTube addresses: watch links on youtube.com, the player on youtube-nocookie.com', () => {
    expect(youtubeWatchUrl('abc')).toBe('https://www.youtube.com/watch?v=abc');
    expect(youtubeWatchUrl('abc', 42)).toBe('https://www.youtube.com/watch?v=abc&t=42s');
    expect(youtubeEmbedUrl('abc', 16)).toBe('https://www.youtube-nocookie.com/embed/abc?autoplay=1&rel=0&start=16');
    expect(clock(100)).toBe('1:40');
    expect(clock(63)).toBe('1:03');
    expect(isoDuration(60)).toBe('PT1M');
  });

  it('is declared by the guide that shows it', () => {
    const page = getPages('il').find((p) => p.slug === 'hb-3564');
    expect(page?.video?.id).toBe(INTRO_VIDEO.id);
  });
});
