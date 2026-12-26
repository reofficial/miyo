import { useId } from 'react';
import { Square, Volume2 } from 'lucide-react';
import { speakText, stopSpeech, useSpeechSnapshot } from '../lib/speech';

interface SpeakButtonProps {
  text: string;
  label?: string;
  /** Optional more specific accessible name/tooltip (visible label stays short). */
  ariaLabel?: string;
  cacheSalt: string;
  onNeedsVoice: () => void;
  notify: (message: string, kind?: 'success' | 'info' | 'error') => void;
  variant?: 'icon' | 'pill';
  className?: string;
}

export function SpeakButton({
  text,
  label,
  ariaLabel,
  cacheSalt,
  onNeedsVoice,
  notify,
  variant = 'icon',
  className = '',
}: SpeakButtonProps) {
  const key = useId();
  const snapshot = useSpeechSnapshot();
  const status = snapshot.key === key ? snapshot.status : 'idle';
  const iconSize = variant === 'pill' ? 13 : 15;

  const handleClick = async () => {
    if (status !== 'idle') {
      stopSpeech();
      return;
    }
    const result = await speakText(key, text, cacheSalt);
    if (result.ok || result.code === 'BUSY') return;
    if (result.code === 'NO_VOICE' || result.code === 'NOT_INSTALLED') {
      notify('Add a Japanese voice in Settings → Voice to hear Miyo read aloud.', 'info');
      onNeedsVoice();
      return;
    }
    notify(result.error || 'Could not play that audio.', 'error');
  };

  const idleLabel = ariaLabel || label || 'Hear pronunciation';
  const accessibleLabel =
    status === 'loading' ? 'Generating audio' : status === 'playing' ? 'Stop audio' : idleLabel;
  const title =
    status === 'loading' ? 'Generating audio…' : status === 'playing' ? 'Stop audio' : idleLabel;

  return (
    <button
      type="button"
      className={`speak-btn speak-btn-${variant} ${status !== 'idle' ? `is-${status}` : ''} ${className}`}
      onClick={() => void handleClick()}
      aria-label={accessibleLabel}
      title={title}
    >
      {status === 'loading' ? (
        <span className="spinner" />
      ) : status === 'playing' ? (
        <Square size={iconSize - 1} fill="currentColor" />
      ) : (
        <Volume2 size={iconSize} />
      )}
      {variant === 'pill' && (
        <span>{status === 'loading' ? 'Generating…' : status === 'playing' ? 'Stop' : label || 'Hear'}</span>
      )}
    </button>
  );
}
