/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   SCS Play â€” Production Build Script
   Bundles + minifies JS & CSS, copies to docs/
   Usage: node scripts/build-prod.mjs
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
import { mkdirSync, rmSync, existsSync, readdirSync, statSync,
         copyFileSync, readFileSync, writeFileSync } from 'fs';
import { resolve, dirname, extname } from 'path';
import { fileURLToPath } from 'url';
import esbuild from 'esbuild';
import { MATERIAL_FILES } from '../js/engine/materialAssets.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const out  = resolve(root, 'docs');

// Clean previous build
if (existsSync(out)) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// â”€â”€ 1. Bundle JS â”€â”€
const jsResult = await esbuild.build({
  entryPoints: { 'app.bundle': resolve(root, 'js/app.js'), legal: resolve(root, 'js/legal.js') },
  bundle: true,
  splitting: true,
  minify: true,
  sourcemap: false,
  format: 'esm',
  charset: 'utf8',
  target: ['es2022'],
  outdir: resolve(out, 'js'),
  chunkNames: 'chunks/[name]-[hash]',
  external: [
    'https://www.gstatic.com/firebasejs/*'  // Firebase loaded from CDN
  ],
  metafile: true,
});

// â”€â”€ 2. Bundle CSS â”€â”€
const cssResult = await esbuild.build({
  entryPoints: [resolve(root, 'css/style.css')],
  bundle: true,
  minify: true,
  outfile: resolve(out, 'css/style.bundle.css'),
  loader: { '.woff2': 'file' },
  assetNames: '../fonts/[name]',
  metafile: true,
});
await esbuild.build({ entryPoints: [resolve(root, 'css/legal.css')], minify: true, outfile: resolve(out, 'css/legal.css') });
await esbuild.build({ entryPoints: [resolve(root, 'css/prism.css')], minify: true, outfile: resolve(out, 'css/prism.css') });
await esbuild.build({ entryPoints: [resolve(root, 'css/arcade-engine.css')], minify: true, outfile: resolve(out, 'css/arcade-engine.css') });
await esbuild.build({ entryPoints: [resolve(root, 'css/play-hub.css')], minify: true, outfile: resolve(out, 'css/play-hub.css') });
await esbuild.build({entryPoints:[resolve(root, 'css/game-detail.css')], bundle:true, external:['../img/*'], minify:true, outfile:resolve(out,'css/game-detail.css')});
await esbuild.build({entryPoints:[resolve(root,'css/finish.css')],bundle:true,external:['../img/*'],minify:true,outfile:resolve(out,'css/finish.css')});
mkdirSync(resolve(out, 'licenses'), { recursive: true });
copyFileSync(resolve(root, 'node_modules/phaser/LICENSE.md'), resolve(out, 'licenses/phaser-MIT.txt'));
writeFileSync(resolve(out, 'licenses/third-party-MIT.txt'), [
  ['EventEmitter3', 'eventemitter3/LICENSE'],
  ['Capacitor App', '@capacitor/app/LICENSE'],
  ['Capacitor Core', '@capacitor/core/LICENSE'],
  ['Capacitor Share', '@capacitor/share/LICENSE'],
].map(([name, file]) => `${name}\n\n${readFileSync(resolve(root, 'node_modules', file), 'utf8')}\n`).join('\n'));

// â”€â”€ 3. Copy static assets â”€â”€
const skip = new Set([
  'node_modules', 'android', 'www', 'docs', '.git', '.github', '.gitignore', 'scripts',
  'package.json', 'package-lock.json', 'capacitor.config.json',
  'js', 'css'  // handled by esbuild
]);

function copyDir(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src)) {
    if (src === root && skip.has(entry)) continue;
    const srcPath  = resolve(src, entry);
    const destPath = resolve(dest, entry);
    if (statSync(srcPath).isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      copyFileSync(srcPath, destPath);
    }
  }
}

copyDir(root, out);

// â”€â”€ 4. Rewrite index.html to use bundled files â”€â”€
let html = readFileSync(resolve(out, 'index.html'), 'utf8');
// Fetch the entry graph together instead of waiting for app.bundle to finish
// before discovering its static chunks. Lazy routes are still demand-loaded.
const jsOutputs = jsResult.metafile.outputs;
const entryOutput = Object.keys(jsOutputs).find(path => jsOutputs[path].entryPoint?.replaceAll('\\', '/').endsWith('js/app.js'));
const initialOutputs = new Set();
function collectStaticImports(path) {
  if (!path || initialOutputs.has(path)) return;
  initialOutputs.add(path);
  for (const item of jsOutputs[path]?.imports || []) {
    if (!item.external && item.kind === 'import-statement') collectStaticImports(item.path);
  }
}
collectStaticImports(entryOutput);
const moduleLinks = [...initialOutputs].map(path =>
  `<link rel="modulepreload" href="${path.replace(/^docs[\\/]/, '').replaceAll('\\', '/')}">`);
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, moduleLinks.join('\n  '));
html = html.replace(
  '<link rel="stylesheet" href="css/style.css">',
  '<link rel="stylesheet" href="css/style.bundle.css">'
);
html = html.replace(
  '<script type="module" src="js/app.js"></script>',
  '<script type="module" src="js/app.bundle.js"></script>'
);
writeFileSync(resolve(out, 'index.html'), html);

