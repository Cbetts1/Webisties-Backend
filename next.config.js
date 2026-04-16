/** @type {import('next').NextConfig} */
const nextConfig = {
  // Vercel / Next.js App Router reads raw request body automatically when
  // you call request.text() or request.arrayBuffer() inside a Route Handler.
  // No special body-parser override is needed for the App Router.
  // The experimental.serverComponentsExternalPackages setting ensures
  // Prisma Client is handled correctly at build time.
  experimental: {
    serverComponentsExternalPackages: ["@prisma/client", "prisma"],
  },
};

module.exports = nextConfig;
