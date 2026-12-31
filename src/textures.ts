// Everything on screen is painted at start-up. No image files.
import * as THREE from 'three';
import { clamp, hex, mix, rng, shade } from './util.ts';
import type { Look } from './looks.ts';

type Ctx = CanvasRenderingContext2D;

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	return [c, c.getContext('2d', { willReadFrequently: true })!];
}

export function toTexture(c: HTMLCanvasElement, repeat = false, smoothing = false): THREE.CanvasTexture {
	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.NoColorSpace;
	t.magFilter = smoothing ? THREE.LinearFilter : THREE.NearestFilter;
	t.minFilter = THREE.LinearMipmapLinearFilter;
	t.anisotropy = 4;
	if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
	return t;
}

/** Film-grain style noise, the quickest way to a scanned-photo look. */
export function grain(x: Ctx, w: number, h: number, amount: number, seed = 1, cell = 1) {
	const d = x.getImageData(0, 0, w, h), r = rng(seed);
	const gw = Math.ceil(w / cell), n = Array.from({ length: gw * Math.ceil(h / cell) }, () => (r() - 0.5) * amount);
	for (let i = 0, p = 0; p < d.data.length; i++, p += 4) {
		const v = n[Math.floor(Math.floor(i / w) / cell) * gw + Math.floor((i % w) / cell)];
		d.data[p] += v; d.data[p + 1] += v; d.data[p + 2] += v;
	}
	x.putImageData(d, 0, 0);
}

function blob(x: Ctx, cx: number, cy: number, rx: number, ry: number, color: string, inner = 0) {
	x.save();
	x.translate(cx, cy);
	x.scale(1, ry / rx);
	const g = x.createRadialGradient(0, 0, rx * inner, 0, 0, rx);
	g.addColorStop(0, color);
	g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
	x.fillStyle = g;
	x.fillRect(-rx, -rx, rx * 2, rx * 2);
	x.restore();
}

export function painted(w: number, h: number, draw: (x: Ctx, w: number, h: number) => void, repeat = false, smoothing = false) {
	const [c, x] = canvas(w, h);
	draw(x, w, h);
	return toTexture(c, repeat, smoothing);
}

/* ------------------------------------------------------------------ surfaces */

