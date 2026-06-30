import termsData from '../data/terms.json';
import type { Term, TermsFile } from '../lib/types';
import { Glossary } from '../components/Glossary';

// 构建期读取 data/terms.json（含 fetch-audio 回填的 audio 路径），SSG 静态导出。
const data = termsData as TermsFile;
const terms = data.terms as Term[];

export default function Home() {
  return <Glossary terms={terms} />;
}
