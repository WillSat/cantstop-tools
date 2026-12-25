import { Guide } from './Guide';
import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';

type Copy = readonly [english: string, chinese: string];

interface SectionDef {
  title: Copy;
  items: Copy[];
}

interface GuideDef {
  title: Copy;
  intro: Copy;
  sections: SectionDef[];
  note?: Copy;
  columns?: 1 | 2;
}

const GUIDES = {
  spectrogram: {
    title: ['How to use the spectrogram', '实时声谱图使用说明'],
    intro: [
      'Start the microphone or open an audio file to see a live spectrum and scrolling spectrogram.',
      '打开麦克风或载入音频文件，查看实时频谱与滚动声谱图。',
    ],
    sections: [
      {
        title: ['Input', '输入'],
        items: [
          [
            'Try the 12-second sweep at low volume, or use the mic or drop in an audio file. The test tone sweeps from 100 Hz to 4 kHz and back.',
            '先调低音量，播放 12 秒示例，观察频率从 100 Hz 升至 4 kHz 再回落。也可开启麦克风或拖入音频文件。',
          ],
          [
            'Pause or seek in an audio file. Switching off the microphone freezes the last frame for export. Clear to return to standby.',
            '文件支持暂停和跳转。关闭麦克风会定格最后一帧，方便保存截图。点击清空可回到待机状态。',
          ],
          ['Screenshot saves the current view as a PNG.', '截图按钮会把当前视图保存为 PNG。'],
        ],
      },
      {
        title: ['Display', '显示'],
        items: [
          [
            'Open Settings to change FFT size, smoothing, dB range, frequency range, time window, peak labels and peak hold.',
            '打开设置可调整 FFT 大小、平滑系数、dB 范围、频率范围、时间窗口、峰值标注与峰值保持。',
          ],
          ['Reset peaks clears the held peak markers.', '点击“重置峰值”可清除保持的峰值标记。'],
        ],
      },
    ],
  },
  metronome: {
    title: ['How to use the metronome', '节拍器使用说明'],
    intro: [
      'Set a tempo, choose a click sound and start the metronome.',
      '设置速度、选择音效后启动节拍器。',
    ],
    sections: [
      {
        title: ['Tempo', '速度'],
        items: [
          [
            'Switch between BPM and seconds per beat, then drag the slider or type a value.',
            '可在 BPM 与秒/拍之间切换，然后拖动滑杆或输入数值。',
          ],
          [
            'Press Space to start or stop when focus is not in a field or on a button.',
            '焦点不在输入框或按钮上时，按空格键开始或停止。',
          ],
        ],
      },
      {
        title: ['Sound', '音效'],
        items: [
          [
            'Click one of the three sounds to select and preview it.',
            '点击三种预设音效之一即可选中并试听。',
          ],
        ],
      },
    ],
  },
  encoder: {
    title: ['How to use the encoder', '编码与加密使用说明'],
    intro: [
      'Encode, hash or encrypt text and images locally.',
      '在本地对文本与图片进行编码、哈希或加密。',
    ],
    sections: [
      {
        title: ['Input and operation', '输入与操作'],
        items: [
          [
            'Choose Text or Image input, then an operation: Base64, URL, Hex, MD5, SHA-1, SHA-256, SHA-512 or AES.',
            '选择文本或图片，再选择 Base64、URL、Hex、MD5、SHA-1、SHA-256、SHA-512 或 AES。',
          ],
          [
            'For text, Base64, URL, Hex and AES support Encode / Decode (Encrypt / Decrypt for AES); AES also needs a password.',
            '文本模式下，Base64、URL、Hex 与 AES 支持编码 / 解码（AES 为加密 / 解密）；AES 还需要密码。',
          ],
          ['Hashes are one-way and cannot be decoded.', '哈希是单向的，不能解码。'],
        ],
      },
      {
        title: ['Result', '结果'],
        items: [
          ['Copy or download the output.', '可复制或下载结果。'],
          [
            'Images support Base64 (as a data URL) and hashing; other operations apply to text.',
            '图片支持 Base64（输出 Data URL）与哈希；其他操作适用于文本。',
          ],
          ['Press Ctrl/⌘ + Enter to run the operation.', '按 Ctrl/⌘ + Enter 执行操作。'],
        ],
      },
    ],
  },
  timestamp: {
    title: ['How to use the timestamp converter', '时间戳转换使用说明'],
    intro: [
      'Convert Unix timestamps to readable dates and back.',
      '在 Unix 时间戳与可读日期之间转换。',
    ],
    sections: [
      {
        title: ['Input', '输入'],
        items: [
          ['Choose Timestamp or Date string mode.', '选择时间戳或日期文本模式。'],
          [
            'Automatic detection treats decimal timestamps and absolute values below 100 billion as seconds. Choose the unit manually for ambiguous values.',
            '自动模式将含小数点或绝对值小于 1000 亿的时间戳视为秒。也可以手动指定秒或毫秒。',
          ],
          [
            'Use Now to fill the current time, or pick an example.',
            '点击“当前”填入当前时间，或选择示例。',
          ],
        ],
      },
      {
        title: ['Results', '结果'],
        items: [
          [
            'Results show Unix seconds and milliseconds, ISO 8601, local time and RFC 2822.',
            '结果会显示 Unix 秒与毫秒、ISO 8601、本地时间与 RFC 2822。',
          ],
          ['Copy any row directly.', '可直接复制任意一行。'],
          [
            'A date string without an offset uses the local time zone shown below the input; a string with an explicit offset keeps that instant.',
            '未带时区的日期文本按输入框下方显示的本地时区解释；带明确偏移量的写法按该时刻换算。',
          ],
        ],
      },
    ],
  },
  symbols: {
    title: ['How to use the symbol collection', '特殊符号使用说明'],
    intro: [
      'Browse Unicode symbols by category and click one to copy it.',
      '按分类浏览 Unicode 符号，点击即可复制。',
    ],
    sections: [
      {
        title: ['Browse', '浏览'],
        items: [
          ['Choose a category from the list.', '从列表中选择分类。'],
          ['Switch between Small and Large sizes for display.', '可在小/大两种显示尺寸之间切换。'],
          [
            'Character guides show cap height, x-height and baseline.',
            '字符参考线可显示大写线、x 字高与基线。',
          ],
        ],
      },
      {
        title: ['Copy', '复制'],
        items: [
          ['Click a symbol to copy it.', '点击符号即可复制。'],
          [
            'Copy all copies the whole category at once.',
            '“复制本类”会一次复制当前分类的全部符号。',
          ],
          [
            'Some characters may render differently depending on the font.',
            '部分字符的显示效果会因字体而异。',
          ],
        ],
      },
    ],
  },
  regex: {
    title: ['How to use the regex tester', '正则表达式测试使用说明'],
    intro: [
      'Write a pattern and test text; matching runs in the background.',
      '输入表达式与测试文本，匹配在后台线程运行。',
    ],
    sections: [
      {
        title: ['Pattern and flags', '表达式与标志'],
        items: [
          [
            'Enter a JavaScript regular expression and the text to test.',
            '输入 JavaScript 正则表达式与测试文本。',
          ],
          ['Toggle g, i, m, s, u or v flags as needed.', '按需切换 g、i、m、s、u 或 v 标志。'],
          ['u and v cannot be enabled at the same time.', 'u 与 v 不能同时启用。'],
        ],
      },
      {
        title: ['Results', '结果'],
        items: [
          [
            'See the match count, highlighted preview, indices and capture groups.',
            '可查看匹配数量、高亮预览、索引与捕获组。',
          ],
          ['Copy the matches when you need the raw text.', '需要原始文本时可复制全部匹配。'],
          [
            'Matching starts automatically as you type; it times out after 1.5 s and stops at 500 matches.',
            '输入后会自动开始匹配；超过 1.5 秒会超时，最多返回 500 个匹配。',
          ],
        ],
      },
    ],
  },
  fancyText: {
    title: ['How to use the fancy text generator', '特殊字体生成器使用说明'],
    intro: [
      'Turn plain text into Unicode styles, then copy any result.',
      '把普通文本转换为 Unicode 样式，并复制任意结果。',
    ],
    sections: [
      {
        title: ['Input', '输入'],
        items: [
          ['Type or paste text, or load the sample.', '输入或粘贴文本，也可载入示例。'],
          [
            'The 13 styles are bold, italic, bold italic, script, bold script, fraktur, double-struck, sans, sans bold, monospace, circled, squared and fullwidth.',
            '13 种样式包括粗体、斜体、粗斜体、手写体、粗手写体、哥特体、空心体、无衬线、粗无衬线、等宽体、圆圈、方块与全角。',
          ],
          [
            'Squared only has uppercase forms, so both cases map to the same glyphs.',
            '方块样式只有大写字形，因此大小写会映射到相同字符。',
          ],
        ],
      },
      {
        title: ['Copy', '复制'],
        items: [
          [
            'Copy all prefixes each style with its name so the pasted list is easy to read.',
            '“复制全部”会在每种样式前加上名称，粘贴后的列表更易读。',
          ],
          [
            'Results are plain Unicode text and work in most apps.',
            '结果是普通 Unicode 文本，可用于大多数应用。',
          ],
        ],
      },
    ],
    note: [
      'No custom fonts are loaded; rendering depends on the fonts available on the device.',
      '无需加载自定义字体；显示效果取决于设备上可用的字体。',
    ],
  },
  chmod: {
    title: ['How to use the chmod calculator', 'Chmod 权限计算使用说明'],
    intro: [
      'Set Unix permissions with checkboxes, presets or octal digits.',
      '用勾选、预设或八进制数字设置 Unix 权限。',
    ],
    sections: [
      {
        title: ['Permissions', '权限'],
        items: [
          [
            'Use the permission matrix, presets or octal input; the symbolic notation and chmod command update together.',
            '可使用权限矩阵、预设或八进制输入；符号权限与 chmod 命令会同步更新。',
          ],
          ['Octal accepts 3 or 4 digits from 0 to 7.', '八进制接受 3 或 4 位 0–7 数字。'],
          [
            'Use special bits for setuid, setgid and sticky.',
            '特殊位可设置 setuid、setgid 与 sticky。',
          ],
        ],
      },
      {
        title: ['Result', '结果'],
        items: [
          [
            'Copy the octal value, symbolic permissions or chmod command.',
            '可复制八进制值、符号权限或 chmod 命令。',
          ],
          [
            'The generated command targets a file named “file”; replace it with your own path.',
            '生成的命令默认作用于名为“file”的文件，请替换为你的实际路径。',
          ],
        ],
      },
    ],
  },
  baseConverter: {
    title: ['How to use the base converter', '进制转换使用说明'],
    intro: [
      'Type a number in one base and read its exact value in the others.',
      '在任一进制输入数字，读取其他进制的精确值。',
    ],
    sections: [
      {
        title: ['Input', '输入'],
        items: [
          [
            'Enter a value in binary, octal, decimal, hexadecimal or base 24.',
            '输入二进制、八进制、十进制、十六进制或二十四进制数值。',
          ],
          ['Use a leading minus sign for negative numbers.', '负数使用前导负号。'],
          ['Lowercase letters are accepted.', '接受小写字母。'],
          ['Spaces or underscores can group digits.', '可用空格或下划线分组数字。'],
        ],
      },
      {
        title: ['Precision', '精度'],
        items: [
          [
            'Values use native BigInt and stay exact up to 10,000 digits.',
            '使用原生 BigInt，最多 10,000 位数字且保持精确。',
          ],
          [
            'An invalid digit shows its position; the other fields keep their last valid value.',
            '无效数字会提示所在位置，其他字段保留上一次的有效值。',
          ],
          ['Copy any converted value individually.', '可单独复制任意进制的值。'],
          ['Base 24 uses 0–9 then A–N.', '二十四进制使用 0–9 与 A–N。'],
        ],
      },
    ],
  },
  superResolution: {
    title: ['How to use AI super resolution', 'AI 图片超分辨率使用说明'],
    intro: [
      'Upscale a photo 2× or anime art 4× locally on WebGPU with Real-ESRGAN. The runtime and models are self-hosted and SHA-256 verified; model chunks are cached in your browser.',
      '用 Real-ESRGAN 在 WebGPU 上本地把照片放大 2×、动漫放大 4×。运行时与模型由本站自托管并经 SHA-256 校验，模型会缓存在浏览器中。',
    ],
    sections: [
      {
        title: ['Before you start', '开始之前'],
        items: [
          [
            'WebGPU is required: use a recent Chrome or Edge with hardware acceleration enabled.',
            '需要 WebGPU：请使用支持 WebGPU 且已开启硬件加速的新版 Chrome 或 Edge。',
          ],
          [
            'Choose Photo 2× for photos, or Anime 4× for illustrations and line art.',
            '照片选「照片 2×」，插画与线稿选「动漫 4×」。',
          ],
          [
            'The first run downloads the self-hosted runtime and model chunks, verifies every SHA-256 digest, and caches the model in this browser for later runs.',
            '首次运行会分块下载本站自托管的运行时与模型，校验每个文件的 SHA-256 摘要，并把模型缓存在浏览器中供后续使用。',
          ],
        ],
      },
      {
        title: ['Run and export', '放大与导出'],
        items: [
          [
            'Drop, choose or paste one image, pick a model and press Start upscaling. Only one image is upscaled per run; extra files are ignored with a notice.',
            '拖入、选择或粘贴一张图片，选择模型后点击「开始放大」。每次只放大一张图片，多余文件会被忽略并给出提示。',
          ],
          [
            'Runtime and model preparation run in parallel; progress and Cancel appear next to the Start button.',
            '运行时与模型会并行准备，进度与「取消」显示在开始按钮旁。',
          ],
          [
            'Download the result as a lossless PNG; use Run again for another pass.',
            '结果可下载为无损 PNG；再次处理可点击「重新放大」。',
          ],
        ],
      },
      {
        title: ['Limits and privacy', '限制与隐私'],
        items: [
          [
            'Results must stay within 8192 px per side and 16,777,216 pixels (about 16.8 MP); crop the image first if needed.',
            '结果单边不能超过 8192 px，总像素不能超过 16,777,216（约 16.8 MP）；超出时请先裁剪图片。',
          ],
          [
            'Images never leave this device; only static runtime and model files are fetched from this site.',
            '图片不会离开本机，只会从本站获取静态的运行时与模型文件。',
          ],
          [
            'Clearing offline caches removes cached models; the next run downloads them again.',
            '清除离线缓存会移除已缓存的模型，下次运行时会重新下载。',
          ],
        ],
      },
    ],
    note: [
      'Model weights: SkillSafe Real-ESRGAN x2plus and SkillSafe Real-ESRGAN anime 6B (FP16 ONNX). Attribution and licenses are listed on the About page.',
      '模型权重：SkillSafe Real-ESRGAN x2plus 与 SkillSafe Real-ESRGAN anime 6B（FP16 ONNX）。来源与许可证见「关于」页面。',
    ],
  },
  crontab: {
    title: ['How to use the crontab calculator', 'Crontab 执行时间计算使用说明'],
    intro: [
      'Enter a five-field cron expression to preview its next runs in your local time zone.',
      '输入五字段 cron 表达式，预览本地时区的后续执行时间。',
    ],
    sections: [
      {
        title: ['Expression', '表达式'],
        items: [
          [
            'Expressions use the classic five fields; seconds and year fields are not supported.',
            '表达式使用经典五字段写法，不支持秒与年份字段。',
          ],
          [
            'Lists, ranges, steps, month/weekday names and @daily-style macros are supported.',
            '支持列表、范围、步长、月份/星期名称与 @daily 等宏。',
          ],
          [
            'When both day of month and weekday are restricted, either may match (Vixie cron).',
            '同时限定“日”和“周”时，满足任意一个即匹配（Vixie cron 规则）。',
          ],
          [
            'Invalid field values name the field that needs fixing.',
            '字段取值无效时会指出需要修正的字段。',
          ],
        ],
      },
      {
        title: ['Results', '结果'],
        items: [
          [
            'Up to five upcoming runs are listed with relative day labels (today, tomorrow, in N days).',
            '最多列出接下来 5 次执行时间，并标注今天、明天或“N 天后”等相对日期。',
          ],
          ['Example buttons fill in common schedules.', '示例按钮可快速填入常用计划。'],
        ],
      },
    ],
  },
} satisfies Record<string, GuideDef>;

export type ToolGuideId = keyof typeof GUIDES;

export function ToolGuide({ id }: { id: ToolGuideId }) {
  const guide = GUIDES[id] as GuideDef;
  return (
    <Guide title={t(...guide.title)}>
      <p className="mt-2 max-w-[760px] text-[13px] leading-relaxed text-muted">
        {t(...guide.intro)}
      </p>

      <div className={cn('mt-5 grid gap-6', (guide.columns ?? 2) === 2 && 'sm:grid-cols-2')}>
        {guide.sections.map((section) => (
          <div key={section.title[0]}>
            <h3 className="text-sm font-medium text-ink">{t(...section.title)}</h3>
            <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-muted">
              {section.items.map((item) => (
                <li key={item[0]} className="flex gap-2">
                  <span
                    className="mt-[7px] size-1 shrink-0 rounded-full bg-faint"
                    aria-hidden="true"
                  />
                  <span>{t(...item)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {guide.note ? (
        <p className="mt-4 text-xs leading-relaxed text-faint">{t(...guide.note)}</p>
      ) : null}
    </Guide>
  );
}
