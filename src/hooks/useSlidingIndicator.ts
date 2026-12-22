'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';

export interface SlidingRect {
  left: number;
  top: number;
  width: number;
  height: number;
  ready: boolean;
}

type ItemMap = Map<string | number, HTMLButtonElement>;

export function useSlidingIndicator(activeKey: string | number) {
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<ItemMap>(new Map());
  const [animate, setAnimate] = useState(false);
  const [rect, setRect] = useState<SlidingRect>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    ready: false,
  });

  const measure = useCallback(() => {
    const container = containerRef.current;
    const el = itemRefs.current.get(activeKey);
    if (!container || !el) return;
    setRect({
      left: el.offsetLeft,
      top: el.offsetTop,
      width: el.offsetWidth,
      height: el.offsetHeight,
      ready: true,
    });
  }, [activeKey]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(measure);
    return () => window.cancelAnimationFrame(raf);
  }, [measure]);

  useEffect(() => {
    if (!rect.ready || animate) return;
    const raf = window.requestAnimationFrame(() => setAnimate(true));
    return () => window.cancelAnimationFrame(raf);
  }, [rect.ready, animate]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    const el = itemRefs.current.get(activeKey);
    if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [activeKey, measure]);

  const registerRef = useCallback(
    (key: string | number) => (el: HTMLButtonElement | null) => {
      if (el) {
        itemRefs.current.set(key, el);
      } else {
        itemRefs.current.delete(key);
      }
    },
    []
  );

  const indicatorStyle: CSSProperties = {
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
    opacity: rect.ready ? 1 : 0,
    transition: animate
      ? 'transform 220ms cubic-bezier(0.23, 1, 0.32, 1), width 220ms cubic-bezier(0.23, 1, 0.32, 1), height 220ms cubic-bezier(0.23, 1, 0.32, 1)'
      : 'none',
  };

  return { containerRef, registerRef, indicatorStyle, ready: rect.ready };
}