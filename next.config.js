/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',   // Static export for Electron
  images: { unoptimized: true },
  typescript: { ignoreBuildErrors: false },
};

module.exports = nextConfig;
