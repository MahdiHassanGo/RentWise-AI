'use client';

import { useState } from 'react';
import { ViewfinderBrackets } from './motion-primitives';

export function PropertyGallery({
  title,
  imageUrls,
}: {
  title: string;
  imageUrls: string[];
  isSynthetic?: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const activeSrc = imageUrls[selected] ?? imageUrls[0] ?? '/images/properties/apt-1.jpg';

  return (
    <div className="space-y-3">
      <div className="rw-viewfinder relative aspect-[3/2] w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] shadow-[var(--shadow-card)]">
        <ViewfinderBrackets color="var(--brand-cream)" />
        <img
          src={activeSrc}
          alt={`${title} residence photo ${selected + 1}`}
          className="h-full w-full object-cover transition-opacity duration-200"
        />
        <span className="absolute bottom-3 left-3 max-w-[calc(100%-24px)] truncate rounded-md bg-[#131B2E]/85 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
          Illustrative Residence Photo · Confirm finishes with provider
        </span>
      </div>

      {imageUrls.length > 1 && (
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {imageUrls.map((src, idx) => (
            <button
              key={`${src}-${idx}`}
              type="button"
              onClick={() => setSelected(idx)}
              aria-label={`View photo ${idx + 1}`}
              aria-current={selected === idx}
              className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 cursor-pointer transition-[border-color,opacity,transform] duration-150 ${
                selected === idx
                  ? 'border-[var(--accent-teal-strong)] opacity-100'
                  : 'border-[var(--border-subtle)] opacity-70 hover:opacity-100'
              }`}
            >
              <img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
