import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  // Package pages live at /packages/<id>/ as real directories in the
  // static export; trailingSlash makes every route emit index.html.
  trailingSlash: true,
  images: {
    unoptimized: true
  }
};

export default nextConfig;