export const T = {
	carpet: () => painted(128, 128, (x, w, h) => {
		x.fillStyle = '#5f6268'; x.fillRect(0, 0, w, h);
		x.fillStyle = 'rgba(72,76,84,.6)'; x.fillRect(0, 0, 64, 64); x.fillRect(64, 64, 64, 64);
		grain(x, w, h, 46, 3);
		grain(x, w, h, 22, 4, 2);
		x.strokeStyle = 'rgba(20,26,36,.28)'; x.strokeRect(0.5, 0.5, 64, 64); x.strokeRect(64.5, 64.5, 64, 64);
		const r = rng(8);
		for (let i = 0; i < 5; i++) blob(x, r() * w, r() * h, 6 + r() * 12, 5 + r() * 9, 'rgba(60,48,34,.16)');
	}, true),
	wall: () => painted(128, 256, (x, w, h) => {
		// White above, grey-green screens below an aluminium rail.
		x.fillStyle = '#e4e4df'; x.fillRect(0, 0, w, h);
		for (let i = 0; i < 128; i += 64) { x.fillStyle = 'rgba(120,124,124,.22)'; x.fillRect(i, 0, 1, 160); }
		x.fillStyle = '#7f988c'; x.fillRect(0, 166, w, 90);
		for (let i = 0; i < 128; i += 64) { x.fillStyle = 'rgba(30,50,44,.3)'; x.fillRect(i, 166, 1, 90); }
		x.fillStyle = '#c3c7c9'; x.fillRect(0, 156, w, 11);
		x.fillStyle = '#f2f4f4'; x.fillRect(0, 157, w, 2); x.fillStyle = '#8d9396'; x.fillRect(0, 161, w, 1); x.fillRect(0, 166, w, 2);
		x.fillStyle = '#4c4e50'; x.fillRect(0, 245, w, 11);
		grain(x, w, h, 11, 5);
	}, true),
	ceiling: () => painted(128, 128, (x, w, h) => {
		x.fillStyle = '#dcdcd6'; x.fillRect(0, 0, w, h);
		const r = rng(12);
		for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(90,86,74,${0.15 + r() * 0.35})`; x.fillRect(r() * w | 0, r() * h | 0, 1, 1); }
		x.strokeStyle = '#a3a197'; x.lineWidth = 3; x.strokeRect(0, 0, 64, 64); x.strokeRect(64, 0, 64, 64); x.strokeRect(0, 64, 64, 64); x.strokeRect(64, 64, 64, 64);
		blob(x, 96, 34, 20, 15, 'rgba(150,110,50,.22)');
		grain(x, w, h, 10, 2);
	}, true),
	lamp: () => painted(64, 64, (x, w, h) => {
		x.fillStyle = '#fbfff4'; x.fillRect(0, 0, w, h);
		x.fillStyle = '#c9d2c4';
		for (let i = 0; i < 64; i += 8) { x.fillRect(i, 0, 1, h); x.fillRect(0, i, w, 1); }
	}),
	wood: (base = '#a9743f', seed = 7, vertical = true) => painted(128, 128, (x, w, h) => {
		x.fillStyle = base; x.fillRect(0, 0, w, h);
		const r = rng(seed);
		for (let i = 0; i < 90; i++) {
			x.strokeStyle = r() > 0.5 ? shade(base, 0.72, 0.28) : shade(base, 1.25, 0.2);
			x.lineWidth = 0.5 + r() * 2;
			x.beginPath();
			const o = r() * w, k = r() * 6;
			for (let j = 0; j <= h; j += 8) { const p = o + Math.sin(j / 26 + k) * 3; vertical ? x.lineTo(p, j) : x.lineTo(j, p); }
			x.stroke();
		}
		grain(x, w, h, 14, seed);
	}, true),
	metal: (base = '#9aa1a6') => painted(64, 64, (x, w, h) => {
		x.fillStyle = base; x.fillRect(0, 0, w, h);
		const r = rng(3);
		for (let i = 0; i < 64; i++) { x.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.1})`; x.fillRect(i, 0, 1, h); }
		grain(x, w, h, 8, 2);
	}, true),
	plastic: (base: string) => painted(32, 32, (x, w, h) => { x.fillStyle = base; x.fillRect(0, 0, w, h); grain(x, w, h, 9, 4); }, true),
	fabric: (base: string) => painted(64, 64, (x, w, h) => {
		x.fillStyle = base; x.fillRect(0, 0, w, h);
		for (let i = 0; i < 64; i += 2) { x.fillStyle = 'rgba(0,0,0,.07)'; x.fillRect(i, 0, 1, h); x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(0, i, w, 1); }
		grain(x, w, h, 26, 9);
	}, true),
	shadow: () => painted(64, 64, (x) => blob(x, 32, 32, 32, 32, 'rgba(0,0,0,0.75)', 0.1), false, true),
	door: (label: string, base = '#b98a55', glass = false) => painted(128, 256, (x, w, h) => {
		x.fillStyle = base; x.fillRect(0, 0, w, h);
		const r = rng(label.length + 5);
		for (let i = 0; i < 70; i++) {
			x.fillStyle = r() > 0.5 ? shade(base, 0.7, 0.2) : shade(base, 1.2, 0.16);
			x.fillRect(r() * w, 0, 1 + r() * 2, h);
		}
		if (glass) {
			const g = x.createLinearGradient(0, 20, w, 170);
			g.addColorStop(0, '#9fb7bd'); g.addColorStop(0.5, '#c8d8d6'); g.addColorStop(1, '#8aa2a9');
			x.fillStyle = '#5a4022'; x.fillRect(22, 22, 84, 132);
			x.fillStyle = g; x.fillRect(27, 27, 74, 122);
		} else {
			x.strokeStyle = shade(base, 0.6); x.lineWidth = 3;
			x.strokeRect(18, 78, 92, 60); x.strokeRect(18, 152, 92, 84);
			x.strokeStyle = shade(base, 1.3, 0.6); x.lineWidth = 1;
			x.strokeRect(20, 80, 92, 60); x.strokeRect(20, 154, 92, 84);
		}
		x.fillStyle = '#26303a'; x.fillRect(26, glass ? 76 : 34, 76, 27);
		x.strokeStyle = '#c9ced2'; x.lineWidth = 1; x.strokeRect(27.5, (glass ? 76 : 34) + 1.5, 73, 24);
		x.fillStyle = '#f2f4f2'; x.font = '24px Jersey'; x.textAlign = 'center'; x.textBaseline = 'middle';
		x.fillText(label, 64, (glass ? 76 : 34) + 14);
		x.fillStyle = '#8d9296'; x.fillRect(12, 232, 104, 18);
		grain(x, w, h, 12, 6);
	}),
	/** A cardboard box, with tape and whatever the warehouse printed on it. */
	carton: (label: string, seed = 1, base = '#b98d5c') => painted(128, 128, (x, w, h) => {
		const r = rng(seed * 13 + 5);
		x.fillStyle = base; x.fillRect(0, 0, w, h);
		for (let i = 0; i < 40; i++) { x.fillStyle = r() > 0.5 ? 'rgba(80,50,20,.05)' : 'rgba(255,235,200,.05)'; x.fillRect(0, r() * h, w, 1 + r() * 2); }
		x.fillStyle = 'rgba(232,214,178,.6)'; x.fillRect(w / 2 - 9, 0, 18, h * 0.3);
		x.strokeStyle = 'rgba(60,36,12,.45)'; x.lineWidth = 3; x.strokeRect(1, 1, w - 2, h - 2);
		x.fillStyle = 'rgba(40,24,10,.85)'; x.textAlign = 'center';
		const rows = label.split('\n');
		let size = 30;
		x.font = `${size}px Jersey`;
		while (size > 12 && rows.some(t => x.measureText(t).width > w - 16)) x.font = `${--size}px Jersey`;
		rows.forEach((t, i) => x.fillText(t, w / 2, h * 0.62 + (i - (rows.length - 1) / 2) * size * 0.95));
		// This side up. Usually ignored.
		for (const px of [w - 30, w - 16]) { x.beginPath(); x.moveTo(px, h - 24); x.lineTo(px + 6, h - 15); x.lineTo(px + 2, h - 15); x.lineTo(px + 2, h - 6); x.lineTo(px - 2, h - 6); x.lineTo(px - 2, h - 15); x.lineTo(px - 6, h - 15); x.fill(); }
		if (r() > 0.35) { x.fillStyle = '#f2f1ea'; x.fillRect(8, h - 27, 34, 20); x.fillStyle = '#222'; for (let i = 0; i < 12; i++) x.fillRect(11 + i * 2.4, h - 24, r() > 0.5 ? 1.6 : 0.8, 9); x.fillRect(11, h - 12, 22, 1.5); }
		grain(x, w, h, 13, seed);
	}),
	bun: () => painted(32, 32, (x, w, h) => {
		x.fillStyle = '#b87333'; x.fillRect(0, 0, w, h);
		x.strokeStyle = '#6e3c14'; x.lineWidth = 3; x.beginPath();
		for (let a = 0; a < 18; a += 0.3) x.lineTo(16 + Math.cos(a) * a * 0.8, 16 + Math.sin(a) * a * 0.8);
		x.stroke();
		const r = rng(5);
		for (let i = 0; i < 26; i++) { x.fillStyle = '#fff'; x.fillRect(r() * 32 | 0, r() * 32 | 0, 2, 1); }
	}),
};

