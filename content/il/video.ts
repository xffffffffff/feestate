import type { SiteVideo } from '@/lib/video';

/**
 * The 100-second overview on YouTube (published 2026-12-04), shown on the home page and on the
 * guide to HB 3564. Every line of its on-screen text comes from the site's own copy and rules data;
 * how it was made is in marketing/youtube/, which is kept out of git. The chapters match the ones
 * written for the YouTube description; a scene in the video can change only by uploading again.
 */
export const INTRO_VIDEO: SiteVideo = {
  id: 'jklgXkg-iFw',
  title: 'Illinois Rental Fee Rules for 2027 Leases: Check Your Fees',
  description:
    'Illinois HB 3564: check the fees in residential leases entered into after January 1, 2027, fee by fee.',
  uploadDate: '2026-12-04T07:49:27-08:00',
  seconds: 100,
  poster: { src: '/media/video/feestate-intro.webp', width: 1920, height: 1080 },
  chapters: [
    { start: 0, label: 'New Illinois fee rules for 2027 leases' },
    { start: 16, label: '$50 application fee cap and 10 prohibited fees' },
    { start: 28, label: 'No statewide late fee or deposit cap in §35' },
    { start: 42, label: 'Check a lease renewal fee step by step' },
    { start: 63, label: 'Fix-it report and disclosure documents' },
  ],
};

/** The caption under the video, on both pages. Page text: it goes into llms-full.txt. */
export const INTRO_VIDEO_CAPTION =
  'Video, 1:40, no narration: what Section 35 changes for covered leases, what it does not set, and a fictional $150 lease renewal fee checked step by step. Examples in the video are fictional.';
