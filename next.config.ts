import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Recharts' ResponsiveContainer relies on a ResizeObserver that React 19's
  // StrictMode dev double-mount can leave measuring 0 → charts render blank.
  reactStrictMode: false,
};

export default nextConfig;
