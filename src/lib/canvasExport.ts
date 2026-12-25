export function encodeCanvas(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Canvas export failed'))),
      type,
      0.95,
    );
  });
}

export async function chartBlob(svg: SVGSVGElement, png: boolean, scale = 2) {
  if (document.fonts?.status === 'loading') await document.fonts.ready;
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.removeAttribute('class');
  copy.querySelectorAll('[data-value-labels] [visibility=hidden]').forEach((node) => node.remove());
  copy.querySelectorAll('[style]').forEach((node) => node.removeAttribute('style'));
  const { embedChartFonts } = await import('./chartFontExport');
  await embedChartFonts(copy);
  const blob = new Blob([new XMLSerializer().serializeToString(copy)], {
    type: 'image/svg+xml;charset=utf-8',
  });
  if (!png) return blob;
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth * scale;
    canvas.height = image.naturalHeight * scale;
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await encodeCanvas(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}
