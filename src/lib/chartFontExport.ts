import stix from '../assets/fonts/plot/STIXGeneral.woff2?url';
import stixBold from '../assets/fonts/plot/STIXGeneralBol.woff2?url';
import dejavu from '../assets/fonts/plot/DejaVuSans.woff2?url';
import dejavuBold from '../assets/fonts/plot/DejaVuSans-Bold.woff2?url';
import stixLicense from '../assets/fonts/plot/LICENSE_STIX?raw';
import dejavuLicense from '../assets/fonts/plot/LICENSE_DEJAVU?raw';

const faces = [
  { name: 'STIXGeneral', regular: stix, bold: stixBold, license: stixLicense },
  { name: 'DejaVu Sans', regular: dejavu, bold: dejavuBold, license: dejavuLicense },
];

async function fontData(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw Error('Font asset unavailable');
  const bytes = await response.arrayBuffer();
  if (new DataView(bytes).getUint32(0) !== 0x774f4632) throw Error('Invalid WOFF2');
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([bytes], { type: 'font/woff2' }));
  });
}

// SVG images have no access to page styles or external font resources. Embed
// only the weights used by text in this snapshot, also for PNG rasterization.
export async function embedChartFonts(svg: SVGSVGElement) {
  const rules: Promise<string>[] = [];
  const licenses = new Set<string>();
  const used = new Set<string>();
  for (const text of svg.querySelectorAll('text')) {
    const family = text.closest('[font-family]')?.getAttribute('font-family');
    const face = faces.find(({ name }) => family?.startsWith('"' + name + '"'));
    if (!face) continue;
    const weight =
      Number(text.closest('[font-weight]')?.getAttribute('font-weight')) >= 600 ? 700 : 400;
    const url = weight === 700 ? face.bold : face.regular;
    if (used.has(url)) continue;
    used.add(url);
    licenses.add(face.license);
    rules.push(
      fontData(url).then(
        (data) =>
          '@font-face{font-family:"' +
          face.name +
          '";font-weight:' +
          weight +
          ';src:url(' +
          data +
          ') format("woff2")}',
      ),
    );
  }
  if (!rules.length) return;
  const style = document.createElementNS(svg.namespaceURI, 'style');
  style.textContent = (await Promise.all(rules)).join('\n');
  const metadata = document.createElementNS(svg.namespaceURI, 'metadata');
  metadata.textContent = [...licenses].join('\n');
  svg.prepend(metadata, style);
}
