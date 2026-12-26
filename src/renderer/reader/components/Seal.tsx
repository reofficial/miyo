import { CloverMark } from '../../shared/CloverMark';

interface SealProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export function Seal({ size = 'md', className = '' }: SealProps) {
  return (
    <span className={`seal seal-${size} ${className}`} aria-hidden="true">
      <CloverMark className="seal-mark" />
    </span>
  );
}
