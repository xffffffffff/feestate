import type { NextConfig } from 'next';

// Static export: `next build` writes plain files to out/. There is no server at
// runtime, so redirects/headers live in nginx (deploy/nginx/) and Cloudflare.
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true, // /il/ -> out/il/index.html
  images: { unoptimized: true }, // the default image optimizer needs a server
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
