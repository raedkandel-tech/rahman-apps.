import type { NextConfig } from "next";
// Static app: everything runs on the phone, no server needed.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};
export default nextConfig;
