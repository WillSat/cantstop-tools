import { useState, type ReactNode } from 'react';
import { Button } from '../ui/Button';
import { HeartIcon } from '../icons';
import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import { TipDialog } from './TipDialog';

interface TipButtonProps {
  variant?: 'link' | 'primary' | 'secondary';
  className?: string;
  children?: ReactNode;
}

export function TipButton({ variant = 'secondary', className, children }: TipButtonProps) {
  const [open, setOpen] = useState(false);
  const label = children ?? t('Tip the author', '赞赏作者');

  return (
    <>
      {variant === 'link' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className={cn(
            'inline-flex min-h-9 items-center gap-1.5 px-1 transition-colors hover:text-ink',
            className,
          )}
        >
          <HeartIcon size={11} />
          {label}
        </button>
      ) : (
        <Button
          variant={variant}
          size="sm"
          icon={<HeartIcon size={14} />}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className={className}
        >
          {label}
        </Button>
      )}
      <TipDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
