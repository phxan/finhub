/**
 * Bundles the Vite production build (`dist/`) into a single self-contained HTML file
 * at `gas/FinHub_App.html` ready to be pasted into Google Apps Script (HtmlService).
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');
const outPath = path.join(root, 'gas', 'FinHub_App.html');

if (!fs.existsSync(indexHtmlPath)) {
  console.error('Missing dist/index.html. Run `npm run build` first.');
  process.exit(1);
}

let html = fs.readFileSync(indexHtmlPath, 'utf8');

// Remove relative favicon / manifest links that don't exist in GAS HtmlService
html = html.replace(/<link[^>]+href="\.\/(favicon\.svg|icon-192\.png|apple-touch-icon\.png|manifest\.webmanifest)"[^>]*>\s*/g, '');

// Inline all stylesheet links pointing to ./assets/*.css
html = html.replace(/<link[^>]+rel="stylesheet"[^>]+href="(\.\/assets\/[^"]+\.css)"[^>]*>/g, (_, relPath) => {
  const cssFile = path.join(distDir, relPath.replace(/^\.\//, ''));
  const css = fs.readFileSync(cssFile, 'utf8');
  return `<style>\n${css}\n</style>`;
});

// Inline all module scripts pointing to ./assets/*.js (escape </script> safely)
html = html.replace(/<script[^>]+src="(\.\/assets\/[^"]+\.js)"[^>]*><\/script>/g, (_, relPath) => {
  const jsFile = path.join(distDir, relPath.replace(/^\.\//, ''));
  const js = fs.readFileSync(jsFile, 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script type="module">\n${js}\n</script>`;
});

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');

const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built ${outPath} (${sizeKb} KB)`);
