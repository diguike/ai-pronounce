'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export type PlayStatus = 'idle' | 'loading' | 'playing';

// 单例 Audio 元素：点击只改 src 再 play()，不为每个词建实例。
// 播放发生在用户点击的同步调用栈里，满足移动端手势要求，无需解锁 hack。
export function usePlayer() {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [status, setStatus] = useState<PlayStatus>('idle');

  useEffect(() => {
    const a = new Audio();
    a.preload = 'none';
    ref.current = a;
    const onPlaying = () => setStatus('playing');
    const reset = () => {
      setStatus('idle');
      setActiveId(null);
    };
    const onWaiting = () => setStatus('loading');
    a.addEventListener('playing', onPlaying);
    a.addEventListener('waiting', onWaiting);
    a.addEventListener('ended', reset);
    a.addEventListener('error', reset);
    return () => {
      a.pause();
      a.removeEventListener('playing', onPlaying);
      a.removeEventListener('waiting', onWaiting);
      a.removeEventListener('ended', reset);
      a.removeEventListener('error', reset);
    };
  }, []);

  const play = useCallback((src: string, id: string) => {
    const a = ref.current;
    if (!a) return;
    a.src = src;
    a.currentTime = 0;
    setActiveId(id);
    setStatus('loading');
    a.play().catch(() => {
      setStatus('idle');
      setActiveId(null);
    });
  }, []);

  return { play, activeId, status };
}
