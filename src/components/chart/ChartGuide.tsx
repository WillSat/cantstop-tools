import { useMemo, useState } from 'react';
import { readCells, type ChartType } from '../../lib/chart';
import {
  changeKind,
  chartGroups,
  chartName,
  dataFormat,
  guideSample,
  purpose,
} from '../../lib/chartGuide';
import { prepareFigure, type Figure, type UpdateFigure } from '../../lib/chartFigure';
import { t } from '../../lib/i18n';
import { CheckIcon, CloseIcon, InfoIcon } from '../icons';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { ChartIcon } from './ChartIcons';
import { ChartPlot } from './ChartPlot';

export function KindPicker({
  value,
  select,
}: {
  value: ChartType;
  select: (type: ChartType) => void;
}) {
  return (
    <div className="chart-kinds" role="group" aria-label={t('Chart type', '图表类型')}>
      {chartGroups.map((group) => (
        <div key={group.name[0]} className="kind-section">
          <h3>{t(group.name[0], group.name[1])}</h3>
          {group.types.map((type) => (
            <button
              key={type}
              aria-pressed={value === type}
              title={purpose(type)}
              onClick={() => select(type)}
            >
              <ChartIcon type={type} />
              <span>{chartName(type)}</span>
              {value === type && <CheckIcon size={13} className="kind-check" />}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export function ChartGuide({ f, set, close }: { f: Figure; set: UpdateFigure; close: () => void }) {
  const [type, choose] = useState(f.type);
  const example = useMemo(() => guideSample(type), [type]);
  const data = useMemo(() => prepareFigure(example), [example]);
  const patch = changeKind(f, type);
  const match = prepareFigure({ ...f, ...patch });
  const rows = readCells(example.input).data.slice(0, 4);
  return (
    <Dialog open onClose={close} labelledBy="pick-chart-title" className="plot-guide max-w-[920px]">
      <div className="flex items-center justify-between gap-2">
        <h2 id="pick-chart-title" className="text-lg font-semibold">
          {t('Choose a chart', '选图指南')}
        </h2>
        <Button
          variant="ghost"
          size="sm"
          aria-label={t('Close', '关闭')}
          onClick={close}
          icon={<CloseIcon size={18} />}
        />
      </div>
      <div className="guide-content">
        <div>
          <p className="mb-3 text-sm text-muted">
            {t(
              'Choose what you want to show. Previewing leaves your work unchanged.',
              '按研究目的选图。预览不会更改当前工程。',
            )}
          </p>
          <KindPicker value={type} select={choose} />
          <select
            className="guide-select"
            aria-label={t('Explore charts', '浏览图表')}
            value={type}
            onChange={(e) => choose(e.target.value as ChartType)}
          >
            {chartGroups.map((group) => (
              <optgroup key={group.name[0]} label={t(group.name[0], group.name[1])}>
                {group.types.map((key) => (
                  <option key={key} value={key}>
                    {chartName(key)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="min-w-0" aria-live="polite">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold">{chartName(type)}</h3>
            <span className="plot-badge">{t('Simulated data', '模拟数据')}</span>
          </div>
          <p className="my-2 text-sm text-muted">{purpose(type)}</p>
          <div className="overflow-hidden rounded-xl border border-line bg-white p-1">
            {typeof data !== 'string' && (
              <ChartPlot ref={null} f={example} d={data} onNote={() => {}} />
            )}
          </div>
          <h4 className="mt-3 text-sm font-medium">{t('Data layout', '数据怎么填')}</h4>
          <p className="my-2 text-[13px] text-muted">{dataFormat(example)}</p>
          <div className="overflow-auto rounded-lg border border-line">
            <table className="w-full text-center font-mono text-xs">
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i} className={i ? 'border-t border-line' : 'bg-sunken'}>
                    {row.map((v, j) => (
                      <td className="whitespace-nowrap px-2 py-1" key={j}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="guide-footer flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
        <p className="mr-auto flex flex-1 items-start gap-2 text-xs leading-relaxed text-muted">
          <InfoIcon size={16} className="mt-0.5 shrink-0" />
          <span>
            {typeof match === 'string' && <span className="block text-danger">{match}</span>}
            {t(
              'Trying a sample replaces this figure. Undo brings it back.',
              '试用示例会替换当前图表，可通过撤销恢复。',
            )}
          </span>
        </p>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            set(example);
            close();
          }}
        >
          {t('Try example', '试用示例')}
        </Button>
        <Button
          size="sm"
          disabled={typeof match === 'string'}
          onClick={() => {
            if (type !== f.type) set(patch);
            close();
          }}
        >
          {t('Use my data', '使用当前数据')}
        </Button>
      </div>
    </Dialog>
  );
}
