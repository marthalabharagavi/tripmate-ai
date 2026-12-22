import { useState } from 'react';
import { Compass } from 'lucide-react';

interface DestinationImageProps {
  src: string;
  alt: string;
  className?: string;
  caption?: string;
}

export function DestinationImage({ src, alt, className = '', caption }: DestinationImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-[#0F4C5C]/15 via-[#E4E2DC]/60 to-[#FAF9F7] text-[#0F4C5C] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Compass className="h-8 w-8 opacity-60" strokeWidth={1.5} />
        {caption ? <span className="mt-2 text-xs font-medium text-[#4A525A]">{caption}</span> : null}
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
