import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    // Keep existing image quality and allow clearer text on promotional banners.
    qualities: [75, 85],
  },
  experimental: {
    agentFeedback: true,
    serverActions: { bodySizeLimit: "4mb" },
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
