import { t } from '../../lib/i18n';

type PdfTab = 'pages' | 'images' | 'protect';
type Copy = readonly [string, string];

interface PdfGuideContent {
  title: Copy;
  intro: Copy;
  items: Copy[];
  note?: Copy;
}

const GUIDES: Record<PdfTab, PdfGuideContent> = {
  pages: {
    title: ['How to use Pages & metadata', '页面与元数据使用说明'],
    intro: [
      'Open a PDF to inspect its metadata, page count and thumbnails, then edit pages in batches.',
      '打开 PDF 即可查看元数据、页数与页面缩略图，并批量编辑页面。',
    ],
    items: [
      [
        'Open a PDF to see its metadata and page thumbnails. Encrypted files ask for their password first.',
        '打开 PDF 即可查看元数据与页面缩略图；加密文件会先要求输入密码。',
      ],
      [
        'Select pages, then rotate, mirror, convert to black and white, or delete them as a batch.',
        '选中页面后，可批量旋转、镜像、黑白化或删除。',
      ],
      [
        'Add pages from another PDF or from images. Export creates a new PDF and leaves the original untouched.',
        '可从其他 PDF 或图片添加页面；导出会生成新 PDF，不改动原文件。',
      ],
    ],
    note: [
      'Mirror and black-and-white operations re-render the affected pages as high-resolution images, so their text is no longer selectable. Rotation keeps the original text layer.',
      '镜像与黑白化会把相关页面重新渲染为高分辨率图片，因此这些页面的文字不再可选；旋转会保留原始文字层。',
    ],
  },
  images: {
    title: ['How to use Images', '图片互转使用说明'],
    intro: [
      'Convert images to PDF, or split every PDF page into a PNG image.',
      '把图片合并为 PDF，或把 PDF 的每一页拆分为 PNG 图片。',
    ],
    items: [
      [
        'Images to PDF places one image per A4 page in the order shown. Use the up and down buttons to reorder.',
        '多图合并为 PDF 时，每张图片占一页 A4，按列表顺序排列；可用上下按钮调整顺序。',
      ],
      [
        'PDF to images renders every page as a PNG and downloads them in a ZIP.',
        'PDF 分解为多图会把每一页渲染为 PNG，并打包为 ZIP 下载。',
      ],
      [
        'Transparent images are placed on a white page background.',
        '透明图片会放在白色页面背景上。',
      ],
    ],
  },
  protect: {
    title: ['How to use Protect', '加解密使用说明'],
    intro: [
      'Add AES-256 password protection to a PDF, or remove the password from an encrypted file.',
      '为 PDF 添加 AES-256 密码，或移除加密文件的密码。',
    ],
    items: [
      [
        'Drop a PDF, then choose Add password or Remove password. Removing protection requires the current password.',
        '拖入 PDF 后选择“添加密码”或“移除密码”；移除保护需要输入当前密码。',
      ],
      [
        'The password is required to open the PDF and cannot be recovered if lost.',
        '打开 PDF 需要密码；密码丢失后无法找回。',
      ],
      [
        'Decrypted files are downloaded without protection. Encrypt them again if needed.',
        '解密后的文件不再受密码保护；如需保护请重新加密。',
      ],
    ],
  },
};

export function PdfGuide({ active }: { active: PdfTab }) {
  const guide = GUIDES[active];
  return (
    <section className="mt-4 rounded-[24px] border border-line bg-surface/60 p-5 sm:p-6">
      <h2 className="text-[13px] font-medium text-ink">{t(...guide.title)}</h2>
      <p className="mt-2 max-w-[760px] text-[11.5px] leading-relaxed text-muted">
        {t(...guide.intro)}
      </p>
      <ul className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-muted">
        {guide.items.map((item) => (
          <li key={item[0]} className="flex gap-2">
            <span
              className="mt-[7px] size-1 shrink-0 rounded-full bg-faint"
              aria-hidden="true"
            />
            <span>{t(...item)}</span>
          </li>
        ))}
      </ul>
      {guide.note ? (
        <p className="mt-4 text-[10px] leading-relaxed text-faint">{t(...guide.note)}</p>
      ) : null}
    </section>
  );
}
