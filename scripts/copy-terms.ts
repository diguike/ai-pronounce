// 构建期把精简版 terms.json 拷到 public/data/，供运行期 fetch。
// 去掉构建期专用字段（tts_text/note 里仅给作者看的部分保留 note 供前端「读法备注」展示）。
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { TermsFile } from '../lib/types.ts';
import { PUBLIC_DATA_DIR, TERMS_PATH } from './lib/paths.ts';

async function main() {
  const data: TermsFile = JSON.parse(await readFile(TERMS_PATH, 'utf8'));
  const runtime: TermsFile = {
    version: data.version,
    terms: data.terms.map((t) => ({
      id: t.id,
      en: t.en,
      zh_meaning: t.zh_meaning,
      zh_homophone: t.zh_homophone,
      category: t.category,
      audio: t.audio,
      audio_source: t.audio_source ?? 'google',
      ...(t.ipa ? { ipa: t.ipa } : {}),
      ...(t.aliases ? { aliases: t.aliases } : {}),
      ...(t.related ? { related: t.related } : {}),
      ...(t.note ? { note: t.note } : {}),
      ...(t.tags ? { tags: t.tags } : {}),
      ...(t.ref_url && t.ref_type ? { ref_url: t.ref_url, ref_type: t.ref_type } : {}),
    })),
  };
  await mkdir(PUBLIC_DATA_DIR, { recursive: true });
  await writeFile(join(PUBLIC_DATA_DIR, 'terms.json'), JSON.stringify(runtime) + '\n');
  console.log(`已生成运行期 public/data/terms.json：${runtime.terms.length} 条`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
