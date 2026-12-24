import { chartName, dataFormat, guideSample } from '../../lib/chartGuide';
import {
  changePairing,
  prepareFigure,
  type Figure,
  type UpdateFigure,
} from '../../lib/chartFigure';
import { t } from '../../lib/i18n';
import { AlertIcon, GridIcon, ArrowRightIcon } from '../icons';
import { Button } from '../ui/Button';

export function PreviewHelp({
  f,
  set,
  message,
  edit,
}: {
  f: Figure;
  set: UpdateFigure;
  message: string;
  edit: (tab: number) => void;
}) {
  const empty = !f.input.trim();
  const resetX = { xLower: '', xUpper: '', xMode: 0 };
  const resetY = { lower: '', upper: '', logY: false };
  const resetBoth = { ...resetX, ...resetY };
  // Only change the settings that block this preview. Keep a valid reference line.
  const works = (patch: Partial<Figure>) => typeof prepareFigure({ ...f, ...patch }) !== 'string';
  const reset = empty
    ? undefined
    : [
        ...(f.lower || f.upper || f.logY ? [resetY] : []),
        ...(f.xLower || f.xUpper || f.xMode ? [resetX] : []),
        ...(f.reference.trim() ? [{ reference: '' }] : []),
        resetBoth,
        { ...resetBoth, reference: '' },
      ].find(works);
  const category = !empty && !reset && f.type === 'scatter' && f.xMode !== 1 && works({ xMode: 1 });
  const axis = !!reset || category;
  const errors = !empty && !axis && !!f.pairedError && works(changePairing(f, 0));
  const Icon = empty ? GridIcon : AlertIcon;
  return (
    <div className="preview-help">
      <span
        className={
          'inline-flex rounded-xl p-3 ' +
          (empty ? 'bg-accent-soft text-accent' : 'bg-danger/10 text-danger')
        }
      >
        <Icon size={22} />
      </span>
      <h3 className="mt-3 font-semibold">
        {empty
          ? t('Start with your data', '从一张表格开始')
          : axis
            ? t('Check the axes', '请检查坐标设置')
            : t('Check the data', '请检查数据格式')}
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-muted" role={empty ? 'status' : 'alert'}>
        {empty ? dataFormat(f) : message}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => edit(axis ? 1 : 0)}>
          {axis ? t('Edit axes', '调整坐标') : t('Edit data', '编辑数据')}
          <ArrowRightIcon size={14} />
        </Button>
        {category ? (
          <Button size="sm" onClick={() => set({ xMode: 1 })}>
            {t('Use category labels', '使用分类 X 轴')}
          </Button>
        ) : reset ? (
          <Button size="sm" onClick={() => set(reset)}>
            {'reference' in reset
              ? t('Reset axes and remove reference', '重置坐标并移除参考线')
              : t('Use auto axes', '恢复自动坐标')}
          </Button>
        ) : errors ? (
          <Button size="sm" onClick={() => set(changePairing(f, 0))}>
            {t('Turn off errors', '关闭误差表示')}
          </Button>
        ) : empty ? (
          <Button size="sm" onClick={() => set(guideSample(f.type))}>
            {t('Try ', '载入') + chartName(f.type) + t(' example', '示例')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
