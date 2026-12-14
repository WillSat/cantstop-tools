import type { ButtonHTMLAttributes, Ref } from 'react';
import { cn } from '../../lib/utils';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: 'sm' | 'md';
  tone?: 'default' | 'danger';
  ref?: Ref<HTMLButtonElement>;
}

export function IconButton({
  label,
  size = 'md',
  tone = 'default',
  className,
  children,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-transparent text-muted transition-colors duration-200',
        'hover:border-line hover:bg-sunken hover:text-ink',
        tone === 'danger' && 'hover:border-danger/25 hover:bg-danger/10 hover:text-danger',
        size === 'md' ? 'size-10' : 'size-9',
        'disabled:pointer-events-none disabled:opacity-35',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
