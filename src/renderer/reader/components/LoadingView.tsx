import { Check, Lightbulb, Loader2 } from 'lucide-react';
import type { CaptureInfo } from '@shared/types';

interface LoadingViewProps {
  info: CaptureInfo | null;
  imageDataUrl?: string;
}

export function LoadingView({ info, imageDataUrl }: LoadingViewProps) {
  const dims =
    info?.selection && info.selection.width > 0
      ? `${Math.round(info.selection.width)} × ${Math.round(info.selection.height)}`
      : '';
  return (
    <div className="loading-view">
      <div className="loading-visual">
        <div className="scan-card">
          <div className="scan-card-head">
            <span className="overline">Screen capture</span>
            {dims && <span className="scan-dims">{dims}</span>}
          </div>
          {imageDataUrl ? (
            <div className="scan-image-wrap">
              <img src={imageDataUrl} alt="The Japanese text you selected" draggable={false} />
              <span className="scan-corner tl" />
              <span className="scan-corner tr" />
              <span className="scan-corner bl" />
              <span className="scan-corner br" />
              <span className="scan-beam" />
            </div>
          ) : (
            <div className="scan-placeholder">
              <span className="scan-placeholder-jp">見読</span>
              <span className="scan-placeholder-en">Capturing your selection</span>
            </div>
          )}
          <div className="scan-card-foot">
            <span className="scan-live-dot" />
            Capture secured
            <span className="scan-foot-sep">·</span>
            Reading locally on your PC
          </div>
        </div>
      </div>

      <div className="loading-copy">
        <div className="overline loading-overline">One moment</div>
        <h2 className="loading-title">Reading your selection</h2>
        <p className="loading-lead">
          Miyo is finding the characters, working out where the words begin and end, and getting your
          passage ready to explore.
        </p>

        <ol className="loading-steps">
          <li className="is-done">
            <span className="loading-step-mark">
              <Check size={13} strokeWidth={2.6} />
            </span>
            <span className="loading-step-copy">
              <strong>Captured from your screen</strong>
              <span>Your selection is safely in hand.</span>
            </span>
          </li>
          <li className="is-active">
            <span className="loading-step-mark">
              <Loader2 size={14} strokeWidth={2.3} className="spin" />
            </span>
            <span className="loading-step-copy">
              <strong>Recognising Japanese text</strong>
              <span>Local OCR runs on this PC — nothing is uploaded.</span>
            </span>
          </li>
          <li>
            <span className="loading-step-mark" />
            <span className="loading-step-copy">
              <strong>Arranging words &amp; sentences</strong>
              <span>Then hover words and click a sentence to explore.</span>
            </span>
          </li>
        </ol>

        <div className="loading-tip">
          <Lightbulb size={14} />
          <span>Tip: whole sentences give Sensei more context to work with.</span>
        </div>
      </div>
    </div>
  );
}
