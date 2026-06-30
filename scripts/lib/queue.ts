export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** 随机间隔，规避频控：默认 1.5–4s 抖动 */
export function jitter(minMs = 1500, spreadMs = 2500): number {
  return Math.round(minMs + Math.random() * spreadMs);
}

export class RateLimitError extends Error {}

/**
 * 指数退避重试。普通失败 1s/4s/9s 退避，最多 attempts 次；
 * 命中 RateLimitError（429/403）时退避拉长到 30s，连续打满则抛出，由上层中止整轮。
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: { attempts?: number; label?: string } = {},
): Promise<T> {
  const attempts = opts.attempts ?? 3;
  let lastErr: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const isRate = err instanceof RateLimitError;
      const wait = isRate ? 30_000 : i * i * 1000;
      const tag = opts.label ? `[${opts.label}] ` : '';
      console.warn(`${tag}第 ${i}/${attempts} 次失败${isRate ? '（疑似频控）' : ''}：${(err as Error).message}，${wait}ms 后重试`);
      if (i < attempts) await sleep(wait);
    }
  }
  throw lastErr;
}
