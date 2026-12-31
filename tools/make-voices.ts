// Renders every spoken line with espeak-ng into one mp3 "sprite" plus an index of offsets.
// Needs espeak-ng and ffmpeg. The result is checked in under assets/, so this only runs when lines change.
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { allClips } from '../src/people.ts';

const root = join(import.meta.dir, '..');
const tmp = join(root, 'assets/voices/tmp');
const RATE = 22050;
const GAP = 0.14;

rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });

const chunks: Float32Array[] = [];
const index: Record<string, [number, number]> = {};
let cursor = 0;

for (const clip of allClips()) {
	const wav = join(tmp, `${clip.id}.wav`);
	const base = clip.sv ? 'sv' : 'en';
	execFileSync('espeak-ng', ['-v', `${base}+${clip.variant}`, '-p', String(clip.pitch), '-s', String(clip.speed), '-a', '180', '-w', wav, clip.text]);
	// Trim silence, add a little body, and level every clip the same.
	const pcm = execFileSync('ffmpeg', [
		'-v', 'error', '-i', wav,
		'-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,highpass=f=90,equalizer=f=2600:t=q:w=1.2:g=3,acompressor=threshold=-18dB:ratio=3:attack=4:release=80',
		'-ar', String(RATE), '-ac', '1', '-f', 'f32le', '-',
	], { maxBuffer: 64 * 1024 * 1024 });
	const data = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength));
	let peak = 0;
	for (const v of data) peak = Math.max(peak, Math.abs(v));
	if (data.length < RATE * 0.05 || peak < 0.01) throw new Error(`${clip.id} came out empty: "${clip.text}"`);
	for (let i = 0; i < data.length; i++) data[i] *= 0.89 / peak;
	index[clip.id] = [+(cursor / RATE).toFixed(4), +(data.length / RATE).toFixed(4)];
	const gap = new Float32Array(Math.round(RATE * GAP));
	chunks.push(data, gap);
	cursor += data.length + gap.length;
}

const all = new Float32Array(cursor);
let at = 0;
for (const c of chunks) { all.set(c, at); at += c.length; }
const raw = join(tmp, 'all.f32');
writeFileSync(raw, new Uint8Array(all.buffer));
const mp3 = join(root, 'assets/voices/voices.mp3');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', raw, '-c:a', 'libmp3lame', '-b:a', '32k', mp3]);
writeFileSync(join(root, 'assets/voices/voices.json'), JSON.stringify(index, null, '\t') + '\n');
rmSync(tmp, { recursive: true, force: true });
console.log(`${Object.keys(index).length} clips, ${(cursor / RATE).toFixed(1)} s, ${(readFileSync(mp3).length / 1024).toFixed(0)} KB`);
