// 零结果搜索埋点：MVP 唯一必埋的数据点，最精准的扩词数据源。
// 端点通过 NEXT_PUBLIC_BEACON_URL 注入；未配置则降级为 console（开发期可见），不报错。
const BEACON_URL = process.env.NEXT_PUBLIC_BEACON_URL;

export function reportNoResult(query: string): void {
  const q = query.trim();
  if (!q) return;
  const payload = JSON.stringify({ event: 'search_no_result', query: q, ts: Date.now() });
  if (BEACON_URL && typeof navigator !== 'undefined' && navigator.sendBeacon) {
    try {
      navigator.sendBeacon(BEACON_URL, payload);
      return;
    } catch {
      /* 降级到 console */
    }
  }
  if (typeof console !== 'undefined') console.info('[no-result]', q);
}
