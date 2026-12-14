import { t } from '../../lib/i18n';

type StudioTab = 'crop' | 'collage' | 'slice' | 'convert';
type Copy = readonly [string, string];

interface GuideContent {
  title: Copy;
  intro: Copy;
  items: Copy[];
}

const GUIDES: Record<StudioTab, GuideContent> = {
  crop: {
    title: ['How to use Crop', '裁剪使用说明'],
    intro: [
      'Crop by preset ratio, exact pixels or perspective correction, then send the result to Format & export.',
      '按固定比例、精确像素或透视校正裁剪图片，然后把结果发送到格式转换。',
    ],
    items: [
      [
        'Open an image and choose Ratio, Pixels or Calibrate mode. Calibrate uses four draggable corners to correct perspective.',
        '打开图片后选择比例、像素或校准模式；校准模式通过拖动四个角校正透视。',
      ],
      [
        'Drag the crop box or its handles to choose the area, or adjust the pixel fields directly.',
        '拖动裁剪框或控制点选择区域，也可以直接修改像素尺寸。',
      ],
      [
        'Continue to export sends a lossless PNG to the Format & export step.',
        '“继续导出”会把无损 PNG 发送到格式转换步骤。',
      ],
    ],
  },
  collage: {
    title: ['How to use Collage', '拼图使用说明'],
    intro: [
      'Arrange images edge-to-edge. Each new image matches the height of a left/right neighbour or the width of an above/below neighbour.',
      '把图片按边沿拼合。新图片会与左右相邻图片等高，或与上下相邻图片等宽。',
    ],
    items: [
      [
        'Add images to the left tray. Drag a thumbnail onto the canvas, or click it to append a copy.',
        '把图片添加到左侧列表；将缩略图拖入画布，或点击缩略图追加。',
      ],
      [
        'New images are scaled proportionally and forced to a full edge. Overlaps are rejected.',
        '新图片会按比例缩放并强制完整贴边，重叠位置会被拒绝。',
      ],
      [
        'While dragging, every other image shows diagonals dividing it into four areas. Drop on the top, right, bottom or left area to attach to that edge.',
        '拖动时，其他图片会显示对角线划分的四个区域。放到上、右、下、左任一区域，就会贴到对应边。',
      ],
      [
        'Select a tile and use Remove selected image under the tray to delete it. The transparent canvas grows from the layout, and smaller sources are upscaled on export.',
        '选中图片后，用左侧列表下方的“删除选中的图片”移除。透明画布按布局扩展，导出时较小的原图会按比例放大。',
      ],
    ],
  },
  slice: {
    title: ['How to use Slice', '切图使用说明'],
    intro: [
      'Choose a square area, then split it into a 2 × 2 or 3 × 3 grid.',
      '选择正方形区域，再切成 2 × 2 或 3 × 3 宫格。',
    ],
    items: [
      [
        'Drag the square selection to move it, or drag its corner handle to resize it. The Size, X and Y fields set it numerically.',
        '拖动正方形选区调整位置，拖动右下角控制点调整大小；也可以用尺寸、X、Y 输入框直接设置数值。',
      ],
      [
        'Keyboard: Tab to the square and use arrow keys to move it (Shift = 10 px steps). Tab to the corner handle and use arrow keys to resize it; Home sets the minimum size.',
        '键盘：Tab 到选区后用方向键移动（按住 Shift 每次 10 像素）；Tab 到右下角控制点后用方向键缩放，Home 回到最小尺寸。',
      ],
      [
        'Pick 2 × 2 or 3 × 3. Each exported piece is an exact square and keeps the source resolution.',
        '选择 2 × 2 或 3 × 3；每块切图都是完全正方形，并保持原图分辨率。',
      ],
      [
        'Slice & continue sends the square PNG pieces to Format & export.',
        '点击“切图并继续导出”，把方形 PNG 发送到格式转换。',
      ],
    ],
  },
  convert: {
    title: ['How to use Format & export', '格式转换与导出说明'],
    intro: [
      'Choose an output format and quality, then convert and download — or download the PNG results directly.',
      '选择输出格式与质量后转换并下载，也可以直接下载 PNG 结果。',
    ],
    items: [
      [
        'Images from Crop, Collage and Slice arrive here. You can also add or paste images directly.',
        '裁剪、拼图与切图的结果会进入这里；也可以直接添加或粘贴图片。',
      ],
      [
        'PNG lossless is the default. Choose another format and quality before converting.',
        '默认选择无损 PNG；转换前可切换其他格式与质量。',
      ],
      [
        'After conversion, download images one by one or pack them into a ZIP. Originals are never overwritten.',
        '转换后可逐张下载，或打包为 ZIP；原图不会被覆盖。',
      ],
      [
        'Stop halts the queue immediately. Unfinished images return to ready so you can retry them, while finished results stay available.',
        '“停止”会立即中止队列：未完成的图片回到待转换状态可再次转换，已完成的结果会保留。',
      ],
      [
        'Direct download saves the current PNG results without converting or re-encoding them.',
        '“直接下载”可跳过转换和重新编码，直接保存当前 PNG 结果。',
      ],
      [
        'Advanced options can preserve EXIF/XMP metadata in JPG or PNG output. GPS data inside EXIF is kept when enabled.',
        '高级选项可在 JPG 或 PNG 输出中保留 EXIF/XMP 元数据；开启后会同时保留 EXIF 中的 GPS 位置信息。',
      ],
    ],
  },
};

export function ImageStudioGuide({ tab }: { tab: StudioTab }) {
  const guide = GUIDES[tab];
  return (
    <section className="mt-4 rounded-[24px] border border-line bg-surface/60 p-5 sm:p-6">
      <h2 className="text-[13px] font-medium text-ink">{t(...guide.title)}</h2>
      <p className="mt-2 max-w-[760px] text-[11.5px] leading-relaxed text-muted">
        {t(...guide.intro)}
      </p>
      <ul className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-muted">
        {guide.items.map((item) => (
          <li key={item[0]} className="flex gap-2">
            <span className="mt-[7px] size-1 shrink-0 rounded-full bg-faint" aria-hidden="true" />
            <span>{t(...item)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
