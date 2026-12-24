import { useImportRequest } from './useImportRequest';
import { useRef } from 'react';
import { openProject, saveProject } from '../../lib/chartProject';
import type { Figure, UpdateFigure } from '../../lib/chartFigure';
import { triggerDownload } from '../../lib/utils';
import { t } from '../../lib/i18n';
import { FileTextIcon, DownloadTrayIcon } from '../icons';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';

export function ProjectActions({ f, set }: { f: Figure; set: UpdateFigure }) {
  const file = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const startRead = useImportRequest(f);
  async function restore(source: File) {
    const isCurrent = startRead();
    try {
      const figure = source.size <= 8e6 && openProject(await source.text());
      if (!isCurrent()) return;
      if (figure) {
        set(figure);
        toast.push(t('Project opened', '工程已打开'), 'success');
        return;
      }
    } catch {
      /* The same recovery applies to invalid and unreadable projects. */
    }
    if (!isCurrent()) return;
    toast.push(
      t(
        'Choose a valid plot project (.json) under 8 MB.',
        '请选择 8 MB 以内的有效绘图工程文件 (.json)。',
      ),
      'error',
    );
  }
  function save() {
    const file = new Blob([saveProject(f)], { type: 'application/json' });
    if (file.size > 8e6) {
      toast.push(
        t('Project exceeds 8 MB. Reduce the input size.', '工程超过 8 MB，请减少输入数据。'),
        'error',
      );
      return;
    }
    triggerDownload(file, 'chart.plot.json');
    toast.push(t('Project download started', '已开始下载工程'), 'success');
  }
  return (
    <div className="project-actions">
      <input
        ref={file}
        hidden
        type="file"
        accept=".json"
        onChange={(e) => {
          const source = e.target.files?.[0];
          if (source) void restore(source);
          e.target.value = '';
        }}
      />
      <Button
        size="sm"
        variant="ghost"
        title={t('Open a saved JSON project', '打开已保存的 JSON 工程')}
        icon={<FileTextIcon size={15} />}
        onClick={() => file.current?.click()}
      >
        {t('Open project', '打开工程')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        title={t('Keep editing later with the JSON file', '下载 JSON 文件，以后可继续编辑')}
        icon={<DownloadTrayIcon size={15} />}
        onClick={save}
      >
        {t('Save project', '保存工程')}
      </Button>
    </div>
  );
}
