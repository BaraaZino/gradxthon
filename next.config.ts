import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // lets a phone on the same Wi-Fi open the dev server by the laptop's LAN address (dev only)
  allowedDevOrigins: ['192.168.*.*'],
};

export default nextConfig;
