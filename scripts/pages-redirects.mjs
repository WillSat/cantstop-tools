/**
 * Cloudflare Pages (legacy product) needs an explicit SPA fallback file.
 * Workers Static Assets handles this through `assets.not_found_handling`
 * in wrangler.jsonc, and rejects the wildcard `_redirects` rule with
 * error 100324, so the file is only generated for Pages builds.
 */
import { writeFileSync } from 'node:fs';

writeFileSync('dist/_redirects', '/* /index.html 200\n');
console.log('✓ dist/_redirects written for Cloudflare Pages');
