/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [
      // Open house offline app: always re-check the service worker so updates reach the iPad.
      { source: "/openhouse-sw.js", headers: [
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Service-Worker-Allowed", value: "/openhouse" },
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
      ] },
      { source: "/openhouse-manifest.json", headers: [
        { key: "Content-Type", value: "application/manifest+json; charset=utf-8" },
        { key: "Cache-Control", value: "no-cache" },
      ] },
    ];
  },
  async redirects() {
    return [
      // The hidden expired-listing page moved to /relist (Lucas, Dec 8). Old text links keep working.
      // Exact path only: a "/second-look/:path*" rule would also redirect static files that live
      // under /second-look/, and redirects run before public files are served.
      { source: "/second-look", destination: "/relist", permanent: true },
    ];
  },
};
module.exports = nextConfig;
