// 抓取发音：默认走 Google 翻译 TTS，audio_source==='edge' 走 edge-tts。
// 两个引擎读的文本都由 ttsInputText 决定（tts_text 改写 ?? en 原词）。
// 增量（靠 audio.lock.json 指纹跳过未变项）、串行限速、校验、断点续传。
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import type { Term, TermsFile } from '../lib/types.ts';
import { AUDIO_DIR, LOCK_PATH, TERMS_PATH } from './lib/paths.ts';
import { audioFileName, audioPublicPath, inputHash, ttsInputText } from './lib/naming.ts';
import { fetchGoogleTTS } from './lib/google-tts.ts';
import { fetchEdgeTTS } from './lib/edge-tts.ts';
import { validateAudioBytes } from './lib/validate.ts';
import { jitter, RateLimitError, sleep, withRetry } from './lib/queue.ts';

interface LockEntry {
  inputHash: string;
  file: string;
  bytes: number;
  fetchedAt: string;
  source: 'google' | 'edge';
}
type Lock = Record<string, LockEntry>;

async function exists(p: string): Promise<boolean> {
  return access(p).then(() => true).catch(() => false);
}

async function loadLock(): Promise<Lock> {
  if (!(await exists(LOCK_PATH))) return {};
  return JSON.parse(await readFile(LOCK_PATH, 'utf8'));
}

async function main() {
  await mkdir(AUDIO_DIR, { recursive: true });
  const data: TermsFile = JSON.parse(await readFile(TERMS_PATH, 'utf8'));
  const lock = await loadLock();

  let fetched = 0;
  let skipped = 0;
  const failed: { id: string; reason: string }[] = [];

  for (const term of data.terms) {
    const hash = inputHash(term);
    const file = audioFileName(term);
    const dest = join(AUDIO_DIR, file);
    const source = term.audio_source ?? 'google';

    // 增量：指纹未变且文件在 → 跳过
    if (lock[term.id]?.inputHash === hash && (await exists(dest))) {
      term.audio = audioPublicPath(term);
      skipped++;
      continue;
    }

    try {
      const text = ttsInputText(term);
      const { buf, contentType } = await withRetry(
        () => (source === 'edge' ? fetchEdgeTTS(text) : fetchGoogleTTS(text, term.tl)),
        { label: term.id },
      );
      const check = validateAudioBytes(buf, contentType);
      if (!check.ok) throw new Error(check.reason);

      await writeFile(dest, buf);
      term.audio = audioPublicPath(term);
      lock[term.id] = { inputHash: hash, file, bytes: buf.length, fetchedAt: new Date().toISOString(), source };
      fetched++;
      console.log(`✓ ${term.id.padEnd(16)} ${source.padEnd(13)} ${buf.length}B  "${text}"`);

      // 仅在真正抓取后限速；edge-tts 是本地进程，无需间隔
      if (source === 'google') await sleep(jitter());
    } catch (err) {
      const reason = (err as Error).message;
      failed.push({ id: term.id, reason });
      console.error(`✗ ${term.id}: ${reason}`);
      if (err instanceof RateLimitError) {
        console.error('连续频控，中止整轮。请稍后重跑（断点续传会跳过已成功项）。');
        break;
      }
    }
  }

  // 回写：terms.json 填入 audio 路径；audio.lock.json 记 manifest
  await writeFile(TERMS_PATH, JSON.stringify(data, null, 2) + '\n');
  await writeFile(LOCK_PATH, JSON.stringify(lock, null, 2) + '\n');

  console.log(`\n抓取完成：新增 ${fetched}，跳过 ${skipped}，失败 ${failed.length}`);
  if (failed.length) {
    console.log('需人工处理：');
    for (const f of failed) console.log(`  - ${f.id}: ${f.reason}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