export function sign(w: number, h: number, draw: (x: Ctx, w: number, h: number) => void) {
	return painted(w, h, (x) => { draw(x, w, h); grain(x, w, h, 9, w + h); }, false, true);
}

/* --------------------------------------------------------------------- faces */

export type Mood = 'idle' | 'talk' | 'hurt' | 'dizzy';

/** Landmarks in head space: v = 0 chin, v = 1 crown. Shared with the geometry in character.ts. */
export const FACE = { eye: 0.55, brow: 0.655, nose: 0.36, mouth: 0.225, eyeAngle: 25 };

/** Wraps right round the head: 512 x 256, front in the middle, painted large and then shrunk. */
export function faceTexture(l: Look, mood: Mood, seed: number): THREE.CanvasTexture {
	const W = 512, H = 256, cx = W / 2;
	const [c, x] = canvas(W, H);
	const r = rng(seed);
	const Y = (v: number) => (1 - v) * H;
	const deg = W / 360;
	// Deep skin needs deeper shadows, or the features melt away.
	const [sr, sg, sb] = hex(l.skin), tone = (sr * 0.3 + sg * 0.59 + sb * 0.11) / 255;
	const dark = mix(l.skin, mix('#160805', '#5a2a1c', clamp((tone - 0.2) / 0.4)), 0.5), red = mix(l.skin, '#c03a2c', 0.45), light = mix(l.skin, '#fff2dc', 0.45);
	const col = (h: string, a: number) => { const [p, q, s] = hex(h); return `rgba(${p},${q},${s},${a})`; };

	const g = x.createLinearGradient(0, 0, 0, H);
	g.addColorStop(0, mix(l.skin, '#ffffff', 0.08)); g.addColorStop(0.55, l.skin); g.addColorStop(1, mix(l.skin, dark, 0.55));
	x.fillStyle = g; x.fillRect(0, 0, W, H);

	// Big forms: temples, cheek hollows, forehead, cheekbones, jaw shadow.
	for (const s of [-1, 1]) {
		blob(x, cx + s * 78 * deg, Y(0.5), 58, 95, col(dark, 0.42));
		blob(x, cx + s * 46 * deg, Y(0.27), 34, 34, col(dark, 0.3));
		blob(x, cx + s * 40 * deg, Y(0.42), 34, 22, col(red, 0.22 + l.blush * 0.34));
		blob(x, cx + s * 34 * deg, Y(0.47), 24, 9, col(light, 0.35));
		blob(x, cx + s * l.jaw * 40 * deg, Y(0.05), 50, 18, col(dark, 0.35));
	}
	blob(x, cx, Y(0.8), 62, 26, col(light, 0.45));
	blob(x, cx, Y(0.09), 20, 12, col(light, 0.32));
	blob(x, cx, Y(0.155), 22, 5, col(dark, 0.4));

	// Eye sockets and the shadow either side of the nose.
	for (const s of [-1, 1]) {
		blob(x, cx + s * FACE.eyeAngle * deg, Y(FACE.eye + 0.015), 34, 27, col(dark, 0.62));
		blob(x, cx + s * 9 * deg, Y(FACE.eye - 0.02), 11, 24, col(dark, 0.5));
		blob(x, cx + s * 14 * deg, Y(FACE.nose), 11, 13, col(dark, 0.55));
	}

	// Age: bags, crow's feet, laughter lines, forehead creases.
	const line = (a: number, w: number, pts: [number, number][], color = dark) => {
		x.strokeStyle = col(color, a); x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round';
		x.beginPath(); pts.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); x.stroke();
	};
	for (const s of [-1, 1]) {
		const ex = cx + s * FACE.eyeAngle * deg;
		line(0.25 + l.age * 0.4, 2.4, [[ex - s * 17, Y(FACE.eye - 0.075)], [ex, Y(FACE.eye - 0.115)], [ex + s * 18, Y(FACE.eye - 0.075)]]);
		line(0.3 + l.age * 0.45, 3, [[cx + s * 15 * deg, Y(0.365)], [cx + s * 23 * deg, Y(0.28)], [cx + s * 25 * deg, Y(0.18)]]);
		line(0.18 + l.age * 0.2, 2, [[cx + s * 17 * deg, Y(0.37)], [cx + s * 25 * deg, Y(0.285)], [cx + s * 27 * deg, Y(0.185)]], light);
		if (l.age > 0.4) for (let i = -1; i <= 1; i++) line(0.3 * l.age, 1.3, [[ex + s * 24, Y(FACE.eye + i * 0.015)], [ex + s * 36, Y(FACE.eye + i * 0.05)]]);
	}
	const creases = mood === 'hurt' ? 4 : Math.round(l.age * 3.4);
	for (let i = 0; i < creases; i++) line(0.34, 1.8, [[cx - 42, Y(0.735 + i * 0.045) + r() * 3], [cx - 14, Y(0.745 + i * 0.045)], [cx + 16, Y(0.742 + i * 0.045)], [cx + 42, Y(0.735 + i * 0.045) + r() * 3]]);

	// Stubble and beard.
	if (l.stubble > 0) {
		const b = mix(l.skin, mix(l.browColor, '#1c2026', 0.6), 0.55);
		for (const s of [-1, 1]) { blob(x, cx + s * 32 * deg, Y(0.12), 48, 38, col(b, l.stubble * 0.55)); blob(x, cx + s * 60 * deg, Y(0.24), 26, 36, col(b, l.stubble * 0.5)); }
		blob(x, cx, Y(0.1), 40, 28, col(b, l.stubble * 0.6)); blob(x, cx, Y(0.3), 32, 9, col(b, l.stubble * 0.6));
	}
	if (l.beard) {
		for (let i = 0; i < 1500; i++) {
			const a = (r() * 2 - 1) * 84, k = Math.abs(a) / 84;
			const top = 0.2 + k * k * 0.32 + (Math.abs(a) < 20 ? -0.03 : 0.04);
			const v = r() * top;
			if (Math.abs(a) < 15 && v > 0.165 && v < 0.29) continue;
			x.strokeStyle = shade(l.browColor, 0.65 + r() * 0.75, 0.75);
			x.lineWidth = 1.6;
			x.beginPath(); x.moveTo(cx + a * deg, Y(v)); x.lineTo(cx + a * deg + (r() - 0.5) * 6, Y(v) + 7 + r() * 6); x.stroke();
		}
	}

	// Eyes.
	for (const s of [-1, 1]) {
		const ex = cx + s * FACE.eyeAngle * deg, ey = Y(FACE.eye);
		if (mood === 'hurt') {
			line(0.95, 4.5, [[ex - s * 17, ey - 8], [ex + s * 11, ey], [ex - s * 17, ey + 8]], '#3a1a12');
			line(0.4, 2.5, [[ex + s * 8, ey - 13], [ex + s * 21, ey - 6]]);
			line(0.4, 2.5, [[ex + s * 8, ey + 13], [ex + s * 21, ey + 6]]);
			continue;
		}
		const open = mood === 'dizzy' ? 0.7 : 1;
		const lens = () => { x.beginPath(); x.moveTo(ex - 19, ey + 1); x.quadraticCurveTo(ex, ey - 17 * open, ex + 19, ey + 1); x.quadraticCurveTo(ex, ey + 14 * open, ex - 19, ey + 1); x.closePath(); };
		x.save(); lens(); x.clip();
		x.fillStyle = '#ece6dc'; x.fillRect(ex - 22, ey - 22, 44, 44);
		blob(x, ex, ey - 12, 24, 10, 'rgba(70,50,50,.6)');
		if (mood === 'dizzy') {
			x.strokeStyle = '#2a2026'; x.lineWidth = 2.4; x.beginPath();
			for (let a = 0; a < 15; a += 0.4) x.lineTo(ex + Math.cos(a * s) * a * 0.85, ey + Math.sin(a) * a * 0.8);
			x.stroke();
		} else {
			x.fillStyle = shade(l.eye, 0.6); x.beginPath(); x.arc(ex, ey - 1, 9.2, 0, 7); x.fill();
			x.fillStyle = l.eye; x.beginPath(); x.arc(ex, ey - 1, 7.4, 0, 7); x.fill();
			x.fillStyle = '#0c0a0c'; x.beginPath(); x.arc(ex, ey - 1, 4.2, 0, 7); x.fill();
			x.fillStyle = '#fff'; x.fillRect(ex - 4, ey - 6, 3.4, 3.4);
		}
		x.restore();
		line(0.95, 3.4, [[ex - 20, ey + 1], [ex - 10, ey - 7 * open], [ex, ey - 9 * open], [ex + 10, ey - 7 * open], [ex + 20, ey + 1]], '#2d1610');
		line(0.4, 1.8, [[ex - 17, ey + 4], [ex, ey + 8 * open], [ex + 17, ey + 4]], '#5a2a1c');
		line(0.45, 2, [[ex - 18, ey - 9], [ex, ey - 16], [ex + 18, ey - 9]]);
		if (l.lipstick) { blob(x, ex, ey - 13, 22, 9, col(mix(l.eye, '#6a4a6a', 0.5), 0.45)); line(0.9, 2.2, [[ex + s * 18, ey], [ex + s * 25, ey - 6]], '#1c0e0c'); }
	}

	// Brows.
	const lift = mood === 'talk' ? 5 : mood === 'hurt' ? -7 : mood === 'dizzy' ? 3 : 0;
	for (const s of [-1, 1]) for (let i = 0; i < 42 * l.brow; i++) {
		const k = r(), bx = cx + s * (9 + k * 30) * deg, tilt = mood === 'hurt' ? -11 : 6;
		const by = Y(FACE.brow) - lift - Math.sin(k * 2.4) * tilt + (r() - 0.5) * 7 * l.brow;
		x.strokeStyle = shade(l.browColor, 0.55 + r() * 0.4, 0.9); x.lineWidth = 1.9;
		x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + s * 7, by - 2 + k * 5); x.stroke();
	}

	// Mouth.
	const my = Y(FACE.mouth), lip = l.lipstick ?? mix(l.skin, '#a8443c', 0.5);
	if (mood === 'idle' || mood === 'dizzy') {
		const wob = mood === 'dizzy' ? 5 : 0;
		x.fillStyle = col(lip, 0.75); x.beginPath(); x.moveTo(cx - 25, my); x.quadraticCurveTo(cx - 8, my - 9, cx, my - 5); x.quadraticCurveTo(cx + 8, my - 9, cx + 25, my); x.quadraticCurveTo(cx, my + 14, cx - 25, my); x.fill();
		line(0.9, 3, [[cx - 27, my - 1 + wob], [cx - 12, my + 1 - wob], [cx, my + wob], [cx + 12, my + 1 - wob], [cx + 27, my - 1 + wob]], '#4a1a14');
		blob(x, cx, my + 6, 13, 3, col('#ffffff', 0.3));
	} else {
		const mw = mood === 'hurt' ? 29 : 22, mh = mood === 'hurt' ? 17 : 13;
		x.fillStyle = col(lip, 0.95); x.beginPath(); x.ellipse(cx, my + 2, mw + 4, mh + 4, 0, 0, 7); x.fill();
		x.fillStyle = '#35100e'; x.beginPath(); x.ellipse(cx, my + 2, mw, mh, 0, 0, 7); x.fill();
		x.save(); x.beginPath(); x.ellipse(cx, my + 2, mw, mh, 0, 0, 7); x.clip();
		x.fillStyle = '#e9e2cf'; x.fillRect(cx - mw, my + 2 - mh, mw * 2, mood === 'hurt' ? 11 : 7);
		if (mood === 'hurt') { x.fillRect(cx - mw, my + 11, mw * 2, 9); x.fillStyle = 'rgba(60,30,20,.55)'; for (let i = -3; i <= 3; i++) x.fillRect(cx + i * 8, my - mh, 1.4, 40); }
		blob(x, cx, my + mh + 1, 15, 8, 'rgba(190,70,70,.95)');
		x.restore();
	}

	// Skin mottling, then shrink for that scanned-in look.
	for (let i = 0; i < 260; i++) blob(x, r() * W, r() * H, 5 + r() * 9, 4 + r() * 7, r() > 0.5 ? col(red, 0.07) : col(dark, 0.06));
	const [o, ox] = canvas(256, 128);
	ox.imageSmoothingQuality = 'high';
	ox.drawImage(c, 0, 0, 256, 128);
	grain(ox, 256, 128, 17, seed + 9);
	return toTexture(o);
}

