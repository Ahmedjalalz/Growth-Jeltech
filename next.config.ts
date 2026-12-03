import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  // Expose non-secret public URLs to client bundles without requiring NEXT_PUBLIC_ prefix
  env: {
    APP_URL: process.env.APP_URL ?? "",
    SUPABASE_URL: process.env.SUPABASE_URL ?? "",
  },
};

export default nextConfig;
