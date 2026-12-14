import { t } from '../../lib/i18n';
import {
  SUPER_RESOLUTION_MODELS,
  SUPER_RESOLUTION_MODEL_LIST,
  type SuperResolutionModel,
  type SuperResolutionModelId,
} from '../../lib/superres/models';
import { cn, formatBytes } from '../../lib/utils';

function ModelOption({
  model,
  selected,
  disabled,
  onSelect,
}: {
  model: SuperResolutionModel;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'flex flex-col rounded-xl border px-3 py-2.5 text-left transition-colors duration-200',
        selected
          ? 'border-ink bg-ink text-paper'
          : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-sunken/40',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      <span className="text-[12px] font-medium">{t(...model.label)}</span>
      <span
        className={cn('mt-1 text-[9.5px] leading-snug', selected ? 'text-paper/60' : 'text-faint')}
      >
        {t(...model.detail)}
      </span>
    </button>
  );
}

interface ModelPickerProps {
  modelId: SuperResolutionModelId;
  onSelect: (id: SuperResolutionModelId) => void;
  disabled: boolean;
  cached: Partial<Record<SuperResolutionModelId, boolean>>;
}

export function ModelPicker({ modelId, onSelect, disabled, cached }: ModelPickerProps) {
  const spec = SUPER_RESOLUTION_MODELS[modelId];
  return (
    <div className="mt-4">
      <p className="text-[11px] font-medium text-ink">{t('Model', '模型')}</p>
      <div className="mt-2 grid gap-2">
        {SUPER_RESOLUTION_MODEL_LIST.map((model) => (
          <ModelOption
            key={model.id}
            model={model}
            selected={model.id === modelId}
            disabled={disabled}
            onSelect={() => onSelect(model.id)}
          />
        ))}
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-faint">
        {cached[modelId] === true
          ? t('Model cached on this device.', '模型已缓存在本机。')
          : cached[modelId] === false
            ? t(
                `First use downloads ${formatBytes(spec.bytes)} and caches it in this browser.`,
                `首次使用需下载 ${formatBytes(spec.bytes)} 并缓存在浏览器中。`,
              )
            : t('Checking model cache…', '正在检查模型缓存…')}
      </p>
    </div>
  );
}
