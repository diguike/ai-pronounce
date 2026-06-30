'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Category, Term } from '../lib/types';
import { CATEGORIES, CATEGORY_LABELS } from '../lib/types';
import { reportNoResult } from '../lib/analytics';
import { useSearch } from './useSearch';
import { usePlayer } from './usePlayer';
import { SearchBar } from './SearchBar';
import { Sidebar } from './Sidebar';
import { TermEntry } from './TermEntry';

export function Glossary({ terms }: { terms: Term[] }) {
  const [rawQuery, setRawQuery] = useState('');
  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState<Category | null>(null);

  // 搜索防抖 150ms
  useEffect(() => {
    const id = setTimeout(() => setQuery(rawQuery), 150);
    return () => clearTimeout(id);
  }, [rawQuery]);

  const searching = query.trim() !== '';
  const searched = useSearch(terms, query);

  // 按 CATEGORIES 固定顺序分组，只保留有词的分类
  const groups = useMemo(() => {
    return CATEGORIES.map((cat) => ({
      cat,
      items: terms.filter((t) => t.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [terms]);

  const navGroups = useMemo(() => groups.map((g) => ({ cat: g.cat, count: g.items.length })), [groups]);

  // 滚动高亮：观察各分区，取靠近视口顶部的那个作为当前分类
  useEffect(() => {
    if (searching) {
      setActiveCat(null);
      return;
    }
    const sections = Array.from(document.querySelectorAll<HTMLElement>('section[data-cat]'));
    if (!sections.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const top = visible[0]?.target.getAttribute('data-cat') as Category | undefined;
        if (top) setActiveCat(top);
      },
      { rootMargin: '-15% 0px -75% 0px', threshold: 0 },
    );
    sections.forEach((s) => obs.observe(s));
    return () => obs.disconnect();
  }, [searching, groups]);

  // 零结果埋点：同一 query 只报一次
  const reported = useRef('');
  useEffect(() => {
    const q = query.trim();
    if (q && searched.length === 0 && reported.current !== q) {
      reported.current = q;
      reportNoResult(q);
    }
  }, [query, searched.length]);

  const { play, activeId, status } = usePlayer();
  const onPlay = (t: Term) => {
    if (t.audio) play(t.audio, t.id);
  };
  const stateFor = (id: string): 'idle' | typeof status => (activeId === id ? status : 'idle');

  const onTagClick = (tag: string) => {
    setRawQuery(tag);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const onJump = (cat: Category) => {
    setRawQuery('');
    setQuery('');
    setActiveCat(cat);
    setTimeout(() => document.getElementById(`cat-${cat}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };
  const onHome = () => {
    setRawQuery('');
    setQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="pronounce-app">
      <div className="layout">
        <Sidebar
        groups={navGroups}
        total={terms.length}
        activeCat={activeCat}
        searching={searching}
        onJump={onJump}
        onHome={onHome}
      />

      <main className="content">
        <header className="masthead">
          <p className="kicker">pronounce --ai-infra</p>
          <h1>AI 发音速查</h1>
          <p className="masthead-sub">
            CUDA、Qwen、nginx、Kubernetes、PyTorch…240+ AI / LLM / 基础设施术语怎么念。点一下听标准读法，配中文谐音、一句话含义与参考链接。
          </p>
          <SearchBar value={rawQuery} count={searched.length} onChange={setRawQuery} />
        </header>

        {searching ? (
          searched.length ? (
            <section className="results">
              <p className="section-meta">「{query.trim()}」匹配到 {searched.length} 个术语</p>
              <div className="entry-list">
                {searched.map((t) => (
                  <TermEntry key={t.id} term={t} playState={stateFor(t.id)} showCategory onPlay={onPlay} onTagClick={onTagClick} />
                ))}
              </div>
            </section>
          ) : (
            <p className="empty">
              没找到「{query.trim()}」。这个词可能还没收录——
              <a href="https://github.com/diguike/ai-pronounce/issues" target="_blank" rel="noreferrer">
                提个 Issue
              </a>
              ，我们补上。
            </p>
          )
        ) : (
          groups.map((g) => (
            <section key={g.cat} id={`cat-${g.cat}`} data-cat={g.cat} className="cat-section">
              <h2 className="cat-title">
                {CATEGORY_LABELS[g.cat]}
                <span className="cat-title-count">{g.items.length}</span>
              </h2>
              <div className="entry-list">
                {g.items.map((t) => (
                  <TermEntry key={t.id} term={t} playState={stateFor(t.id)} onPlay={onPlay} onTagClick={onTagClick} />
                ))}
              </div>
            </section>
          ))
        )}

        <footer className="site-foot">
          <p>
            发音由机器合成（默认 Google 翻译 TTS），争议词在条目「读法备注」里附社区读法。谐音和释义由作者亲定。
          </p>
          <p>
            发现读错或想补词？欢迎到{' '}
            <a href="https://github.com/diguike/ai-pronounce" target="_blank" rel="noreferrer">
              GitHub
            </a>{' '}
            纠错。
          </p>
        </footer>
      </main>
      </div>
    </div>
  );
}
