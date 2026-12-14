import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { cn, uid } from '../../lib/utils';
import { AlertIcon, CheckIcon, InfoIcon } from '../icons';
import { t } from '../../lib/i18n';

type ToastTone = 'info' | 'success' | 'error';

interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

interface ToastApi {
  push: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider');
  return context;
}

const toneIcon = {
  info: InfoIcon,
  success: CheckIcon,
  error: AlertIcon,
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<string, number>());

  const remove = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const push = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = uid();
      setItems((current) => [...current.slice(-2), { id, message, tone }]);
      const timer = window.setTimeout(() => remove(id), 4200);
      timers.current.set(id, timer);
    },
    [remove],
  );

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((timer) => window.clearTimeout(timer));
      map.clear();
    };
  }, []);

  const api = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-[90] flex flex-col items-center gap-2 px-4 lg:bottom-8"
        role="region"
        aria-live="polite"
        aria-label={t('Notifications', '通知')}
      >
        {items.map((item) => {
          const Icon = toneIcon[item.tone];
          return (
            <div
              key={item.id}
              className={cn(
                'animate-rise pointer-events-auto flex max-w-md items-center gap-2.5 rounded-full border py-2.5 pr-5 pl-4 text-[13px] shadow-float',
                'border-line bg-raised text-ink',
              )}
            >
              <span
                className={cn(
                  'flex size-5 shrink-0 items-center justify-center rounded-full',
                  item.tone === 'error' && 'bg-danger/10 text-danger',
                  item.tone === 'success' && 'bg-success/10 text-success',
                  item.tone === 'info' && 'bg-sunken text-muted',
                )}
              >
                <Icon size={13} />
              </span>
              <span className="leading-snug">{item.message}</span>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
