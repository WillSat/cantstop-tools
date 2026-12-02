import { MathfieldElement } from 'mathlive';
import 'mathlive/static.css';

/**
 * MathLive setup for the calculator route.
 *
 * The stylesheet bundled by `mathlive/static.css` ships the KaTeX fonts
 * (@font-face rules with Vite-resolved asset URLs) and sets the
 * `--ML__static-fonts` flag, which makes MathLive skip its own font loader.
 * That means no CDN / network font request at runtime. Setting the two
 * directories to `null` is a defensive fallback in case the flag is ever not
 * applied before the first mathfield mounts.
 */
MathfieldElement.fontsDirectory = null;
MathfieldElement.soundsDirectory = null;

export { MathfieldElement };
