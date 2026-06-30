import { createHash } from 'node:crypto';
import type { Term } from '../../lib/types.ts';

const DEFAULT_TL = 'en';
const GOOGLE_CLIENT = 'tw-ob';

/** 决定本条术语实际喂给 TTS 的文本：有 tts_text 改写就用它，否则用英文原词 */
export function ttsInputText(term: Term): string {
  const t = term.tts_text?.trim();
  return t ? t : term.en;
}

/** 输入指纹：任一影响音频的输入变化都会改指纹，从而触发重抓与 cache-busting */
export function inputHash(term: Term): string {
  const payload = JSON.stringify({
    text: ttsInputText(term),
    tl: term.tl ?? DEFAULT_TL,
    client: GOOGLE_CLIENT,
    source: term.audio_source ?? 'google',
  });
  return createHash('sha256').update(payload).digest('hex').slice(0, 8);
}

/** content-addressed 文件名：<id>-<hash8>.mp3 */
export function audioFileName(term: Term): string {
  return `${term.id}-${inputHash(term)}.mp3`;
}

/** 站点内引用路径 */
export function audioPublicPath(term: Term): string {
  return `/audio/${audioFileName(term)}`;
}

export { DEFAULT_TL, GOOGLE_CLIENT };
