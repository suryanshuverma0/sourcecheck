import type { NextConfig } from "next";

// Built as a static site and served from Cloudflare Pages (project "sourcecheck").
// Static export doesn't support Cache Components, Partial Prefetching or the
// default image optimizer, so those are off.
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
