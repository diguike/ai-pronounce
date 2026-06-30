// 全量体检：terms.json 引用的音频文件是否都在、manifest 与磁盘是否一致。
// 作为 prebuild 一步，CI 上不一致直接 fail，避免半成品上线。
import { access, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { TermsFile } from '../lib/types.ts';
import { AUDIO_DIR, LOCK_PATH, TERMS_PATH } from './lib/paths.ts';
import { audioFileName, inputHash } from './lib/naming.ts';

async function exists(p: string): Promise<boolean> {
  return access(p).then(() => true).catch(() => false);
}

async function main() {
  const data: TermsFile = JSON.parse(await readFile(TERMS_PATH, 'utf8'));
  const lock = (await exists(LOCK_PATH)) ? JSON.parse(await readFile(LOCK_PATH, 'utf8')) : {};
  const errors: string[] = [];
  const referenced = new Set<string>();

  for (const t of data.terms) {
    const file = audioFileName(t);
    referenced.add(file);
    if (!(await exists(join(AUDIO_DIR, file)))) {
      errors.push(`[${t.id}] 缺音频文件 ${file}（请跑 npm run fetch-audio）`);
    }
    if (t.audio && t.audio !== `/audio/${file}`) {
      errors.push(`[${t.id}] terms.json 的 audio 路径与当前指纹不一致，应为 /audio/${file}`);
    }
    if (lock[t.id] && lock[t.id].inputHash !== inputHash(t)) {
      errors.push(`[${t.id}] manifest 指纹过期，需重抓`);
    }
  }

  // 孤儿文件（库里已删词但 mp3 还在）仅告警，不 fail
  if (await exists(AUDIO_DIR)) {
    const onDisk = (await readdir(AUDIO_DIR)).filter((f) => f.endsWith('.mp3'));
    const orphans = onDisk.filter((f) => !referenced.has(f));
    if (orphans.length) console.warn(`提示：${orphans.length} 个孤儿音频文件可清理：${orphans.join(', ')}`);
  }

  if (errors.length) {
    console.error(`音频体检失败（${errors.length}）：`);
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }
  console.log(`音频体检通过：${data.terms.length} 条术语音频齐全`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
