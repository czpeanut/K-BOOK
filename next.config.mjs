/** @type {import('next').NextConfig} */
export default { reactStrictMode: false, headers: async () => [{ source: '/bank/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=86400' }] }] }
