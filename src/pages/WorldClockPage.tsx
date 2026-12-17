import { useState, useEffect, useMemo } from 'react';
import { ToolPage, CopyResult, field, label, panel } from '../components/common/ToolPage';
import { Button } from '../components/ui/Button';
import { IconButton } from '../components/ui/IconButton';
import { CloseIcon, PlusIcon } from '../components/icons';
import { getLanguage, t } from '../lib/i18n';
import { wallTime, meetingInstants } from '../lib/time/worldClock';

const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
const cities: Record<string, string> = {
  'Asia/Shanghai': '上海 / 北京',
  'Asia/Hong_Kong': '香港',
  'Asia/Taipei': '台北',
  'Asia/Tokyo': '东京',
  'Asia/Seoul': '首尔',
  'Asia/Singapore': '新加坡',
  'Asia/Kolkata': '加尔各答',
  'Asia/Dubai': '迪拜',
  'Asia/Bangkok': '曼谷',
  'Europe/London': '伦敦',
  'Europe/Berlin': '柏林',
  'Europe/Paris': '巴黎',
  'Europe/Moscow': '莫斯科',
  'America/New_York': '纽约',
  'America/Los_Angeles': '洛杉矶',
  'America/Chicago': '芝加哥',
  'America/Toronto': '多伦多',
  'America/Vancouver': '温哥华',
  'Australia/Sydney': '悉尼',
  'Pacific/Auckland': '奥克兰',
};
const allZones = [
  ...new Set([
    local,
    'UTC',
    ...Object.keys(cities),
    ...(Intl.supportedValuesOf?.('timeZone') ?? []),
  ]),
];
function city(zone: string) {
  const name = zone.split('/').at(-1)!.replaceAll('_', ' ');
  return getLanguage() === 'zh' && cities[zone] ? cities[zone] : name;
}
const initialZones = [
  ...new Set([local, 'Asia/Shanghai', 'Europe/London', 'America/New_York', 'Asia/Tokyo']),
].slice(0, 4);
const hour = 3600000;
function savedZones() {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem('cantstop-world-zones') || 'null');
    if (Array.isArray(stored) && stored.length && stored.every((zone) => allZones.includes(zone)))
      return [...new Set<string>(stored)];
  } catch {
    /* Storage is optional. */
  }
  return initialZones;
}