/* ------------------------------------------------------------------- clothes */

/** The uniform. Dark blue, like the shop says. */
export const PIKE = '#1f2f63', PANTS = '#1d1e22', JACKET = '#3b3d44';

/** Front and back of the shirt, with collar, buttons, logo and name badge. Bosses wear a jacket over it. */
export function torsoTexture(l: Look, name: string, seed: number): THREE.CanvasTexture {
	const W = 256, H = 128, cx = W / 2;
	return painted(W * 2, H * 2, (x) => {
		const r = rng(seed);
		x.scale(2, 2);
		x.fillStyle = PIKE; x.fillRect(0, 0, W, H);
		// The waffle weave.
		for (let j = 0; j < H; j += 2) for (let i = (j / 2) % 2; i < W; i += 2) { x.fillStyle = 'rgba(255,255,255,.045)'; x.fillRect(i, j, 1, 1); }
		x.fillStyle = shade(PIKE, 0.72); x.fillRect(cx - 5, 12, 10, 36);
		x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(cx - 5, 12, 1, 36);
		for (let i = 0; i < 3; i++) { x.fillStyle = '#c9cfdd'; x.fillRect(cx - 1.5, 20 + i * 11, 3, 3); }
		x.fillStyle = l.skin; x.beginPath(); x.moveTo(cx - 9, 0); x.lineTo(cx + 9, 0); x.lineTo(cx, 17); x.fill();
		for (const s of [-1, 1]) {
			x.fillStyle = shade(PIKE, 1.12); x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 1;
			x.beginPath(); x.moveTo(cx + s * 1, 17); x.lineTo(cx + s * 11, 0); x.lineTo(cx + s * 25, 2); x.lineTo(cx + s * 19, 18); x.lineTo(cx + s * 9, 24); x.closePath(); x.fill(); x.stroke();
		}
		// A lightning bolt of our own on the back and the chest.
		const bolt = (px: number, py: number, k: number) => { x.fillStyle = '#ffd23a'; x.beginPath(); ([[2, 0], [-5, 9], [0, 9], [-3, 18], [6, 7], [1, 7], [5, 0]] as const).forEach(([a, b], i) => i ? x.lineTo(px + a * k, py + b * k) : x.moveTo(px + a * k, py + b * k)); x.closePath(); x.fill(); };
		bolt(cx - 27, 34, 0.7);
		bolt(6, 34, 2); bolt(W + 6, 34, 2);
		if (l.boss) {
			for (const s of [-1, 1]) {
				x.fillStyle = JACKET; x.beginPath(); x.moveTo(cx + s * 26, 0); x.lineTo(cx + s * 20, 40); x.lineTo(cx + s * 5, 82); x.lineTo(cx + s * 9, H); x.lineTo(cx + s * 128, H); x.lineTo(cx + s * 128, 0); x.closePath(); x.fill();
				x.fillStyle = shade(JACKET, 1.16); x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 1.2;
				x.beginPath(); x.moveTo(cx + s * 24, 0); x.lineTo(cx + s * 37, 8); x.lineTo(cx + s * 35, 32); x.lineTo(cx + s * 27, 31); x.lineTo(cx + s * 30, 39); x.lineTo(cx + s * 4, 84); x.lineTo(cx + s * 14, 40); x.closePath(); x.fill(); x.stroke();
			}
			x.fillStyle = '#15151a'; x.beginPath(); x.arc(cx + 7, 92, 2.6, 0, 7); x.fill();
		}
		// Name badge.
		x.font = '12px Jersey';
		const bw = Math.min(33, Math.max(27, x.measureText(name).width + 6)), bx = cx + (l.boss ? 32 : 13), by = l.boss ? 44 : 35;
		x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(bx + 1, by + 1, bw, 13);
		x.fillStyle = l.boss ? '#f0cf63' : '#f4f5f2'; x.fillRect(bx, by, bw, 13);
		x.fillStyle = '#16181d'; x.textAlign = 'center'; x.fillText(name, bx + bw / 2, by + 10, bw - 5);
		// Folds and shading.
		for (let i = 0; i < 26; i++) { const px = r() * W, py = 24 + r() * 100; x.strokeStyle = r() > 0.35 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.035)'; x.lineWidth = 4 + r() * 5; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 9, py + 6, px + (r() - 0.5) * 36, py + 14); x.stroke(); }
		for (const s of [-1, 1]) blob(x, cx + s * 62, 70, 30, 70, 'rgba(0,0,0,.22)');
		blob(x, cx, 128, 120, 18, 'rgba(0,0,0,.25)');
		grain(x, W * 2, H * 2, 13, seed, 2);
	});
}

