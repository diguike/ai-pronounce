'use client';
import Fuse from 'fuse.js';
import { useMemo } from 'react';
import type { Term } from '../lib/types';

const norm = (s: string) => s.toLowerCase().replace(/[\s-]/g, '');

// 两层匹配：先廉价精确层（归一化 includes），命中不足再交给 fuse.js 模糊兜底。
export function useSearch(terms: Term[], query: string): Term[] {
  const fuse = useMemo(
    () =>
      new Fuse(terms, {
        keys: ['en', 'zh_meaning', 'zh_homophone', 'aliases', 'tags'],
        threshold: 0.3,
        ignoreLocation: true,
      }),
    [terms],
  );

  return useMemo(() => {
    const q = query.trim();
    if (!q) return terms;
    const nq = norm(q);
    const exact = terms.filter(
      (t) =>
        norm(t.en).includes(nq) ||
        (t.aliases ?? []).some((a) => norm(a).includes(nq)) ||
        (t.tags ?? []).some((tag) => tag.includes(q) || norm(tag).includes(nq)) ||
        t.zh_meaning.includes(q) ||
        t.zh_homophone.includes(q),
    );
    if (exact.length) return exact;
    return fuse.search(q).map((r) => r.item);
  }, [terms, query, fuse]);
}
