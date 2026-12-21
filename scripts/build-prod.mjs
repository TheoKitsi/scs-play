// npm run build:prod bundles the application and offline assets in docs/.
import { mkdirSync, rmSync, existsSync, readdirSync, statSync,
         copyFileSync, readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import esbuild from 'esbuild';
import { MATERIAL_FILES } from '../js/engine/materialAssets.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const out  = resolve(root, 'docs');

// Clean previous build
if (existsSync(out)) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// Bundle JavaScript.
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

// Bundle CSS.
const cssResult = await esbuild.build({
  entryPoints: [resolve(root, 'css/style.css')],
  bundle: true,
  minify: true,
  outfile: resolve(out, 'css/style.bundle.css'),
  loader: { '.woff2': 'file' },
  assetNames: '../fonts/[name]',
  metafile: true,
});
await esbuild.build({ entryPoints: [resolve(root, 'css/legal.css')], bundle:true, external:['../img/*'], minify: true, outfile: resolve(out, 'css/legal.css') });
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

// Copy static assets.
const offlineStaticFiles = [
  './index.html',
  './privacy-policy.html',
  './terms-of-service.html',
  './manifest.json',
  './img/icon-192.svg',
  './img/icon-512.svg',
  './img/install/icon-180.png',
  './img/install/garden.webp',
  './img/install/arcade.webp',
  './img/install/shapes.webp',
  ...MATERIAL_FILES.map(file => `./${file}`),
  ...readdirSync(resolve(root, 'img/scenery')).filter(file => /\.(webp|svg)$/.test(file))
    .map(file => `./img/scenery/${file}`),
  './audio/music/tracks.json',
  './audio/music/menu.mp3',
  './audio/music/garden.mp3',
  './audio/music/classic.mp3',
  './audio/music/endless.mp3',
  './audio/music/blitz.mp3',
  './audio/music/competition.mp3',
];
for (const file of [
  ...offlineStaticFiles,
  './sw.js',
  './fonts/OFL.txt', // Font binaries are emitted by the CSS bundle.
  './img/install/cover.jpg',
  './img/store-icon-512.png',
  './img/feature-graphic.svg',
  './img/feature-graphic-1024x500.png',
]) {
  const dest = resolve(out, file);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(resolve(root, file), dest);
}

// Point the HTML entry at the bundled files.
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

// Cache the production bundles and their dependencies.
let sw = readFileSync(resolve(out, 'sw.js'), 'utf8');
function outputFiles(result, extension) {
  return Object.keys(result.metafile.outputs).filter(path => path.endsWith(extension))
    .map(path => `./${path.replace(/^docs[\\/]/, '').replaceAll('\\', '/')}`);
}
const bundledAssets = [
  ...offlineStaticFiles,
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
];
sw = sw.replace(/const ASSETS\s*=\s*\[[\s\S]*?\];/, `const ASSETS = ${JSON.stringify(bundledAssets, null, 2)};`);
writeFileSync(resolve(out, 'sw.js'), sw);

// Report sizes and enforce production budgets.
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

console.log(`Initial JS: ${(jsSize / 1024).toFixed(1)} KB (main ${(mainJsSize / 1024).toFixed(1)} KB, minified)`);
console.log(`Bundled CSS: ${(cssSize / 1024).toFixed(1)} KB (minified)`);

const jsBudgetKB  = Number(process.env.SCS_JS_BUDGET_KB)  || 480;
const cssBudgetKB = Number(process.env.SCS_CSS_BUDGET_KB) || 255;
const jsKB  = jsSize  / 1024;
const cssKB = cssSize / 1024;
const overruns = [];
if (jsKB  > jsBudgetKB)  overruns.push(`JS  ${jsKB.toFixed(1)} KB > budget ${jsBudgetKB} KB`);
if (cssKB > cssBudgetKB) overruns.push(`CSS ${cssKB.toFixed(1)} KB > budget ${cssBudgetKB} KB`);
if (overruns.length) {
  console.error('\nBundle budget exceeded:');
  for (const line of overruns) console.error('  - ' + line);
  console.error('  Either trim code or raise the budget via SCS_JS_BUDGET_KB / SCS_CSS_BUDGET_KB.');
  process.exit(1);
}

console.log('Production build complete: docs/');
