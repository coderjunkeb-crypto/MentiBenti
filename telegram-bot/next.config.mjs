/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ['grammy', '@supabase/supabase-js'],
  },
};

export default nextConfig;
