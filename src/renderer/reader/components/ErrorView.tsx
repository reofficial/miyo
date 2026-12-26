import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  PenLine,
  ScanText,
  SearchX,
  ShieldAlert,
} from 'lucide-react';
import type { CaptureInfo } from '@shared/types';

interface ErrorViewProps {
  title: string;
  message: string;
  code?: string;
  info?: CaptureInfo;
  imageDataUrl?: string;
  hasSession: boolean;
  onRetryCapture: () => void;
  onManual: () => void;
  onBack?: () => void;
  onLanguageSettings: () => void;
}

export function ErrorView({
  title,
  message,
  code,
  info,
  imageDataUrl,
  hasSession,
  onRetryCapture,
  onManual,
  onBack,
  onLanguageSettings,
}: ErrorViewProps) {
  const languageMissing = code === 'OCR_LANGUAGE_MISSING';
  const preview = imageDataUrl || info?.imageDataUrl;
  const dims =
    info?.selection && info.selection.width > 0
      ? `${Math.round(info.selection.width)} × ${Math.round(info.selection.height)}`
      : '';

  return (
    <div className="error-view">
      <div className={`error-card ${preview ? 'has-preview' : ''}`}>
        {preview ? (
          <div className="error-preview">
            <div className="error-preview-head">
              <span className="overline">What Miyo saw</span>
              {dims && <span className="scan-dims">{dims}</span>}
            </div>
            <div className="error-image-wrap">
              <img src={preview} alt="The captured selection" draggable={false} />
              <span className="error-image-fade" />
            </div>
            {code && (
              <span className="error-code">
                {code.replace(/_/g, ' ').toLowerCase()}
              </span>
            )}
          </div>
        ) : (
          <div className="error-art">
            <span className="error-art-ring ring-one" />
            <span className="error-art-ring ring-two" />
            {languageMissing ? <ShieldAlert size={34} strokeWidth={1.7} /> : <SearchX size={34} strokeWidth={1.7} />}
          </div>
        )}

        <div className="error-copy">
          <div className="overline error-overline">
            <AlertTriangle size={12} />
            Capture interrupted
          </div>
          <h2 className="error-title">{title}</h2>
          <p className="error-message">{message}</p>

          <div className="error-actions">
            {languageMissing ? (
              <button type="button" className="btn btn-primary" onClick={onLanguageSettings}>
                <ExternalLink size={15} />
                Open Windows language settings
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={onRetryCapture}>
                <ScanText size={15} />
                Try capturing again
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={onManual}>
              <PenLine size={14} />
              Type or paste text
            </button>
            {languageMissing && (
              <button type="button" className="btn btn-secondary" onClick={onRetryCapture}>
                <ScanText size={14} />
                Try again
              </button>
            )}
            {hasSession && onBack && (
              <button type="button" className="btn btn-ghost" onClick={onBack}>
                <ArrowLeft size={14} />
                Back to last reading
              </button>
            )}
          </div>

          {languageMissing ? (
            <div className="error-tip">
              In Windows Settings, add <strong>日本語 (Japanese)</strong> under Language &amp; region and make
              sure its optional <strong>Optical character recognition</strong> feature is installed. Then try
              again.
            </div>
          ) : (
            <div className="error-tip">
              For best results, select tightly around the text and avoid including too much background. You
              can always fix OCR mistakes after it opens.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
