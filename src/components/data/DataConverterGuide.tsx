import { t } from '../../lib/i18n';

function Bullet({ children }: { children: string }) {
  return (
    <li className="flex gap-2">
      <span className="mt-[7px] size-1 shrink-0 rounded-full bg-faint" aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}

export function DataConverterGuide() {
  return (
    <section className="mt-4 rounded-[24px] border border-line bg-surface/60 p-5 sm:p-6">
      <h2 className="text-[13px] font-medium text-ink">
        {t('About the data converter', '关于数据格式转换')}
      </h2>
      <p className="mt-2 max-w-[760px] text-[11.5px] leading-relaxed text-muted">
        {t(
          'Convert between the formats used for configuration and tabular data. Everything runs locally in your browser; files are never uploaded.',
          '在配置数据与表格数据常用的四种格式之间转换。所有处理都在浏览器本地完成，文件不会上传。',
        )}
      </p>

      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="text-[12px] font-medium text-ink">{t('Conversion rules', '转换规则')}</h3>
          <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted">
            <Bullet>
              {t(
                'CSV input: the delimiter can be auto-detected, and the first row can be treated as headers.',
                'CSV 输入：可自动检测分隔符，首行可选择作为表头。',
              )}
            </Bullet>
            <Bullet>
              {t(
                'CSV output: an array of objects becomes a table with a header row. A single object becomes one row, and an array of single values becomes one column.',
                'CSV 输出：对象数组生成带表头的表格；单个对象作为一行，单值数组作为一列。',
              )}
            </Bullet>
            <Bullet>
              {t(
                'JSON, YAML and Properties keep their nesting when converted between each other.',
                'JSON、YAML 与 Properties 之间互相转换时会保留嵌套结构。',
              )}
            </Bullet>
            <Bullet>
              {t(
                'Properties is a flat key/value format: nested keys use dots and array items use indexes.',
                'Properties 是扁平键值格式：嵌套键用点号，数组项用索引。',
              )}
            </Bullet>
          </ul>
        </div>

        <div>
          <h3 className="text-[12px] font-medium text-ink">{t('Files and shortcuts', '文件与操作')}</h3>
          <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted">
            <Bullet>
              {t(
                'Upload a file to detect its format automatically, or paste text directly.',
                '上传文件会自动识别格式，也可以直接粘贴文本。',
              )}
            </Bullet>
            <Bullet>
              {t(
                'Copy the result, or download it with the matching extension.',
                '结果可一键复制，或下载为对应扩展名的文件。',
              )}
            </Bullet>
            <Bullet>
              {t(
                'Swap formats to convert the output back; CSV header and delimiter settings follow automatically.',
                '使用交换按钮可反向转换；CSV 的表头与分隔符设置会自动匹配。',
              )}
            </Bullet>
            <Bullet>
              {t(
                'Press Ctrl/⌘ + Enter to convert, and use the delimiter and header controls when reading CSV.',
                '按 Ctrl/⌘ + Enter 转换；读取 CSV 时可调整分隔符与表头选项。',
              )}
            </Bullet>
          </ul>
        </div>
      </div>

      <p className="mt-4 text-[10px] leading-relaxed text-faint">
        {t(
          'The input limit is 2,000,000 characters. No data leaves your browser.',
          '输入上限为 2,000,000 字符，数据不会离开浏览器。',
        )}
      </p>
    </section>
  );
}
