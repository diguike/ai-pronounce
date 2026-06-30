// mp3 产物校验，任一不过即视为抓取失败，不落地
const MIN_BYTES = 1024;

export interface ValidateResult {
  ok: boolean;
  reason?: string;
}

/** 校验下载到的字节是否是合法且非空的 mp3 */
export function validateAudioBytes(buf: Buffer, contentType?: string | null): ValidateResult {
  if (contentType && !/audio\/mpeg|application\/octet-stream/i.test(contentType)) {
    return { ok: false, reason: `Content-Type 非音频：${contentType}（疑似错误页）` };
  }
  if (buf.length < MIN_BYTES) {
    return { ok: false, reason: `字节数过小（${buf.length}B），疑似空音频/截断` };
  }
  // magic bytes：ID3 标签头 49 44 33，或 MPEG 帧同步 FF Ex/Fx
  const isID3 = buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33;
  const isMpegFrame = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
  if (!isID3 && !isMpegFrame) {
    return { ok: false, reason: 'magic bytes 不匹配 mp3（既非 ID3 也非 MPEG 帧同步）' };
  }
  return { ok: true };
}
