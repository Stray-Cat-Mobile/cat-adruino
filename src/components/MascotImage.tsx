import { useEffect, useRef, useState } from 'react';

export interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackType?: 'cat' | 'wiring';
  loading?: 'eager' | 'lazy';
}

function CatFallbackSvg() {
  return (
    <svg
      viewBox="0 0 96 96"
      className="w-2/3 h-2/3 max-w-[64px] max-h-[64px]"
      aria-hidden="true"
    >
      {/* Ears */}
      <path
        d="M22 38 L24 14 L40 28 Z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M74 38 L72 14 L56 28 Z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Head */}
      <circle
        cx="48"
        cy="54"
        r="26"
        fill="currentColor"
        fillOpacity="0.1"
        stroke="currentColor"
        strokeWidth="3"
      />
      {/* Engineer Goggles */}
      <rect
        x="29"
        y="43"
        width="16"
        height="12"
        rx="4"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="2.5"
      />
      <rect
        x="51"
        y="43"
        width="16"
        height="12"
        rx="4"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="2.5"
      />
      <path d="M45 49 H51" stroke="currentColor" strokeWidth="2.5" />
      {/* Eyes */}
      <circle cx="37" cy="49" r="2.3" fill="currentColor" />
      <circle cx="59" cy="49" r="2.3" fill="currentColor" />
      {/* Nose & Smile */}
      <path d="M45 60 L48 63 L51 60 Z" fill="currentColor" />
      <path
        d="M42 66 Q48 70 54 66"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      {/* Whiskers */}
      <path d="M16 54 H26 M16 61 H26 M70 54 H80 M70 61 H80" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function WiringFallbackSvg() {
  return (
    <svg viewBox="0 0 240 120" className="w-full max-w-[240px] h-auto" aria-hidden="true">
      <rect
        x="10"
        y="18"
        width="80"
        height="84"
        rx="6"
        fill="currentColor"
        fillOpacity="0.1"
        stroke="currentColor"
        strokeWidth="2"
      />
      <text x="50" y="52" textAnchor="middle" fontSize="11" fontFamily="Fira Code, monospace" fill="currentColor">
        ESP32
      </text>
      <text x="50" y="70" textAnchor="middle" fontSize="9" fontFamily="Fira Code, monospace" fill="currentColor">
        3V3 · GPIO4
      </text>
      <path d="M90 36 H152" stroke="#DC2626" strokeWidth="2.5" />
      <path d="M90 58 H152" stroke="#15803D" strokeWidth="2.5" strokeDasharray="4 2" />
      <path d="M90 80 H152" stroke="#4B5563" strokeWidth="2.5" />
      <rect x="111" y="32" width="22" height="8" rx="2" fill="#B45309" />
      <text x="122" y="27" textAnchor="middle" fontSize="8" fontFamily="Fira Code, monospace" fill="#B45309">
        10kΩ
      </text>
      <rect
        x="152"
        y="24"
        width="76"
        height="72"
        rx="6"
        fill="currentColor"
        fillOpacity="0.1"
        stroke="currentColor"
        strokeWidth="2"
      />
      <text x="190" y="56" textAnchor="middle" fontSize="11" fontFamily="Fira Code, monospace" fill="currentColor">
        DHT22
      </text>
      <text x="190" y="72" textAnchor="middle" fontSize="8.5" fontFamily="Fira Code, monospace" fill="currentColor">
        DATA · GND
      </text>
    </svg>
  );
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackType = 'cat',
  loading = 'eager',
}: ResilientImageProps) {
  const [failed, setFailed] = useState<boolean>(() => !src);
  const [loaded, setLoaded] = useState<boolean>(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!src) {
      setFailed(true);
      setLoaded(false);
      return;
    }
    setFailed(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  if (failed) {
    if (fallbackType === 'wiring') {
      return (
        <div
          role="img"
          aria-label={alt}
          className={`flex flex-col items-center justify-center bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary p-4 ${className}`}
        >
          <WiringFallbackSvg />
        </div>
      );
    }

    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container ${className}`}
      >
        <CatFallbackSvg />
      </div>
    );
  }

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={`${className} ${
        loaded ? '' : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
      }`}
    />
  );
}

export const MascotImage = ResilientImage;
