'use client';
import type { RefType, Term } from '../lib/types';
import { CATEGORY_LABELS } from '../lib/types';
import { PlayButton } from './PlayButton';
import type { PlayStatus } from './usePlayer';

interface Props {
  term: Term;
  playState: 'idle' | PlayStatus;
  showCategory?: boolean; // 搜索结果里显示所属分类，分组视图里不显示
  onPlay: (term: Term) => void;
  onTagClick: (tag: string) => void;
}

const REF_LABEL: Record<RefType, string> = {
  github: 'GitHub',
  official: '官网',
  wikipedia: '维基',
};

// 跳到 Google 翻译并预填该词，读者可自行点开验证发音
function googleTranslateUrl(en: string): string {
  return `https://translate.google.com/?sl=en&tl=zh-CN&op=translate&text=${encodeURIComponent(en)}`;
}

// 单条术语，按「词典词条」排版：术语 + 音标 + 播放键一行，谐音、释义、备注、标签依次铺开。
// 条目之间用细分隔线，不做卡片，整体读起来像一篇文档而非工具列表。
export function TermEntry({ term, playState, showCategory, onPlay, onTagClick }: Props) {
  return (
    <article id={term.id} className="entry">
      <div className="entry-headline">
        <h3 className="entry-en">{term.en}</h3>
        {term.ipa ? <span className="entry-ipa">{term.ipa}</span> : null}
        <PlayButton label={term.en} disabled={!term.audio} state={playState} onPlay={() => onPlay(term)} />
        <span className="entry-homophone">{term.zh_homophone}</span>
        {showCategory ? <span className="entry-cat">{CATEGORY_LABELS[term.category]}</span> : null}
      </div>

      <p className="entry-meaning">{term.zh_meaning}</p>

      {term.note ? (
        <p className="entry-note">
          <span className="entry-note-label">读法备注</span>
          {term.note}
        </p>
      ) : null}

      {term.tags?.length || term.aliases?.length ? (
        <div className="entry-tags">
          {term.aliases?.map((a) => (
            <span key={`a-${a}`} className="tag tag-alias" title="别名">
              {a}
            </span>
          ))}
          {term.tags?.map((t) => (
            <button key={`t-${t}`} type="button" className="tag tag-click" onClick={() => onTagClick(t)}>
              #{t}
            </button>
          ))}
        </div>
      ) : null}

      <div className="entry-links">
        <a
          className="entry-link"
          href={googleTranslateUrl(term.en)}
          target="_blank"
          rel="noreferrer"
          title={`在 Google 翻译里听 ${term.en} 的发音`}
        >
          Google 翻译验证
          <span className="ext" aria-hidden="true">↗</span>
        </a>
        {term.ref_url && term.ref_type ? (
          <a className="entry-link" href={term.ref_url} target="_blank" rel="noreferrer">
            {REF_LABEL[term.ref_type]}
            <span className="ext" aria-hidden="true">↗</span>
          </a>
        ) : null}
      </div>
    </article>
  );
}
