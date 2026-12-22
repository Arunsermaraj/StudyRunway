'use client';

import { useEffect, useState } from 'react';

export function useAnimatedMount(isOpen: boolean, exitDurationMs = 150) {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    }

    setIsVisible(false);
    const timer = window.setTimeout(() => {
      setShouldRender(false);
    }, exitDurationMs);

    return () => window.clearTimeout(timer);
  }, [isOpen, exitDurationMs]);

  return { shouldRender, isVisible };
}