/** Bought at the airport in 1998 and worn ever since. */
export function holidayTexture(seed: number, front: boolean): THREE.CanvasTexture {
	return painted(256, 128, (x, w, h) => {
		const r = rng(seed);
		x.fillStyle = '#d9512c'; x.fillRect(0, 0, w, h);
		for (let i = 0; i < 46; i++) {
			const px = r() * w, py = r() * h, k = 6 + r() * 7;
			x.save(); x.translate(px, py); x.rotate(r() * 6.3);
			if (i % 3) { x.fillStyle = ['#2f8a5a', '#1f6a4a', '#7ab84a'][i % 4 % 3]; for (let j = -3; j <= 3; j++) { x.save(); x.rotate(j * 0.42); x.beginPath(); x.ellipse(0, -k * 0.8, 1.9, k, 0, 0, 7); x.fill(); x.restore(); } }
			else { x.fillStyle = i % 2 ? '#ffe9b0' : '#ffd23a'; for (let j = 0; j < 5; j++) { x.save(); x.rotate(j * 1.257); x.beginPath(); x.ellipse(0, -k * 0.55, k * 0.3, k * 0.5, 0, 0, 7); x.fill(); x.restore(); } x.fillStyle = '#a8301a'; x.beginPath(); x.arc(0, 0, k * 0.2, 0, 7); x.fill(); }
			x.restore();
		}
		if (front) {
			const cx = w / 2;
			x.fillStyle = 'rgba(90,24,10,.55)'; x.fillRect(cx - 1, 10, 2, h);
			for (let i = 0; i < 6; i++) { x.fillStyle = '#f7edd0'; x.beginPath(); x.arc(cx + 4, 22 + i * 18, 2.4, 0, 7); x.fill(); }
			for (const s of [-1, 1]) { x.fillStyle = '#c23f1e'; x.strokeStyle = 'rgba(60,10,0,.6)'; x.beginPath(); x.moveTo(cx, 18); x.lineTo(cx + s * 9, 0); x.lineTo(cx + s * 27, 0); x.lineTo(cx + s * 20, 20); x.closePath(); x.fill(); x.stroke(); }
			// The receipt was in here the whole time.
			x.fillStyle = 'rgba(90,24,10,.5)'; x.strokeStyle = 'rgba(60,10,0,.7)'; x.fillRect(cx + 14, 38, 24, 22); x.strokeRect(cx + 14.5, 38.5, 23, 21);
			x.fillStyle = '#f7f5ea'; x.fillRect(cx + 19, 28, 13, 14); x.fillStyle = '#777'; for (let i = 0; i < 4; i++) x.fillRect(cx + 21, 30 + i * 3, 9, 1);
		}
		grain(x, w, h, 18, seed);
	});
}

