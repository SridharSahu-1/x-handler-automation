import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // ffmpeg-static finds its binary next to its own files, so it must stay a real package.
  serverExternalPackages: ["@electric-sql/pglite", "typescript", "ffmpeg-static", "@resvg/resvg-js"],
  partialPrefetching: true,
  experimental: { agentUpgrade: "security" },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withWorkflow(nextConfig);
