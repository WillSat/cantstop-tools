import { useTimestamp } from '../hooks/useTimestamp';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { ToolGuide } from '../components/common/ToolGuide';
import { TimestampInput } from '../components/timestamp/TimestampInput';
import { TimestampResults } from '../components/timestamp/TimestampResults';
import { t } from '../lib/i18n';
import { copyText } from '../lib/clipboard';

export function TimestampPage() {
  const timestamp = useTimestamp();
  const toast = useToast();

  usePageMeta(
    t('Timestamp Converter · Cantstop Tools', '时间戳转换 · Cantstop Tools'),
    t(
      'Convert Unix timestamps to and from ISO 8601, local time, RFC 2822 and other standard date formats, in seconds or milliseconds.',
      'Unix 时间戳与 ISO 8601、本地时间、RFC 2822 等标准日期格式互相转换，支持秒与毫秒。',
    ),
  );

  const copyRow = async (label: string, value: string) => {
    const ok = await copyText(value);
    toast.push(
      ok
        ? t(`Copied: ${label}`, `已复制：${label}`)
        : t('Copy failed. Please select it manually.', '复制失败，请手动选择'),
      ok ? 'success' : 'error',
    );
  };

  return (
    <div className="container-page pb-16 pt-4 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('Timestamp Converter', '时间戳转换')} />

      <section className="mt-4 sm:mt-8 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <TimestampInput
            mode={timestamp.mode}
            value={timestamp.value}
            error={timestamp.error}
            zone={timestamp.zone}
            offset={timestamp.offset}
            onModeChange={timestamp.setMode}
            onValueChange={timestamp.setValue}
            onNow={timestamp.useNow}
            onClear={timestamp.clear}
          />
          <TimestampResults
            className="border-t border-line lg:border-l lg:border-t-0"
            result={timestamp.result}
            hasError={Boolean(timestamp.error)}
            onCopy={(label, value) => void copyRow(label, value)}
          />
        </div>
      </section>

      <ToolGuide id="timestamp" />
    </div>
  );
}
