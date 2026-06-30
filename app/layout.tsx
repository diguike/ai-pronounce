import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

// 与母站 inferloop.dev 统一：Inter（正文/标题）+ JetBrains Mono（术语词头/音标/终端感）。
// next/font 构建期自托管字体，运行期零第三方请求。中文走系统 PingFang / 微软雅黑。
const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'AI 发音速查 · InferLoop',
  description:
    '240+ AI / LLM / 基础设施术语怎么念：CUDA、Qwen、nginx、Kubernetes、PyTorch 这些念不准的黑话，点击即听，配中文谐音、一句话含义与参考链接。',
  openGraph: {
    title: 'AI 发音速查 · InferLoop',
    description: '240+ AI 术语怎么念，点击即听 + 中文谐音。',
    type: 'website',
  },
};

export const viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fafafa' },
    { media: '(prefers-color-scheme: dark)', color: '#0d1117' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
