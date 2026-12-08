/** @type {import('next').NextConfig} */
const nextConfig = {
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
