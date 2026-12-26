import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';

interface PortalPopoverProps {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  align?: 'left' | 'right';
  className?: string;
  children: React.ReactNode;
}

/**
 * Renders a floating popover into document.body anchored to anchorRef.
 * Prevents clipping inside nested overflow-hidden animated containers.
 */
export function PortalPopover({
  open,
  anchorRef,
  onClose,
  align = 'right',
  className = '',
  children,
}: PortalPopoverProps) {
  const popRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false,
  });

  const updatePosition = () => {
    const anchor = anchorRef.current;
    const pop = popRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const popWidth = pop?.offsetWidth ?? 220;
    const popHeight = pop?.offsetHeight ?? 200;
    const pad = 10;

    let left = align === 'right' ? rect.right - popWidth : rect.left;
    left = Math.max(pad, Math.min(left, window.innerWidth - popWidth - pad));

    let top = rect.bottom + 6;
    if (top + popHeight > window.innerHeight - pad && rect.top - popHeight - 6 >= pad) {
      top = rect.top - popHeight - 6;
    } else if (top + popHeight > window.innerHeight - pad) {
      top = Math.max(pad, window.innerHeight - popHeight - pad);
    }

    setCoords({ top, left, ready: true });
  };

  useLayoutEffect(() => {
    if (!open) {
      setCoords((prev) => ({ ...prev, ready: false }));
      return;
    }
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(raf);
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        popRef.current &&
        !popRef.current.contains(target) &&
        anchorRef.current &&
        !anchorRef.current.contains(target)
      ) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onReposition = () => updatePosition();

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => updatePosition()) : null;
    if (observer && popRef.current) {
      observer.observe(popRef.current);
    }

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
      observer?.disconnect();
    };
  }, [open, onClose, anchorRef]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={popRef}
          initial={{ opacity: 0, scale: 0.96, y: -4 }}
          animate={{ opacity: coords.ready ? 1 : 0, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -4 }}
          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
          style={{
            position: 'fixed',
            top: coords.top,
            left: coords.left,
            zIndex: 100,
          }}
          className={`glass-popover rounded-2xl ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
