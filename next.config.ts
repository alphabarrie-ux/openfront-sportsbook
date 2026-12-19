import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactCompiler: true,
  serverExternalPackages: ['graphql'],
  // The bounded sportsbook has no remote image ingestion. This keeps the image
  // optimizer and arbitrary provider URLs outside the production trust boundary.
  images: { unoptimized: true, remotePatterns: [] },
  // The service worker must always be re-checked so a fix reaches installed apps straight away.
  async headers() {
    return [{ source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }, { key: 'Content-Type', value: 'application/javascript; charset=utf-8' }] }];
  },
};

export default nextConfig;