export function clothTexture(color: string, seed: number): THREE.CanvasTexture {
	return painted(64, 64, (x, w, h) => {
		x.fillStyle = color; x.fillRect(0, 0, w, h);
		const r = rng(seed);
		for (let i = 0; i < 12; i++) { x.strokeStyle = r() > 0.35 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.04)'; x.lineWidth = 3 + r() * 4; x.beginPath(); const y = r() * h; x.moveTo(r() * w, y); x.lineTo(r() * w, y + 7); x.stroke(); }
		x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(31, 0, 2, h);
		grain(x, w, h, 15, seed);
	});
}

export function skinTexture(color: string, seed: number): THREE.CanvasTexture {
	return painted(32, 32, (x, w, h) => { x.fillStyle = color; x.fillRect(0, 0, w, h); blob(x, 16, 4, 20, 10, shade(color, 0.75, 0.5)); grain(x, w, h, 13, seed); });
}

export function hairTexture(color: string, seed: number, curly = false): THREE.CanvasTexture {
	return painted(64, 64, (x, w, h) => {
		x.fillStyle = color; x.fillRect(0, 0, w, h);
		const r = rng(seed);
		for (let i = 0; i < 260; i++) {
			x.strokeStyle = shade(color, clamp(0.45 + r() * 1.0, 0, 1.4), 0.55); x.lineWidth = 1;
			const px = r() * w, py = r() * h;
			x.beginPath();
			if (curly) x.arc(px, py, 2 + r() * 3, 0, 4 + r() * 2); else { x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 4, py + 14); }
			x.stroke();
		}
		grain(x, w, h, 14, seed);
	}, true);
}
