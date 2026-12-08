import type { NextConfig } from 'next';

const pagesBasePath = process.env.PAGES_BASE_PATH;

/**
 * `next dev` serves its scripts only to localhost unless told otherwise. These are the private network ranges, so a phone
 * on the same Wi-Fi can open the laptop's address (http://<laptop IP>:3000) and test the site. Development only.
 */
const allowedDevOrigins = ['10.*.*.*', '172.*.*.*', '192.168.*.*'];

const nextConfig: NextConfig = pagesBasePath !== undefined
  ? { output: 'export', basePath: pagesBasePath, trailingSlash: true }
  : { allowedDevOrigins };

export default {
  ...nextConfig,
  env: { NEXT_PUBLIC_JOURNEY_BASE: pagesBasePath ?? '' },
} satisfies NextConfig;
