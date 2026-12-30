import { useEffect, useState } from 'react';

/**
 * Editorial image with a graceful typographic fallback when a publisher image is
 * missing, blocked, or fails to load. No placeholder is ever fabricated as a photo.
 */
export default function StoryImage({ src, alt = '', category = 'NewsScope', className = '', decorative = false }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    const hidden = decorative || !alt;
    return (
      <div
        className={`relative flex select-none flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-slate-200 via-slate-100 to-slate-300 text-center dark:from-slate-800 dark:via-slate-900 dark:to-slate-800 ${className}`}
        aria-hidden={hidden ? 'true' : undefined}
        role={hidden ? undefined : 'img'}
        aria-label={hidden ? undefined : alt}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-bbc-red/15 blur-2xl"
        />
        <span className="relative inline-block rounded-full bg-bbc-red px-2.5 py-1 font-display text-[10px] font-bold uppercase leading-none tracking-[0.08em] text-white">
          NewsScope
        </span>
        <span className="relative mt-2 max-w-[80%] truncate font-display text-[20px] font-semibold leading-tight tracking-[-0.015em] text-ink-muted dark:text-slate-300">
          {category || 'Latest'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`block object-cover ${className}`}
    />
  );
}
