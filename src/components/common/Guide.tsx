import type { ReactNode } from 'react';
import { ChevronDownIcon } from '../icons';

export function Guide({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group/guide mt-6 border-t border-line">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm font-medium text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDownIcon
          size={16}
          className="shrink-0 transition-transform group-open/guide:rotate-180"
        />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}
