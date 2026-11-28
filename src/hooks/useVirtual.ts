import { useState, useEffect, useRef, useCallback } from 'react';
import type { UIEvent } from 'react';

export interface UseVirtualOptions {
  totalItems: number;
  itemHeight: number;
  overscan?: number;
}

export function useVirtual({ totalItems, itemHeight, overscan = 5 }: UseVirtualOptions) {
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(400);
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  // Dynamically observe container height changes
  useEffect(() => {
    const el = containerRef.current;
    const updateHeight = () => {
      if (el) {
        setContainerHeight(el.clientHeight || 400);
      }
    };

    updateHeight();

    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateHeight);
      observer.observe(el);
    }
    window.addEventListener('resize', updateHeight);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateHeight);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const onScroll = useCallback((e: UIEvent<HTMLDivElement>) => {
    const nextScrollTop = e.currentTarget.scrollTop;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => {
      setScrollTop(nextScrollTop);
      rafRef.current = null;
    });
  }, []);

  const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
  const endIndex = Math.min(totalItems, Math.floor((scrollTop + containerHeight) / itemHeight) + overscan);

  const translateY = startIndex * itemHeight;
  const totalHeight = totalItems * itemHeight;

  return {
    containerRef,
    onScroll,
    startIndex,
    endIndex,
    translateY,
    totalHeight,
  };
}
