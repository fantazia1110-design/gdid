import type { NextConfig } from 'next';

const isStaticPreview = process.env.NEXT_PUBLIC_STATIC_PREVIEW === '1';
const basePath = isStaticPreview ? process.env.NEXT_PUBLIC_BASE_PATH || '' : '';

const nextConfig: NextConfig = {
  transpilePackages: ['@bravo/core', '@bravo/db', '@bravo/services'],
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  images: {
    unoptimized: true,
  },
  ...(isStaticPreview
    ? {
        output: 'export' as const,
        basePath,
        trailingSlash: true,
      }
    : {
        async headers() {
          return [
            {
              source: '/(.*)',
              headers: [
                { key: 'X-Content-Type-Options', value: 'nosniff' },
                { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
                { key: 'X-XSS-Protection', value: '1; mode=block' },
                { key: 'Permissions-Policy', value: 'camera=(self), microphone=()' },
              ],
            },
          ];
        },
      }),
};

export default nextConfig;
