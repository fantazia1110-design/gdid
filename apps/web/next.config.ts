import type { NextConfig } from 'next';

const isStaticPreview = process.env.NEXT_PUBLIC_STATIC_PREVIEW === '1';
const basePath = isStaticPreview ? process.env.NEXT_PUBLIC_BASE_PATH || '' : '';

const cspDirectives = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https: wss:",
  "worker-src 'self'",
  "frame-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const nextConfig: NextConfig = {
  transpilePackages: ['@bravo/core', '@bravo/db', '@bravo/services'],
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  poweredByHeader: false,
  compress: true,
  experimental: {
    optimizePackageImports: ['framer-motion', 'recharts'],
  },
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
              source: '/sw.js',
              headers: [
                { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
                { key: 'Service-Worker-Allowed', value: '/' },
                { key: 'X-Content-Type-Options', value: 'nosniff' },
              ],
            },
            {
              source: '/manifest.webmanifest',
              headers: [
                { key: 'Content-Type', value: 'application/manifest+json; charset=utf-8' },
                { key: 'Cache-Control', value: 'public, max-age=3600' },
              ],
            },
            {
              source: '/(.*)',
              headers: [
                { key: 'X-Content-Type-Options', value: 'nosniff' },
                { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
                { key: 'X-XSS-Protection', value: '1; mode=block' },
                { key: 'Permissions-Policy', value: 'camera=(self), microphone=()' },
                { key: 'Content-Security-Policy', value: cspDirectives },
                { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
              ],
            },
          ];
        },
      }),
};

export default nextConfig;
