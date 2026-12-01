import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@cp/db", "@cp/domain"],
};

export default nextConfig;
