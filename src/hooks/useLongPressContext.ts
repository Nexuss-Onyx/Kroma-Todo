import { useCallback, useEffect, useRef } from 'react';

export interface ContextAnchor {
  x: number;
  y: number;
}

/**
 * Provides both right-click (onContextMenu) and touch/pointer long-press
 * triggers passing exact viewport coordinates without interfering with
 * scrolling, clicks, or HTML5 drag-and-drop.
 */
export function useLongPressContext(onTrigger: (anchor: ContextAnchor) => void, delayMs = 460) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPosRef = useRef<ContextAnchor | null>(null);
  const triggeredRef = useRef(false);

  const clear = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  }, []);

  useEffect(() => clear, [clear]);

  const onContextMenu = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      clear();
      onTrigger({ x: e.clientX, y: e.clientY });
    },
    [clear, onTrigger]
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.closest('[data-no-longpress="true"]'))
      ) {
        return;
      }
      e.stopPropagation();
      clear();
      triggeredRef.current = false;
      const anchor = { x: e.clientX, y: e.clientY };
      startPosRef.current = anchor;
      timerRef.current = setTimeout(() => {
        triggeredRef.current = true;
        onTrigger(anchor);
      }, delayMs);
    },
    [clear, delayMs, onTrigger]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!startPosRef.current) return;
      const dx = Math.abs(e.clientX - startPosRef.current.x);
      const dy = Math.abs(e.clientY - startPosRef.current.y);
      if (dx > 8 || dy > 8) {
        clear();
      }
    },
    [clear]
  );

  const onPointerUp = useCallback(() => {
    clear();
  }, [clear]);

  const onClickCapture = useCallback((e: React.MouseEvent) => {
    if (triggeredRef.current) {
      e.preventDefault();
      e.stopPropagation();
      triggeredRef.current = false;
    }
  }, []);

  return {
    onContextMenu,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onClickCapture,
  };
}
