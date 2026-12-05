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
  imageConverter: {
    title: ['How to use the image converter', '图片格式转换使用说明'],
    intro: [
      'Add images, choose the output format and convert them. Files stay in your browser.',
      '添加图片、选择输出格式后转换，文件不会上传。',
    ],
    sections: [
      {
        title: ['Add images', '添加图片'],
        items: [
          [
            'Drop files, paste from the clipboard, or choose images. HEIC, AVIF, JPEG XL, PNG, WebP and JPG are supported.',
            '拖入文件、从剪贴板粘贴或选择图片；支持 HEIC、AVIF、JPEG XL、PNG、WebP 与 JPG。',
          ],
          [
            'Each image is queued separately. Remove an item before converting if you queued it by mistake.',
            '每张图片单独排队；如果选错了，可在转换前移除。',
          ],
        ],
      },
      {
        title: ['Export', '导出'],
        items: [
          [
            'Pick the output format, compression mode and quality. Lossy quality applies to formats that support it.',
            '选择输出格式、压缩方式与质量；有损质量仅对支持的格式生效。',
          ],
          [
            'Convert the queue, then download images individually or as a ZIP.',
            '转换队列后，可逐张下载，或把整个队列打包为 ZIP。',
          ],
          [
            'For formats without transparency, choose the fill colour for transparent areas.',
            '不支持透明的格式可选择透明区域的填充颜色。',
          ],
        ],
      },
    ],
  },
  imageCropper: {
    title: ['How to use the image cropper', '图片裁剪使用说明'],
    intro: ['Open an image, set a crop area, then export it.', '打开图片、设置裁剪区域后导出。'],
    sections: [
      {
        title: ['Crop', '裁剪'],
        items: [
          ['Choose Ratio, Pixels or Calibrate mode in the right panel.', '在右侧选择比例、像素或校准模式。'],
          ['Drag the crop box to move it and its handles to resize it.', '拖动裁剪框移动，拖动控制点调整大小。'],
          [
            'Calibration mode uses four corners to correct perspective.',
            '校准模式通过四个角点校正透视。',
          ],
        ],
      },
      {
        title: ['Export', '导出'],
        items: [
          [
            'Pick PNG, JPG or WebP and a quality level, then press Export image.',
            '选择 PNG、JPG 或 WebP 与质量后点击导出图片。',
          ],
          [
            'JPG does not support transparency; transparent areas become white.',
            'JPG 不支持透明，透明区域会填充为白色。',
          ],
          ['Use Replace image to start over with another file.', '可用“更换图片”重新选择文件。'],
        ],
      },
    ],
  },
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
            'Use the microphone button for live audio, or import an audio file.',
            '点击麦克风按钮采集实时音频，或导入音频文件。',
          ],
          [
            'Imported files get playback controls for play, pause and seeking.',
            '导入文件后会显示播放、暂停与进度控制。',
          ],
          ['Screenshot saves the current view as a PNG.', '截图按钮会把当前视图保存为 PNG。'],
        ],
      },
      {
        title: ['Display', '显示'],
        items: [
          [
            'Open Settings to change FFT size, dB range, frequency range, peak labels and peak hold.',
            '打开设置可调整 FFT 大小、dB 范围、频率范围、峰值标注与峰值保持。',
          ],
          [
            'Reset peaks clears the held peak markers.',
            '点击“重置峰值”可清除保持的峰值标记。',
          ],
          [
            'The vertical axis is dBFS, relative to full scale, not SPL.',
            '纵轴为 dBFS（相对满量程），不是声压级。',
          ],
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
            'Press Space to start or stop when focus is not in an input.',
            '焦点不在输入框时，按空格键开始或停止。',
          ],
        ],
      },
      {
        title: ['Sound', '音效'],
        items: [
          ['Preview and select one of the three click sounds.', '点击试听并选择三种预设音效之一。'],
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
            'Reversible operations offer Encode / Decode; AES also needs a password.',
            '可逆操作提供编码 / 解码；AES 还需要密码。',
          ],
          ['Hashes are one-way and cannot be decoded.', '哈希是单向的，不能解码。'],
        ],
      },
      {
        title: ['Result', '结果'],
        items: [
          ['Copy or download the output.', '可复制或下载结果。'],
          [
            'Images support Base64 and hashing; other operations apply to text.',
            '图片支持 Base64 与哈希；其他操作适用于文本。',
          ],
          ['Press Ctrl/⌘ + Enter to run the operation.', '按 Ctrl/⌘ + Enter 执行操作。'],
        ],
      },
    ],
  },
  timestamp: {
    title: ['How to use the timestamp converter', '时间戳转换使用说明'],
    intro: ['Convert Unix timestamps to readable dates and back.', '在 Unix 时间戳与可读日期之间转换。'],
    sections: [
      {
        title: ['Input', '输入'],
        items: [
          ['Choose Timestamp or Date string mode.', '选择时间戳或日期文本模式。'],
          [
            'Timestamps accept seconds or milliseconds; date strings accept common formats.',
            '时间戳支持秒或毫秒；日期文本支持常见格式。',
          ],
          ['Use Now to fill the current time, or pick an example.', '点击“当前”填入当前时间，或选择示例。'],
        ],
      },
      {
        title: ['Results', '结果'],
        items: [
          [
            'Results show ISO 8601, RFC 2822 and other formats.',
            '结果会显示 ISO 8601、RFC 2822 等格式。',
          ],
          ['Copy any row directly.', '可直接复制任意一行。'],
          [
            'Dates are interpreted in the local time zone shown below the input.',
            '日期按输入框下方显示的本地时区解释。',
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
          ['Copy all copies the whole category at once.', '“复制本类”会一次复制当前分类的全部符号。'],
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
          ['Matching starts automatically as you type.', '输入后会立即开始匹配。'],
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
            'Styles convert Latin letters into Unicode look-alikes.',
            '样式会把拉丁字母转换为 Unicode 相似字符。',
          ],
          ['Numbers and punctuation may stay unchanged.', '数字与标点可能保持不变。'],
        ],
      },
      {
        title: ['Copy', '复制'],
        items: [
          ['Copy a single style or all styles at once.', '可复制单个样式或全部样式。'],
          [
            'Results are plain Unicode text and work in most apps.',
            '结果是普通 Unicode 文本，可用于大多数应用。',
          ],
        ],
      },
    ],
    note: ['No custom fonts are loaded.', '无需加载自定义字体。'],
  },
  chmod: {
    title: ['How to use the chmod calculator', 'Chmod 权限计算使用说明'],
    intro: [
      'Set Unix permissions with checkboxes, octal digits or symbolic notation.',
      '用勾选、八进制或符号方式设置 Unix 权限。',
    ],
    sections: [
      {
        title: ['Permissions', '权限'],
        items: [
          [
            'Switch between Checkbox, Octal and Symbolic modes; the value stays in sync.',
            '可在勾选、八进制与符号模式之间切换，数值会同步。',
          ],
          ['Octal accepts 3 or 4 digits from 0 to 7.', '八进制接受 3 或 4 位 0–7 数字。'],
          ['Use special bits for setuid, setgid and sticky.', '特殊位可设置 setuid、setgid 与 sticky。'],
        ],
      },
      {
        title: ['Result', '结果'],
        items: [
          [
            'Copy the octal value, symbolic permissions or chmod command.',
            '可复制八进制值、符号权限或 chmod 命令。',
          ],
          ['Common permission presets are available in the editor.', '编辑器中提供常用权限预设。'],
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
        ],
      },
      {
        title: ['Precision', '精度'],
        items: [
          [
            'Values use native BigInt and stay exact at any integer length.',
            '使用原生 BigInt，任意长度整数都精确。',
          ],
          ['Copy any converted value individually.', '可单独复制任意进制的值。'],
          ['Base 24 uses 0–9 then A–N.', '二十四进制使用 0–9 与 A–N。'],
        ],
      },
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
            'Fields are minute, hour, day of month, month and weekday.',
            '字段依次为分、时、日、月、周。',
          ],
          [
            'Lists, ranges, steps, month/weekday names and @daily-style macros are supported.',
            '支持列表、范围、步长、月份/星期名称与 @daily 等宏。',
          ],
          ['Invalid values point to the field that needs fixing.', '无效值会指出需要修正的字段。'],
        ],
      },
      {
        title: ['Results', '结果'],
        items: [
          [
            'The next five runs are listed with today/tomorrow labels.',
            '列出接下来 5 次执行时间，并标注今天/明天。',
          ],
          ['Presets fill in common schedules quickly.', '预设按钮可快速填入常用计划。'],
          ['A server crontab may use a different time zone.', '服务器上的 crontab 可能使用其他时区。'],
        ],
      },
    ],
  },
} satisfies Record<string, GuideDef>;

export type ToolGuideId = keyof typeof GUIDES;

export function ToolGuide({ id }: { id: ToolGuideId }) {
  const guide = GUIDES[id] as GuideDef;
  return (
    <section className="mt-4 rounded-[24px] border border-line bg-surface/60 p-5 sm:p-6">
      <h2 className="text-[13px] font-medium text-ink">{t(...guide.title)}</h2>
      <p className="mt-2 max-w-[760px] text-[11.5px] leading-relaxed text-muted">
        {t(...guide.intro)}
      </p>

      <div className={cn('mt-5 grid gap-6', (guide.columns ?? 2) === 2 && 'sm:grid-cols-2')}>
        {guide.sections.map((section) => (
          <div key={section.title[0]}>
            <h3 className="text-[12px] font-medium text-ink">{t(...section.title)}</h3>
            <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted">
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
        <p className="mt-4 text-[10px] leading-relaxed text-faint">{t(...guide.note)}</p>
      ) : null}
    </section>
  );
}
