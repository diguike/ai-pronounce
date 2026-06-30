// terms.json 结构校验：id 唯一、category 合法、audio_source/tts_text/tts_candidates 约束。
// 作为 prebuild 第一步，不过直接退出。
import { readFile } from 'node:fs/promises';
import type { TermsFile } from '../lib/types.ts';
import { CATEGORIES } from '../lib/types.ts';
import { TERMS_PATH } from './lib/paths.ts';

const ID_RE = /^[a-z0-9-]+$/;

async function main() {
  const data: TermsFile = JSON.parse(await readFile(TERMS_PATH, 'utf8'));
  const errors: string[] = [];
  const seen = new Set<string>();

  for (const t of data.terms) {
    const where = t.id || t.en || '(无 id)';
    if (!t.id || !ID_RE.test(t.id)) errors.push(`[${where}] id 非法，需匹配 ^[a-z0-9-]+$`);
    if (seen.has(t.id)) errors.push(`[${where}] id 重复`);
    seen.add(t.id);

    for (const f of ['en', 'zh_meaning', 'zh_homophone'] as const) {
      if (!t[f] || !t[f].trim()) errors.push(`[${where}] 缺必填字段 ${f}`);
    }
    if (!CATEGORIES.includes(t.category)) errors.push(`[${where}] category 非法：${t.category}`);

    const source = t.audio_source ?? 'google';
    if (source !== 'google' && source !== 'edge') {
      errors.push(`[${where}] audio_source 非法：${source}（应为 google 或 edge）`);
    }
    if (t.tts_text !== undefined && !t.tts_text.trim()) {
      errors.push(`[${where}] tts_text 不能为空字符串（不需要改写就删掉该字段）`);
    }
    if (t.tts_candidates !== undefined) {
      if (!Array.isArray(t.tts_candidates) || t.tts_candidates.some((c) => typeof c !== 'string' || !c.trim())) {
        errors.push(`[${where}] tts_candidates 必须是非空字符串数组`);
      }
    }
    if (t.ref_url !== undefined && !/^https?:\/\//.test(t.ref_url)) {
      errors.push(`[${where}] ref_url 必须是 http(s) URL`);
    }
    if (t.ref_type !== undefined && !['github', 'official', 'wikipedia'].includes(t.ref_type)) {
      errors.push(`[${where}] ref_type 非法：${t.ref_type}`);
    }
    if ((t.ref_url === undefined) !== (t.ref_type === undefined)) {
      errors.push(`[${where}] ref_url 与 ref_type 必须同时存在或同时省略`);
    }
  }

  if (errors.length) {
    console.error(`terms.json 校验失败（${errors.length}）：`);
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }
  console.log(`terms.json 校验通过：${data.terms.length} 条术语`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
