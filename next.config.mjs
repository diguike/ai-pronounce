/** @type {import('next').NextConfig} */
const nextConfig = {
  // 静态导出：产物在 out/，由 Cloudflare Pages 托管，运行期无服务端
  output: 'export',
  // 锁定追踪根目录到本项目，避免 Next 误把上级 lockfile 当 workspace 根
  outputFileTracingRoot: import.meta.dirname,
  // 静态导出下 next/image 优化不可用，统一关掉
  images: { unoptimized: true },
  // 末尾斜杠便于 Pages 直接映射 /term/x/ → /term/x/index.html（为 V1 详情页预留）
  trailingSlash: true,
};

export default nextConfig;
