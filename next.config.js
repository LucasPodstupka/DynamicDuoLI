/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      // The hidden expired-listing page moved to /relist (Lucas, Dec 8). Old text links keep working.
      { source: "/second-look", destination: "/relist", permanent: true },
      { source: "/second-look/:path*", destination: "/relist", permanent: true },
    ];
  },
};
module.exports = nextConfig;
