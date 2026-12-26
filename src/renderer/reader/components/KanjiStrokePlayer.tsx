import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';

interface KanjiStrokePlayerProps {
  character: string;
  viewBox: string;
  paths: string[];
}

/** Milliseconds spent drawing one stroke. Kept brisk but legible. */
const STROKE_MS = 290;

/**
 * KanjiVG paths are stroke centre-lines (stroke, not fill), so drawing each
 * stroke with a dash offset gives a true stroke-order animation.
 */
export function KanjiStrokePlayer({ character, viewBox, paths }: KanjiStrokePlayerProps) {
  const total = paths.length;
  const reduceMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );
  const [progress, setProgress] = useState(reduceMotion ? total : 0);
  const [playing, setPlaying] = useState(!reduceMotion && total > 0);
  const [runNonce, setRunNonce] = useState(0);
  const progressRef = useRef(progress);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number | null>(null);
  const startProgressRef = useRef(0);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    if (!playing || total === 0) return;
    if (progressRef.current >= total) {
      progressRef.current = 0;
      startProgressRef.current = 0;
      setProgress(0);
    } else {
      startProgressRef.current = progressRef.current;
    }
    startRef.current = null;
    const tick = (now: number) => {
      if (startRef.current === null) startRef.current = now;
      const elapsed = now - startRef.current;
      const next = Math.min(total, startProgressRef.current + elapsed / STROKE_MS);
      progressRef.current = next;
      setProgress(next);
      if (next < total) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setPlaying(false);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [playing, total, runNonce]);

  const playPause = useCallback(() => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (progressRef.current >= total) {
      progressRef.current = 0;
      setProgress(0);
    }
    setPlaying(true);
  }, [playing, total]);

  const replay = useCallback(() => {
    progressRef.current = 0;
    setProgress(0);
    setPlaying(true);
    setRunNonce((value) => value + 1);
  }, []);

  const step = useCallback(
    (direction: -1 | 1) => {
      setPlaying(false);
      const current = Math.min(progressRef.current, total);
      const next =
        direction < 0
          ? Math.max(0, Math.ceil(current - 0.0001) - 1)
          : Math.min(total, Math.floor(current) + 1);
      progressRef.current = next;
      setProgress(next);
    },
    [total],
  );

  const shown = Math.min(total, Math.ceil(progress - 0.0001));
  const currentStroke = progress > 0 ? Math.min(total, Math.floor(progress) + 1) : 0;

  return (
    <div className="kanji-player">
      <div className="kanji-stage" aria-label={`Animated stroke order for ${character}`}>
        <svg
          viewBox={viewBox}
          className="kanji-svg"
          role="img"
          aria-label={`Stroke order for ${character}: ${shown} of ${total} strokes shown`}
        >
          <g className="kanji-guide" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {paths.map((d, index) => (
              <path key={`guide-${index}`} d={d} />
            ))}
          </g>
          <g className="kanji-strokes" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {paths.map((d, index) => {
              const amount = Math.min(1, Math.max(0, progress - index));
              if (amount <= 0) return null;
              return (
                <path
                  key={`stroke-${index}`}
                  d={d}
                  pathLength={1}
                  className={`kanji-stroke ${amount < 1 ? 'is-current' : ''}`}
                  style={{ strokeDasharray: 1, strokeDashoffset: 1 - amount }}
                />
              );
            })}
          </g>
        </svg>
        <div className="kanji-stroke-badge" aria-hidden="true">
          {currentStroke > 0 ? `${currentStroke} / ${total}` : `0 / ${total}`}
        </div>
      </div>
      <div className="kanji-controls">
        <button
          type="button"
          className="icon-btn kanji-ctrl"
          onClick={() => step(-1)}
          disabled={shown <= 0}
          aria-label="Previous stroke"
          title="Previous stroke"
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm kanji-play-btn"
          onClick={playPause}
          aria-label={playing ? 'Pause stroke order' : 'Play stroke order'}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
          {playing ? 'Pause' : shown >= total ? 'Play again' : 'Play'}
        </button>
        <button
          type="button"
          className="icon-btn kanji-ctrl"
          onClick={() => step(1)}
          disabled={shown >= total}
          aria-label="Next stroke"
          title="Next stroke"
        >
          <ChevronRight size={16} />
        </button>
        <button
          type="button"
          className="icon-btn kanji-ctrl"
          onClick={replay}
          aria-label="Replay stroke order"
          title="Replay animation"
        >
          <RotateCcw size={15} />
        </button>
      </div>
    </div>
  );
}