export function WorldClockPage() {
  const [zones, setZones] = useState(savedZones);
  const [zone, setZone] = useState(zones[0]);
  const [add, setAdd] = useState('');
  const [now, setNow] = useState(Date.now);
  const [fixed, setFixed] = useState<number | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const instant = fixed ?? now;
  const value = draft ?? wallTime(instant, zone).slice(0, 16);
  const options = useMemo(() => meetingInstants(value, zone), [value, zone]);
  useEffect(() => {
    if (fixed !== null) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [fixed]);
  function changeZones(next: string[]) {
    setZones(next);
    if (!next.includes(zone)) {
      setZone(next[0]);
      setDraft(null);
    }
    try {
      localStorage.setItem('cantstop-world-zones', JSON.stringify(next));
    } catch {
      /* Session only. */
    }
  }
  function choose(time: number | null) {
    setDraft(null);
    setNow(Date.now());
    setFixed(time);
  }
  const zoneOptions = useMemo(
    () =>
      allZones
        .filter((z) => !zones.includes(z))
        .map((z) => (
          <option key={z} value={z}>
            {city(z)} · {z}
          </option>
        )),
    [zones],
  );
  const summary = zones
    .map(
      (z) => city(z) + ' · ' + wallTime(instant, z).replace('T', ' ').slice(0, 16) + ' (' + z + ')',
    )
    .join('\n');
  return (
    <ToolPage
      guide={t(
        'Choose a reference zone and enter a meeting time. Each column represents the same instant across cities. Select another hour to shift the meeting. Shading marks 09:00–18:00 in each city. Times follow the browser’s time zone rules.',
        '选择基准时区并输入会议时间。每列对应同一时刻，点选其他时间可整体平移。底色标示各地 09:00 至 18:00，夏令时按浏览器时区数据换算。',
      )}
    >
      <div className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-medium">
            <span
              className={'size-2 rounded-full ' + (fixed === null ? 'bg-accent' : 'bg-faint')}
            />
            {fixed === null ? t('Live clocks', '实时时钟') : t('Meeting time', '会议时间')}
          </h2>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => choose(null)}
              disabled={fixed === null}
            >
              {t('Now', '回到现在')}
            </Button>
            <CopyResult text={options.length ? summary : ''} />
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={label}>
            {t('Reference time zone', '基准时区')}
            <select
              className={field}
              value={zone}
              onChange={(e) => {
                setDraft(null);
                setZone(e.target.value);
              }}
            >
              {zones.map((z) => (
                <option key={z} value={z}>
                  {city(z)} · {z}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            {t('Meeting date and time', '会议日期与时间')}
            <input
              className={field}
              type="datetime-local"
              min="1900-01-01T00:00"
              max="9999-12-31T23:59"
              value={value}
              onChange={(e) => {
                const next = e.target.value;
                setDraft(next);
                setFixed(meetingInstants(next, zone)[0] ?? instant);
              }}
            />
          </label>
        </div>
        {!options.length ? (
          <p role="alert" className="mt-4 text-sm text-danger">
            {t(
              'Enter a valid time. The clock may skip this time when daylight saving starts.',
              '请输入有效时间，夏令时切换可能会跳过这个时刻。',
            )}
          </p>
        ) : (
          <>
            {options.length > 1 && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                {t('Repeated local time', '此时刻出现两次')}
                {options.map((v, i) => (
                  <Button
                    size="sm"
                    key={v}
                    variant={Math.floor(instant / 60000) === v / 60000 ? 'primary' : 'secondary'}
                    onClick={() => choose(v)}
                  >
                    {i ? t('Later', '较晚') : t('Earlier', '较早')}
                  </Button>
                ))}
              </div>
            )}
            <div className="mt-5 divide-y divide-line border-y border-line">
              {zones.map((z) => {
                const stamp = wallTime(instant, z);
                const offset = new Intl.DateTimeFormat('en', {
                  timeZone: z,
                  timeZoneName: 'shortOffset',
                })
                  .formatToParts(instant)
                  .find((p) => p.type === 'timeZoneName')?.value;
                return (
                  <section
                    key={z}
                    className="grid min-w-0 items-center gap-3 py-4 lg:grid-cols-[16rem_minmax(0,1fr)_2.5rem]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="wrap-anywhere font-medium">{city(z)}</h3>
                        <p className="text-xs text-muted">{offset}</p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="text-xl font-medium tracking-tight">{stamp.slice(11)}</p>
                        <p className="text-xs text-muted">{stamp.slice(0, 10)}</p>
                      </div>
                      <IconButton
                        className="lg:hidden"
                        disabled={zones.length === 1}
                        label={t('Remove ', '移除') + city(z)}
                        onClick={() => changeZones(zones.filter((v) => v !== z))}
                      >
                        <CloseIcon size={16} />
                      </IconButton>
                    </div>
                    <div className="grid grid-cols-5 gap-1 sm:grid-cols-9">
                      {Array.from({ length: 9 }, (_, i) => {
                        const time = instant + (i - 4) * hour;
                        const slot = wallTime(time, z);
                        const h = Number(slot.slice(11, 13));
                        return (
                          <button
                            type="button"
                            key={i}
                            title={slot.replace('T', ' ')}
                            aria-label={city(z) + ' ' + slot.replace('T', ' ')}
                            onClick={() => choose(time)}
                            className={
                              'min-h-10 rounded-lg text-xs tabular-nums hover:ring-1 hover:ring-accent ' +
                              (Math.abs(i - 4) > 2 ? 'hidden sm:block ' : '') +
                              (i === 4
                                ? 'bg-ink text-paper'
                                : h >= 9 && h < 18
                                  ? 'bg-accent/15 text-ink'
                                  : 'bg-sunken/50 text-muted')
                            }
                          >
                            {slot.slice(11, 16)}
                          </button>
                        );
                      })}
                    </div>
                    <IconButton
                      className="max-lg:hidden"
                      disabled={zones.length === 1}
                      label={t('Remove ', '移除') + city(z)}
                      onClick={() => changeZones(zones.filter((v) => v !== z))}
                    >
                      <CloseIcon size={16} />
                    </IconButton>
                  </section>
                );
              })}
            </div>
          </>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <select
            className={field + ' flex-1 sm:max-w-sm'}
            aria-label={t('Time zone to add', '待添加时区')}
            value={add}
            onChange={(e) => setAdd(e.target.value)}
          >
            <option value="">{t('Choose a city or zone', '选择城市或时区')}</option>
            {zoneOptions}
          </select>
          <Button
            variant="secondary"
            icon={<PlusIcon size={16} />}
            disabled={!add}
            onClick={() => {
              changeZones([...zones, add]);
              setAdd('');
            }}
          >
            {t('Add', '添加')}
          </Button>
        </div>
      </div>
    </ToolPage>
  );
}
