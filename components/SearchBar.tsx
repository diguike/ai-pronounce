'use client';

interface Props {
  value: string;
  count: number;
  onChange: (v: string) => void;
}

export function SearchBar({ value, count, onChange }: Props) {
  return (
    <div className="searchbar">
      <svg className="search-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          d="m21 21-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z"
        />
      </svg>
      <input
        type="search"
        inputMode="search"
        autoComplete="off"
        spellCheck={false}
        placeholder="搜术语、谐音或标签：CUDA、库达、k8s、#nvidia…"
        value={value}
        aria-label="搜索术语"
        onChange={(e) => onChange(e.target.value)}
      />
      {value ? (
        <button type="button" className="search-clear" aria-label="清空搜索" onClick={() => onChange('')}>
          ✕
        </button>
      ) : (
        <span className="count">{count} 词</span>
      )}
    </div>
  );
}
