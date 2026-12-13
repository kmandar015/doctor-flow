import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    reactCompiler: true,
  },
  // Database drivers load from node_modules at runtime instead of being bundled
  // (PGlite ships WebAssembly and data files next to its code).
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
};

export default nextConfig;
