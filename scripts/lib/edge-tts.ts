import { spawn } from 'node:child_process';
import { readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DEFAULT_VOICE = 'en-US-AriaNeural';

/**
 * 用 edge-tts 合成（tts-override 分支，读改写后的 tts_text）。
 * 依赖本机有 uv（uvx）。返回 mp3 字节。
 */
export async function fetchEdgeTTS(text: string, voice: string = DEFAULT_VOICE): Promise<{ buf: Buffer; contentType: string }> {
  const out = join(tmpdir(), `edge-tts-${Date.now()}-${Math.round(Math.random() * 1e6)}.mp3`);
  await new Promise<void>((resolve, reject) => {
    const p = spawn('uvx', ['edge-tts', '--text', text, '--voice', voice, '--write-media', out], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    p.stderr.on('data', (d) => (stderr += d.toString()));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`edge-tts 退出码 ${code}：${stderr}`))));
  });
  const buf = await readFile(out);
  await unlink(out).catch(() => {});
  return { buf, contentType: 'audio/mpeg' };
}
