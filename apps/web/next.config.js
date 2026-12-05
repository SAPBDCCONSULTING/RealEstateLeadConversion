/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Transpile shared package
  transpilePackages: ['@lca/shared'],
};

module.exports = nextConfig;
