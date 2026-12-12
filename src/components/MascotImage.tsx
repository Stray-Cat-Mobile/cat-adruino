import { useState } from 'react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackType?: 'cat' | 'wiring';
}

export function ResilientImage({ src, alt, className = '', fallbackType = 'cat' }: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    if (fallbackType === 'wiring') {
      return (
        <div
          role="img"
          aria-label={alt}
          className={`flex flex-col items-center justify-center bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary p-4 ${className}`}
        >
          <svg viewBox="0 0 240 120" className="w-full max-w-[220px] h-auto" aria-hidden="true">
            <rect x="12" y="20" width="76" height="80" rx="6" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="2" />
            <text x="50" y="58" textAnchor="middle" fontSize="11" fontFamily="Fira Code, monospace" fill="currentColor">ESP32</text>
            <text x="50" y="74" textAnchor="middle" fontSize="9" fontFamily="Fira Code, monospace" fill="currentColor">GPIO4 · 3V3</text>
            <path d="M88 42 H154" stroke="#15803D" strokeWidth="2.5" />
            <path d="M88 60 H154" stroke="currentColor" strokeWidth="2.5" strokeDasharray="4 2" />
            <path d="M88 78 H154" stroke="#6E7B87" strokeWidth="2.5" />
            <rect x="112" y="38" width="20" height="8" rx="2" fill="#B45309" />
            <rect x="154" y="28" width="72" height="64" rx="6" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="2" />
            <text x="190" y="58" textAnchor="middle" fontSize="11" fontFamily="Fira Code, monospace" fill="currentColor">DHT22</text>
            <text x="190" y="74" textAnchor="middle" fontSize="9" fontFamily="Fira Code, monospace" fill="currentColor">10kΩ Pull-up</text>
          </svg>
        </div>
      );
    }

    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container ${className}`}
      >
        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
          smart_toy
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
