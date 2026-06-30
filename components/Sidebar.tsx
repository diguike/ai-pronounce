'use client';
import type { Category } from '../lib/types';
import { CATEGORY_LABELS } from '../lib/types';

interface Props {
  groups: { cat: Category; count: number }[];
  total: number;
  activeCat: Category | null;
  searching: boolean;
  onJump: (cat: Category) => void;
  onHome: () => void;
}

// 左侧目录导航：像技术文档左栏一样列出大分类 + 词数，滚动时高亮当前分区。
export function Sidebar({ groups, total, activeCat, searching, onJump, onHome }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <button type="button" className="brand-link" onClick={onHome}>
          AI 发音速查
        </button>
        <p className="brand-sub">{total} 个术语 · 点击即听</p>
      </div>
      <nav className="toc" aria-label="术语分类目录">
        {groups.map(({ cat, count }) => (
          <button
            key={cat}
            type="button"
            className={`toc-item ${!searching && activeCat === cat ? 'active' : ''}`}
            aria-current={!searching && activeCat === cat ? 'true' : undefined}
            onClick={() => onJump(cat)}
          >
            <span className="toc-label">{CATEGORY_LABELS[cat]}</span>
            <span className="toc-count">{count}</span>
          </button>
        ))}
      </nav>
    </aside>
  );
}
