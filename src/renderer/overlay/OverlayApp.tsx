import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloverMark } from '../shared/CloverMark';

interface Point {
  x: number;
  y: number;
}

interface Selection {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MIN_SIZE = 8;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function selectionFrom(a: Point | null, b: Point | null): Selection | null {
  if (!a || !b) return null;
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

export function OverlayApp() {
  const params = new URLSearchParams(window.location.search);
  const displayId = Number(params.get('displayId') || 0);
  const cursorDisplayId = Number(params.get('cursorDisplayId') || 0);
  const [isCursorDisplay, setIsCursorDisplay] = useState(
    !cursorDisplayId || displayId === cursorDisplayId,
  );
  const [hovered, setHovered] = useState(false);
  const [start, setStart] = useState<Point | null>(null);
  const [current, setCurrent] = useState<Point | null>(null);
  const [dragging, setDragging] = useState(false);
  const [completing, setCompleting] = useState(false);
  const doneRef = useRef(false);
  const dragRef = useRef(false);
  const startRef = useRef<Point | null>(null);
  const currentRef = useRef<Point | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    void window.miyoOverlay
      .getDisplayInfo()
      .then((info) => {
        if (!cancelled) setIsCursorDisplay(info.isCursorDisplay);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const cancel = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    dragRef.current = false;
    window.miyoOverlay.cancel();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancel();
      }
    };
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      cancel();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('blur', () => {
      // Focus is managed by the main process; nothing to do here.
    });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('contextmenu', onContextMenu);
    };
  }, [cancel]);

  const pointFromEvent = (event: React.PointerEvent): Point => ({
    x: clamp(event.clientX, 0, window.innerWidth),
    y: clamp(event.clientY, 0, window.innerHeight),
  });

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (doneRef.current || event.button !== 0) return;
    event.preventDefault();
    const point = pointFromEvent(event);
    try {
      rootRef.current?.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    pointerIdRef.current = event.pointerId;
    startRef.current = point;
    currentRef.current = point;
    dragRef.current = true;
    setStart(point);
    setCurrent(point);
    setDragging(true);
    setHovered(true);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) {
      if (!hovered) setHovered(true);
      return;
    }
    const point = pointFromEvent(event);
    currentRef.current = point;
    setCurrent(point);
  };

  const finish = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || doneRef.current) return;
    const end = pointFromEvent(event);
    currentRef.current = end;
    setCurrent(end);
    dragRef.current = false;
    setDragging(false);
    try {
      if (pointerIdRef.current !== null) {
        rootRef.current?.releasePointerCapture(pointerIdRef.current);
      }
    } catch {
      /* ignore */
    }
    const rect = selectionFrom(startRef.current, end);
    if (!rect || rect.width < MIN_SIZE || rect.height < MIN_SIZE) {
      cancel();
      return;
    }
    doneRef.current = true;
    setCompleting(true);
    window.setTimeout(() => {
      window.miyoOverlay.complete({
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      });
    }, 90);
  };

  const onPointerCancel = () => {
    if (doneRef.current) return;
    if (dragRef.current) cancel();
  };

  const selection = useMemo(() => selectionFrom(start, current), [start, current]);
  const showHint = isCursorDisplay || hovered;
  const active = dragging || completing;
  const rect = selection ?? { x: 0, y: 0, width: 0, height: 0 };
  const hasHole = !!selection && (selection.width > 0 || selection.height > 0);

  const shadeStyle = (kind: 'top' | 'left' | 'right' | 'bottom'): React.CSSProperties => {
    if (!hasHole) return kind === 'top' ? { inset: 0 } : { display: 'none' };
    switch (kind) {
      case 'top':
        return { left: 0, top: 0, width: '100%', height: Math.max(0, rect.y) };
      case 'bottom':
        return {
          left: 0,
          top: rect.y + rect.height,
          width: '100%',
          height: Math.max(0, window.innerHeight - rect.y - rect.height),
        };
      case 'left':
        return { left: 0, top: rect.y, width: Math.max(0, rect.x), height: rect.height };
      case 'right':
        return {
          left: rect.x + rect.width,
          top: rect.y,
          width: Math.max(0, window.innerWidth - rect.x - rect.width),
          height: rect.height,
        };
    }
  };

  const labelLeft = clamp(rect.x + rect.width / 2, 70, window.innerWidth - 70);
  const labelTop =
    rect.y + rect.height + 12 + 30 < window.innerHeight
      ? rect.y + rect.height + 12
      : Math.max(12, rect.y - 42);

  return (
    <div
      ref={rootRef}
      className={`overlay ${active ? 'is-active' : ''} ${completing ? 'is-completing' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={onPointerCancel}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="shade" style={shadeStyle('top')} />
      <div className="shade" style={shadeStyle('left')} />
      <div className="shade" style={shadeStyle('right')} />
      <div className="shade" style={shadeStyle('bottom')} />

      {hasHole && (
        <>
          <div className="selection" style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}>
            <span className="corner tl" />
            <span className="corner tr" />
            <span className="corner bl" />
            <span className="corner br" />
            {rect.width > 140 && rect.height > 70 && (
              <span className="selection-scan" aria-hidden="true" />
            )}
          </div>
          {active && (
            <div className="size-pill" style={{ left: labelLeft, top: labelTop }}>
              {Math.round(rect.width)} × {Math.round(rect.height)}
            </div>
          )}
        </>
      )}

      {showHint && !completing && (
        <div className={`hint ${active ? 'hint-active' : ''}`}>
          <span className="hint-seal" aria-hidden="true">
            <CloverMark className="hint-seal-mark" />
          </span>
          <span className="hint-copy">
            <strong>{active ? 'Release to read' : 'Select Japanese text'}</strong>
            <span>{active ? 'Miyo is framing your selection' : 'Drag over a word, sentence, or paragraph'}</span>
          </span>
          <span className="hint-rule" />
          <span className="hint-key">
            <kbd>Esc</kbd>
            <span>cancel</span>
          </span>
        </div>
      )}

      {!active && showHint && (
        <div className="overlay-tip">
          <span className="tip-dot" />
          Works over browsers, PDFs, visual novels, and borderless-windowed games
        </div>
      )}
    </div>
  );
}
