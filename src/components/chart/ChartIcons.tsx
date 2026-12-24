import type { ChartType, SeriesStyle } from '../../lib/chart';

const blue = '#3579ad',
  green = '#26927c',
  orange = '#d57b45';
const icons = {
  line: (
    <>
      <path d="M2 20L11 9L20 13L30 3" stroke={blue} />
      <path d="M2 23L11 17L20 20L30 11" stroke={green} />
    </>
  ),
  scatter: (
    <>
      {[
        [3, 18],
        [8, 13],
        [12, 19],
        [14, 9],
        [19, 12],
        [24, 5],
        [29, 8],
        [22, 17],
      ].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="2.3" fill={i % 3 ? blue : orange} />
      ))}
    </>
  ),
  area: (
    <>
      <path d="M1 23V13L10 5L20 11L31 2V23Z" fill={blue} />
      <path d="M1 23V19L10 14L20 17L31 9V23Z" fill={green} />
    </>
  ),
  bar: (
    <path
      stroke={blue}
      strokeWidth="5"
      strokeLinecap="butt"
      d="M4 23V11M12 23V3M20 23V15M28 23V7"
    />
  ),
  stacked: (
    <g strokeWidth="6" strokeLinecap="butt">
      <path stroke={green} d="M6 23V13M16 23V10M26 23V17" />
      <path stroke={orange} d="M6 12V6M16 9V2M26 16V8" />
    </g>
  ),
  lollipop: (
    <>
      <path stroke={green} d="M5 22V7M16 22V12M27 22V4" />
      {[7, 12, 4].map((y, i) => (
        <circle key={i} cx={5 + i * 11} cy={y} r="3.5" fill={green} />
      ))}
    </>
  ),
  pie: (
    <>
      <path fill={blue} d="M15 1A11 11 0 1 0 26 13H15Z" />
      <path fill={orange} d="M17 1A10 10 0 0 1 27 11H17Z" />
    </>
  ),
  donut: (
    <>
      <circle cx="16" cy="12" r="8.5" stroke={green} strokeWidth="6" />
      <path
        stroke={orange}
        strokeWidth="6"
        strokeLinecap="butt"
        d="M16 3.5A8.5 8.5 0 0 1 24.5 12"
      />
    </>
  ),
  box: (
    <>
      {[blue, orange].map((color, i) => (
        <g key={i} stroke={color} transform={`translate(${8 + i * 16} ${i * 4})`} strokeWidth="1.6">
          <path d="M-3 1H3M0 1V19M-3 19H3" />
          <rect x="-5" y="5" width="10" height="10" fill="var(--surface)" />
          <path d="M-5 10H5" />
        </g>
      ))}
    </>
  ),
  violin: (
    <>
      {[green, blue].map((c, i) => (
        <path
          key={i}
          fill={c}
          transform={i ? 'translate(32 24) rotate(180)' : undefined}
          d="M8 0C10 3 10 8 13 12C18 19 11 19 8 24C5 19 -2 19 3 12C6 8 6 3 8 0"
        />
      ))}
    </>
  ),
  strip: (
    <>
      {[4, 16, 27].map((x, i) =>
        [0, 1, 2, 3].map((j) => (
          <circle
            key={i + '-' + j}
            fill={[blue, green, orange][i]}
            cx={x + (j % 2 ? 2 : -1)}
            cy={3 + j * 5 + (i % 2) * 4}
            r="2"
          />
        )),
      )}
    </>
  ),
  paired: (
    <>
      {[0, 1, 2].map((i) => (
        <g key={i} stroke={[green, blue, orange][i]}>
          <path d={`M5 ${21 - 6 * i}L27 ${3 + 6 * i}`} />
          <circle cx="5" cy={21 - 6 * i} r="1.7" />
          <circle cx="27" cy={3 + 6 * i} r="1.7" />
        </g>
      ))}
    </>
  ),
  mean: (
    <>
      {[blue, green].map((color, i) => (
        <g key={i} stroke={color} transform={`translate(${8 + i * 16} ${i * 6})`}>
          <path d="M-4 2H4M0 2V17M-4 17H4" />
          <circle cy="9" r="3" fill={color} />
        </g>
      ))}
    </>
  ),
  hist: (
    <path
      stroke={green}
      strokeWidth="4"
      strokeLinecap="butt"
      d="M3 23V18M8 23V9M13 23V2M18 23V6M23 23V13M28 23V20"
    />
  ),
  ecdf: (
    <>
      <path stroke={blue} d="M2 22H8V18H13V13H18V6H24V2H30" />
      <path stroke={orange} d="M13 22H20V18H25V12H30" />
    </>
  ),
  heat: (
    <>
      {[blue, green, orange, green, green, blue, blue, orange, orange, blue, green, blue].map(
        (c, i) => (
          <rect
            key={i}
            x={2 + (i % 4) * 7.5}
            y={1 + Math.floor(i / 4) * 7.5}
            width="6.4"
            height="6.4"
            fill={c}
            opacity={i % 3 ? 0.96 : 0.52}
          />
        ),
      )}
    </>
  ),
} satisfies Record<ChartType, React.ReactNode>;
export function ChartIcon({ type }: { type: ChartType }) {
  return (
    <svg
      aria-hidden="true"
      width="32"
      height="24"
      viewBox="0 0 32 24"
      fill="none"
      strokeWidth="2.4"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {icons[type]}
    </svg>
  );
}

const paths = [
  '',
  '',
  'M-4 -4H4V4H-4Z',
  'M0 -5.5L5 4H-5Z',
  'M0 -6L5 0L0 6L-5 0Z',
  'M-5 -4H5L0 5.5Z',
  'M-5 0H5M0 -5V5',
  'M-4 -4L4 4M-4 4L4 -4',
  'M-5 0L-2.5 -4.33H2.5L5 0L2.5 4.33H-2.5Z',
  'M0 -6L1.6 -2L6 -2L2.5 1L4 5L0 2.5L-4 5L-2.5 1L-6 -2H-1.6Z',
  'M-4 -5L5 0L-4 5Z',
  'M4 -5L-5 0L4 5Z',
  'M0 -5.5L5 -1.5L3 4.5H-3L-5 -1.5Z',
  'M0 -5V5M-4.33 -2.5L4.33 2.5M-4.33 2.5L4.33 -2.5',
  'M-5 0H5',
  'M0 -5V5',
];
export function Marker({
  x,
  y,
  style,
  required = false,
}: {
  x: number;
  y: number;
  style: SeriesStyle;
  required?: boolean;
}) {
  const { marker, color, size, solid } = style;
  if (!marker && !required) return null;
  return (
    <g
      transform={`translate(${x} ${y}) scale(${size / 5})`}
      fill={solid ? color : 'white'}
      stroke={color}
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {marker <= 1 ? <circle r="4.3" /> : <path d={paths[marker]} />}
    </g>
  );
}
