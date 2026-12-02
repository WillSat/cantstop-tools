import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import {
  formatChmodCommand,
  formatOctalMode,
  hasSpecialBits,
  isWorldWritable,
  symbolicCharacters,
} from '../../lib/chmod';
import { IconButton } from '../ui/IconButton';
import { Button } from '../ui/Button';
import { AlertIcon, CopyIcon } from '../icons';

interface ChmodResultProps {
  mode: number;
  className?: string;
  onCopy: (label: string, value: string) => void;
}

export function ChmodResult({ mode, className, onCopy }: ChmodResultProps) {
  const octal = formatOctalMode(mode);
  const characters = symbolicCharacters(mode);
  const symbolic = characters.map(({ char }) => char).join('');
  const command = formatChmodCommand(mode);
  const specials = [
    { on: (mode & 0o4000) !== 0, label: 'setuid' },
    { on: (mode & 0o2000) !== 0, label: 'setgid' },
    { on: (mode & 0o1000) !== 0, label: 'sticky' },
  ].filter((special) => special.on);
  const worldWritable = isWorldWritable(mode);
  const octalLabel = t('Octal mode', '八进制模式');
  const symbolicLabel = t('Symbolic permissions', '符号表示');
  const commandLabel = t('chmod command', 'chmod 命令');

  return (
    <section
      className={cn(
        'overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel',
        className,
      )}
    >
      <div className="border-b border-line px-5 py-3.5">
        <h2 className="text-[13px] font-medium text-ink">{t('Result', '结果')}</h2>
      </div>

      <div className="p-4 sm:p-5">
        <p className="sr-only" aria-live="polite">
          {t(`Mode ${octal}, ${symbolic}`, `权限 ${octal}，${symbolic}`)}
        </p>

        <div className="rounded-2xl border border-line bg-sunken/40 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="mono-label">{t('Octal', '八进制')}</span>
              <p className="mt-1.5 font-mono text-[clamp(1.9rem,5.5vw,2.4rem)] leading-none tracking-[0.08em] text-ink">
                {octal}
              </p>
            </div>
            <IconButton label={t('Copy octal mode', '复制八进制模式')} onClick={() => onCopy(octalLabel, octal)}>
              <CopyIcon size={14} />
            </IconButton>
          </div>

          <div className="mt-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="mono-label">{t('Symbolic', '符号表示')}</span>
              <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 font-mono text-[clamp(1.05rem,3.2vw,1.4rem)] font-medium leading-none">
                <span className="text-faint">{characters[0].char}</span>
                {[1, 4, 7].map((start) => (
                  <span key={start} className="inline-flex">
                    {characters.slice(start, start + 3).map((item, index) => (
                      <span
                        key={index}
                        className={item.special ? 'text-accent' : 'text-ink'}
                      >
                        {item.char}
                      </span>
                    ))}
                  </span>
                ))}
              </p>
            </div>
            <IconButton
              label={t('Copy symbolic permissions', '复制符号表示')}
              onClick={() => onCopy(symbolicLabel, symbolic)}
            >
              <CopyIcon size={14} />
            </IconButton>
          </div>

          {hasSpecialBits(mode) ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {specials.map((special) => (
                <span
                  key={special.label}
                  className="rounded-full border border-accent/30 bg-accent-soft px-2 py-0.5 font-mono text-[8.5px] tracking-[0.06em] text-ink"
                >
                  {special.label}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {worldWritable ? (
          <p className="mt-3 flex items-start gap-1.5 rounded-xl border border-warn/30 bg-warn/10 px-3 py-2 text-[10px] leading-relaxed text-warn">
            <AlertIcon size={12} className="mt-0.5 shrink-0" />
            {t(
              'World-writable: any user can modify this file or directory.',
              '所有人可写：任意用户都可以修改该文件或目录。',
            )}
          </p>
        ) : null}

        <div className="mt-5">
          <span className="mono-label">{t('Command', '命令')}</span>
          <div className="mt-2 rounded-xl border border-line bg-sunken/40 p-2.5">
            <code className="block break-all px-1 pb-2 font-mono text-[12.5px] leading-relaxed text-ink">
              {command}
            </code>
            <Button
              size="sm"
              className="w-full"
              icon={<CopyIcon size={13} />}
              onClick={() => onCopy(commandLabel, command)}
            >
              {t('Copy command', '复制命令')}
            </Button>
          </div>
        </div>

        <p className="mt-3 text-[9.5px] leading-relaxed text-faint">
          {t(
            'The leading dash marks a regular file.',
            '开头的短横线表示普通文件。',
          )}
        </p>
      </div>
    </section>
  );
}
