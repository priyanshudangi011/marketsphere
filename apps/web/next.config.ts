import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@marketsphere/shared'],
  output: 'standalone',
};

export default nextConfig;
