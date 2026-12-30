// Bundles the game, fonts and voices into one self-contained HTML file.
// Writes it twice: dist/drammy.html to play or send, docs/index.html for GitHub Pages.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = join(import.meta.dir, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const b64 = (p: string) => readFileSync(join(root, p)).toString('base64');
const targets = ['dist/drammy.html', 'docs/index.html'];

const result = await Bun.build({ entrypoints: [join(root, 'src/main.ts')], target: 'browser', format: 'iife', minify: false });
if (!result.success) { console.error(result.logs.join('\n')); process.exit(1); }
const js = (await result.outputs[0].text()).replaceAll('</script', '<\\/script');

const font = (name: string, file: string) => `@font-face{font-family:"${name}";src:url(data:font/woff2;base64,${b64(`node_modules/@fontsource/${file}.woff2`)}) format("woff2");font-display:block}`;
const fonts = [font('Jersey', 'jersey-10/files/jersey-10-latin-400-normal'), font('VT', 'vt323/files/vt323-latin-400-normal')].join('\n');
const voices = `window.DRAMMY_VOICES={index:${JSON.stringify(JSON.parse(read('assets/voices/voices.json')))},mp3:"${b64('assets/voices/voices.mp3')}"};`;

// The file travels on its own, so the licences of what is inside travel with it.
const licences = ['three', '@fontsource/jersey-10', '@fontsource/vt323'].map(p => `${p}\n\n${read(`node_modules/${p}/LICENSE`).trim()}`).join('\n\n\n');
if (licences.includes('--' + '>')) throw new Error('A licence text would end the HTML comment early');

const html = read('src/index.html')
	.replace('/*ICON*/', () => `data:image/svg+xml;base64,${b64('assets/icon.svg')}`)
	.replace('/*FONTS*/', () => fonts)
	.replace('/*CSS*/', () => read('src/style.css'))
	.replace('/*VOICES*/', () => voices)
	.replace('/*GAME*/', () => js)
	+ `\n<!--\nThird-party software in this file:\n\n${licences}\n-->\n`;
for (const target of targets) {
	mkdirSync(dirname(join(root, target)), { recursive: true });
	writeFileSync(join(root, target), html);
	console.log(`${target}: ${(html.length / 1024 / 1024).toFixed(2)} MB`);
}
