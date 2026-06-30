import { RateLimitError } from './queue.ts';
import { DEFAULT_TL, GOOGLE_CLIENT } from './naming.ts';

const ENDPOINT = 'https://translate.google.com/translate_tts';
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const MAX_LEN = 200;

/**
 * 调 Google 翻译 TTS（非官方端点 client=tw-ob，免 tk 签名）。
 * 返回原始字节，校验交给上层。命中 429/403 抛 RateLimitError。
 */
export async function fetchGoogleTTS(text: string, tl: string = DEFAULT_TL): Promise<{ buf: Buffer; contentType: string | null }> {
  if (text.length > MAX_LEN) {
    throw new Error(`文本超过 ${MAX_LEN} 字符（${text.length}），术语应拆短而非截断：${text}`);
  }
  const url = `${ENDPOINT}?ie=UTF-8&tl=${encodeURIComponent(tl)}&client=${GOOGLE_CLIENT}&q=${encodeURIComponent(text)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Referer: 'https://translate.google.com/' },
  });
  if (res.status === 429 || res.status === 403) {
    throw new RateLimitError(`Google TTS 返回 ${res.status}`);
  }
  if (!res.ok) {
    throw new Error(`Google TTS 返回 ${res.status}`);
  }
  const contentType = res.headers.get('content-type');
  const buf = Buffer.from(await res.arrayBuffer());
  return { buf, contentType };
}
