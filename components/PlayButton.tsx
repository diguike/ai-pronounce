'use client';
import type { PlayStatus } from './usePlayer';

interface Props {
  label: string;
  disabled?: boolean;
  state: 'idle' | PlayStatus;
  onPlay: () => void;
}

// 真正的 <button>，原生支持 Enter/Space 与焦点，满足键盘可达性。
// 用喇叭图标贴合「词典发音」语义；loading 时转圈，playing 时图标点亮（靠 CSS）。
export function PlayButton({ label, disabled, state, onPlay }: Props) {
  const active = state === 'playing' || state === 'loading';
  return (
    <button
      type="button"
      className={`play-btn ${state}`}
      disabled={disabled}
      aria-pressed={active}
      aria-label={`播放 ${label} 发音`}
      title={disabled ? '暂无音频' : `播放 ${label} 发音`}
      onClick={onPlay}
    >
      {state === 'loading' ? (
        <span className="spinner" aria-hidden="true" />
      ) : (
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
          <path
            fill="currentColor"
            d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4.03v8.06A4.5 4.5 0 0 0 16.5 12zM14 3.23v2.06a7 7 0 0 1 0 13.42v2.06A9 9 0 0 0 14 3.23z"
          />
        </svg>
      )}
    </button>
  );
}