// â”€â”€ 5. Rewrite sw.js to cache bundles instead of individual modules â”€â”€
let sw = readFileSync(resolve(out, 'sw.js'), 'utf8');
function outputFiles(result, extension) {
  return Object.keys(result.metafile.outputs).filter(path => path.endsWith(extension))
    .map(path => `./${path.replace(/^docs[\\/]/, '').replaceAll('\\', '/')}`);
}
const bundledAssets = [
  './index.html',
  './privacy-policy.html',
  './terms-of-service.html',
  './css/style.bundle.css',
  './css/legal.css',
  './css/prism.css',
  './css/arcade-engine.css',
  './css/play-hub.css',
  './css/game-detail.css',
  './css/finish.css',
  './licenses/phaser-MIT.txt',
  './licenses/third-party-MIT.txt',
  ...outputFiles(cssResult, '.woff2'),
  ...outputFiles(jsResult, '.js'),
  './manifest.json',
  './img/icon-192.svg',
  './img/icon-512.svg',
  './img/install/icon-180.png',
  './img/install/garden.webp',
  './img/install/arcade.webp',
  ...MATERIAL_FILES.map(file => `./${file}`),
  ...readdirSync(resolve(root, 'img/scenery')).filter(file => /\.(webp|svg)$/.test(file))
    .map(file => `./img/scenery/${file}`),
  './audio/music/tracks.json',
  './audio/music/menu.mp3',
  './audio/music/classic.mp3',
  './audio/music/endless.mp3',
  './audio/music/blitz.mp3',
  './audio/music/competition.mp3'
];
sw = sw.replace(/const ASSETS\s*=\s*\[[\s\S]*?\];/, `const ASSETS = ${JSON.stringify(bundledAssets, null, 2)};`);
writeFileSync(resolve(out, 'sw.js'), sw);

// â”€â”€ 5. Report sizes â”€â”€
const jsSize = [...initialOutputs].reduce((sum, path) => sum + (jsOutputs[path]?.bytes || 0), 0);
const mainJsSize = statSync(resolve(out, 'js/app.bundle.js')).size;
const cssSize = statSync(resolve(out, 'css/style.bundle.css')).size;
const totalJsSize = Object.values(jsOutputs).reduce((sum, file) => sum + file.bytes, 0);
const prismCssSize = statSync(resolve(out, 'css/prism.css')).size;
const arcadeCssSize = statSync(resolve(out, 'css/arcade-engine.css')).size;
const precacheSize = bundledAssets.reduce((sum, asset) => {
  const file = statSync(resolve(out, asset));
  if (!file.isFile()) throw new Error(`Expected a precache file: ${asset}`);
  return sum + file.size;
}, 0);
console.log(`Prism: ${(prismCssSize / 1024).toFixed(1)} KB CSS; all JS ${(totalJsSize / 1024).toFixed(1)} KB; offline cache ${(precacheSize / 1048576).toFixed(2)} MiB (${precacheSize} bytes)`);
if (totalJsSize > 2600 * 1024 || prismCssSize > 20 * 1024 || arcadeCssSize > 12 * 1024 || precacheSize > 16 * 1048576) {
  throw new Error('Engine/offline budget exceeded (2600 KB total JS, 20 KB Prism CSS, 12 KB arcade engine CSS, 16 MB precache)');
}

console.log(`âœ“ JS  initial: ${(jsSize / 1024).toFixed(1)} KB (main ${(mainJsSize / 1024).toFixed(1)} KB, minified)`);
console.log(`âœ“ CSS bundled: ${(cssSize / 1024).toFixed(1)} KB (minified)`);

/* â”€â”€ 6. Bundle Budget Gate â”€â”€
   Hard caps so a regression in JS/CSS size fails the build
   instead of silently shipping bloat. Override via env vars
   SCS_JS_BUDGET_KB / SCS_CSS_BUDGET_KB if a controlled raise
   is needed. */
const jsBudgetKB  = Number(process.env.SCS_JS_BUDGET_KB)  || 480;
const cssBudgetKB = Number(process.env.SCS_CSS_BUDGET_KB) || 255;
const jsKB  = jsSize  / 1024;
const cssKB = cssSize / 1024;
const overruns = [];
if (jsKB  > jsBudgetKB)  overruns.push(`JS  ${jsKB.toFixed(1)} KB > budget ${jsBudgetKB} KB`);
if (cssKB > cssBudgetKB) overruns.push(`CSS ${cssKB.toFixed(1)} KB > budget ${cssBudgetKB} KB`);
if (overruns.length) {
  console.error('\nâœ— Bundle budget exceeded:');
  for (const line of overruns) console.error('  - ' + line);
  console.error('  Either trim code or raise the budget via SCS_JS_BUDGET_KB / SCS_CSS_BUDGET_KB.');
  process.exit(1);
}

console.log('âœ“ Production build complete â†’ docs/');
