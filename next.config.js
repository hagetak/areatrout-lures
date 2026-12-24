const nowJst = new Date(Date.now() + 9 * 60 * 60 * 1000);
const buildDateJst = [
  nowJst.getUTCFullYear(),
  String(nowJst.getUTCMonth() + 1).padStart(2, '0'),
  String(nowJst.getUTCDate()).padStart(2, '0'),
].join('-');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // To enable static export
  output: 'export',

  // To match the URL structure like /brands/artisan/
  trailingSlash: true,

  // Recommended for MUI + App Router
  compiler: {
    emotion: true,
  },

  // Disable image optimization for static export
  images: {
    unoptimized: true,
  },

  // フレームワーク名を出さない（X-Powered-By: Next.js を付けない）
  poweredByHeader: false,

  env: {
    NEXT_PUBLIC_BUILD_DATE: process.env.NEXT_PUBLIC_BUILD_DATE || buildDateJst,
  },
};

module.exports = nextConfig;
