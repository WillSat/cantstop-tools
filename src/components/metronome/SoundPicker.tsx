import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import { SOUND_PRESETS, type MetronomeSound } from '../../lib/audio/metronome';

interface SoundPickerProps {
  sound: MetronomeSound;
  onSelect: (sound: MetronomeSound) => void;
}

export function SoundPicker({ sound, onSelect }: SoundPickerProps) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="mono-label">{t('Sound', '音效')}</span>
        <span className="text-[10px] text-faint">{t('Click to preview', '点击试听')}</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {SOUND_PRESETS.map((preset) => {
          const selected = preset.id === sound;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(preset.id)}
              className={cn(
                'flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors sm:p-3.5',
                selected
                  ? 'border-accent/50 bg-accent-soft text-ink'
                  : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink',
              )}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium">{t(preset.labelEn, preset.label)}</span>
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    selected ? 'bg-accent' : 'bg-line-strong',
                  )}
                />
              </span>
              <span className="text-[9.5px] text-faint">
                {t(preset.descriptionEn, preset.description)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
