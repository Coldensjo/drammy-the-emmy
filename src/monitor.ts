// The monitor on the desk, and DrämOS 97: a tiny immediate-mode window toolkit painted on a canvas.
import * as THREE from 'three';
import { loft, surface } from './geo.ts';
import { retro, type View } from './render.ts';
import { T, canvas, toTexture } from './textures.ts';
import { DESK_Y } from './office.ts';
import { clamp, damp } from './util.ts';

export const SW = 640, SH = 480;
type Ctx = CanvasRenderingContext2D;

export interface Region { id: string; x: number; y: number; w: number; h: number; /** px is where it was clicked. */ act: (px?: number) => void; /** Left and right arrow keys. */ step?: (by: number) => void }

export class Ui {
	regions: Region[] = [];
	hover = '';
	focus = '';
	down = '';
	/** Where the pointer is, in canvas pixels. */
	px = -1;
	/** Set when the arrow keys were used last, so the focus ring only shows when it helps. */
	keys = false;
	constructor(public x: Ctx) { }

	begin(bg = '#1f7f80') {
		this.regions = [];
		const x = this.x;
		x.setTransform(1, 0, 0, 1, 0, 0);
		x.textAlign = 'left'; x.textBaseline = 'alphabetic';
		x.fillStyle = bg; x.fillRect(0, 0, SW, SH);
	}

	bevel(x0: number, y0: number, w: number, h: number, sunk = false, fill = '#c3c3c3') {
		const x = this.x;
		x.fillStyle = fill; x.fillRect(x0, y0, w, h);
		const [a, b] = sunk ? ['#7c7c7c', '#ffffff'] : ['#ffffff', '#7c7c7c'];
		x.fillStyle = a; x.fillRect(x0, y0, w, 2); x.fillRect(x0, y0, 2, h);
		x.fillStyle = b; x.fillRect(x0, y0 + h - 2, w, 2); x.fillRect(x0 + w - 2, y0, 2, h);
		x.fillStyle = sunk ? '#1c1c1c' : '#3a3a3a';
		if (sunk) { x.fillRect(x0 + 2, y0 + 2, w - 4, 1); x.fillRect(x0 + 2, y0 + 2, 1, h - 4); } else { x.fillRect(x0, y0 + h, w + 1, 1); x.fillRect(x0 + w, y0, 1, h + 1); }
	}

	window(x0: number, y0: number, w: number, h: number, title: string, color = '#0a2a86', color2 = '#3f84cf') {
		const x = this.x;
		x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(x0 + 6, y0 + 6, w, h);
		this.bevel(x0, y0, w, h);
		const g = x.createLinearGradient(x0, 0, x0 + w, 0);
		g.addColorStop(0, color); g.addColorStop(1, color2);
		x.fillStyle = g; x.fillRect(x0 + 4, y0 + 4, w - 8, 27);
		this.text(title, x0 + 12, y0 + 25, { size: 24, font: 'Jersey', color: '#fff' });
		for (const [i, s] of ['_', 'x'].entries()) {
			const bx = x0 + w - 56 + i * 25;
			this.bevel(bx, y0 + 7, 22, 20);
			this.text(s, bx + 11, y0 + 22, { size: 20, align: 'center' });
		}
	}

	text(t: string, x0: number, y0: number, o: { size?: number; font?: string; color?: string; align?: CanvasTextAlign } = {}) {
		const x = this.x;
		x.font = `${o.size ?? 26}px ${o.font ?? 'VT'}`;
		x.fillStyle = o.color ?? '#111';
		x.textAlign = o.align ?? 'left';
		x.fillText(t, x0, y0);
		x.textAlign = 'left';
	}

	/** Word-wrapped text. Returns the y after the last line. */
	para(t: string, x0: number, y0: number, w: number, o: { size?: number; font?: string; color?: string; lh?: number } = {}) {
		const x = this.x, size = o.size ?? 26, lh = o.lh ?? Math.round(size * 0.92);
		x.font = `${size}px ${o.font ?? 'VT'}`;
		for (const block of t.split('\n')) {
			let line = '';
			for (const word of block.split(' ')) {
				const next = line ? `${line} ${word}` : word;
				if (x.measureText(next).width > w && line) { this.text(line, x0, y0, o); y0 += lh; line = word; } else line = next;
				x.font = `${size}px ${o.font ?? 'VT'}`;
			}
			this.text(line, x0, y0, o);
			y0 += lh;
		}
		return y0;
	}

	button(id: string, x0: number, y0: number, w: number, h: number, label: string, act: () => void, o: { size?: number; font?: string; align?: CanvasTextAlign; disabled?: boolean; on?: boolean; key?: string; fill?: string } = {}) {
		const x = this.x, hot = this.hover === id || (this.keys && this.focus === id), pressed = this.down === id;
		this.bevel(x0, y0, w, h, pressed || o.on, o.disabled ? '#b6b6b6' : hot ? '#dfe6f2' : o.fill ?? '#c9c9c9');
		const size = o.size ?? 26, d = pressed ? 2 : 0;
		let tx = o.align === 'left' ? x0 + 14 : x0 + w / 2;
		if (o.key) {
			this.bevel(x0 + 8, y0 + (h - 28) / 2 + d, 28, 28, false, '#f2efe2');
			this.text(o.key, x0 + 22, y0 + h / 2 + 8 + d, { size: 24, font: 'Jersey', align: 'center' });
			tx = x0 + 46;
		}
		this.text(label, tx + d, y0 + h / 2 + size * 0.29 + d, { size, font: o.font, align: o.align ?? (o.key ? 'left' : 'center'), color: o.disabled ? '#7d7d7d' : '#111' });
		if (this.keys && this.focus === id) { x.strokeStyle = '#111'; x.lineWidth = 1; x.setLineDash([2, 2]); x.strokeRect(x0 + 5.5, y0 + 5.5, w - 11, h - 11); x.setLineDash([]); }
		if (!o.disabled) this.regions.push({ id, x: x0, y: y0, w, h, act });
	}

	/** One line of a form: label, then a value to flip through. Click the left half to go back, the right half to go on. */
	stepper(id: string, x0: number, y0: number, w: number, h: number, label: string, value: string, step: (by: number) => void, o: { swatch?: string; labelW?: number } = {}) {
		const x = this.x, lw = o.labelW ?? 84, bx = x0 + lw, bw = w - lw, on = this.hover === id, key = this.keys && this.focus === id, left = on && this.px < bx + bw / 2, b = h - 2;
		this.text(label, x0, y0 + h / 2 + 7, { size: 24, color: key ? '#0a2a86' : '#111' });
		this.bevel(bx + b, y0, bw - b * 2, b, true, key ? '#fff3b8' : on ? '#eef3fb' : '#fff');
		for (const s of [0, 1]) {
			const ax = s ? bx + bw - b : bx, hot = on && left === !s;
			this.bevel(ax, y0, b, b, this.down === id && hot, hot ? '#dfe6f2' : '#c9c9c9');
			x.fillStyle = '#111'; x.beginPath(); x.moveTo(ax + b * (s ? 0.36 : 0.64), y0 + b * 0.26); x.lineTo(ax + b * (s ? 0.7 : 0.3), y0 + b * 0.5); x.lineTo(ax + b * (s ? 0.36 : 0.64), y0 + b * 0.74); x.fill();
		}
		if (o.swatch) { x.fillStyle = '#111'; x.fillRect(bx + b + 7, y0 + 5, b * 1.4, b - 10); x.fillStyle = o.swatch; x.fillRect(bx + b + 8, y0 + 6, b * 1.4 - 2, b - 12); }
		this.text(value, bx + bw / 2 + (o.swatch ? 14 : 0), y0 + h / 2 + 7, { size: 24, align: 'center' });
		this.regions.push({ id, x: bx, y: y0, w: bw, h: b, step, act: px => step(px !== undefined && px < bx + bw / 2 ? -1 : 1) });
	}

	bar(x0: number, y0: number, w: number, h: number, k: number, color: string) {
		this.bevel(x0, y0, w, h, true, '#fff');
		const n = Math.floor((w - 8) / 11), on = Math.round(clamp(k) * n);
		this.x.fillStyle = color;
		for (let i = 0; i < on; i++) this.x.fillRect(x0 + 5 + i * 11, y0 + 5, 9, h - 10);
	}

	/** The 1997 way to make a title: extrude, gradient, outline. */
	wordArt(t: string, cx: number, y0: number, size: number, skew = -0.12, depth = 7) {
		const x = this.x;
		x.save();
		x.translate(cx, y0);
		x.transform(1, skew * 0.35, skew, 1, 0, 0);
		x.font = `${size}px Jersey`;
		x.textAlign = 'center';
		for (let i = depth; i > 0; i--) { x.fillStyle = i === depth ? '#1a0a30' : '#5a1d6b'; x.fillText(t, i, i); }
		x.lineWidth = size * 0.07; x.lineJoin = 'round'; x.strokeStyle = '#2b0f45'; x.strokeText(t, 0, 0);
		const g = x.createLinearGradient(0, -size * 0.62, 0, 0);
		g.addColorStop(0, '#fff27a'); g.addColorStop(0.45, '#ff9a1f'); g.addColorStop(0.55, '#ff4a3a'); g.addColorStop(1, '#d0259a');
		x.fillStyle = g; x.fillText(t, 0, 0);
		x.restore();
	}

	taskbar(clock: string, note = '') {
		this.bevel(0, SH - 34, SW, 34);
		this.bevel(4, SH - 30, 84, 26);
		const x = this.x;
		x.fillStyle = '#d0331f'; x.fillRect(11, SH - 25, 13, 8); x.fillStyle = '#b8864e'; x.fillRect(16, SH - 17, 3, 11);
		this.text('Start', 31, SH - 9, { size: 24, font: 'Jersey' });
		this.bevel(SW - 86, SH - 30, 82, 26, true);
		this.text(clock, SW - 45, SH - 10, { size: 24, align: 'center' });
		if (note) this.text(note, 102, SH - 10, { size: 24 });
	}

	at(px: number, py: number): Region | undefined {
		for (let i = this.regions.length - 1; i >= 0; i--) { const r = this.regions[i]; if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return r; }
		return undefined;
	}

	move(dir: number) {
		this.keys = true;
		if (!this.regions.length) return;
		const i = this.regions.findIndex(r => r.id === this.focus);
		this.focus = this.regions[i < 0 ? (dir > 0 ? 0 : this.regions.length - 1) : (i + dir + this.regions.length) % this.regions.length].id;
	}
	press() { this.regions.find(r => r.id === this.focus)?.act(); }
	/** Left and right change a form line. Returns false when there is none in focus. */
	step(by: number) { const r = this.keys ? this.regions.find(k => k.id === this.focus && k.step) : undefined; r?.step!(by); return !!r; }
}

export class Monitor {
	group = new THREE.Group();
	ui: Ui;
	private tex: THREE.CanvasTexture;
	private mat: THREE.ShaderMaterial;
	private glass: THREE.Mesh;
	private glitch = 0;
	private wobble = 0;
	private wobbleV = 0;
	private baseY = 0;
	private W = 0.565;
	private H = 0.424;

	constructor(view: View) {
		const [c, x] = canvas(SW, SH);
		this.ui = new Ui(x);
		this.tex = toTexture(c, false, true);
		this.tex.anisotropy = 8;
		this.group.position.set(-0.43, DESK_Y, -0.985);
		this.group.rotation.y = this.baseY = 0.27;

		const shell = retro({ map: T.plastic('#1b1c20') }), dark = retro({ map: T.plastic('#2a2c31') });
		const add = (g: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number) => { const o = new THREE.Mesh(g, m); o.position.set(px, py, pz); this.group.add(o); return o; };
		const cy = 0.355, W = this.W, H = this.H;
		// A flat black office screen: thin frame, slab of a back, pole and foot.
		add(new THREE.BoxGeometry(W + 0.05, 0.026, 0.04, 6, 1, 1), shell, 0, cy + H / 2 + 0.012, 0);
		add(new THREE.BoxGeometry(W + 0.05, 0.05, 0.04, 6, 1, 1), shell, 0, cy - H / 2 - 0.024, 0);
		for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.026, H + 0.06, 0.04, 1, 6, 1), shell, s * (W / 2 + 0.012), cy - 0.006, 0);
		add(new THREE.BoxGeometry(W + 0.05, H + 0.07, 0.02, 4, 4, 1), shell, 0, cy - 0.012, -0.03);
		add(new THREE.BoxGeometry(0.34, 0.26, 0.04), dark, 0, cy - 0.01, -0.055);
		add(new THREE.BoxGeometry(0.07, 0.3, 0.035), dark, 0, 0.16, -0.075);
		add(loft([{ y: 0, rx: 0.15, rz: 0.1, sq: 5 }, { y: 0.012, rx: 0.147, rz: 0.097, sq: 5 }], 14), dark, 0, 0, -0.04);
		add(new THREE.BoxGeometry(0.018, 0.005, 0.004), retro({ color: '#58c8ff', unlit: true }), 0, cy - H / 2 - 0.041, 0.021);
		const label = (w: number, h: number, pw: number, ph: number, px: number, py: number, pz: number, draw: (x: Ctx) => void) => { const [lc, lx] = canvas(w, h); draw(lx); return add(new THREE.PlaneGeometry(pw, ph), retro({ map: toTexture(lc, false, true) }), px, py, pz); };
		label(96, 24, 0.1, 0.025, 0, cy - H / 2 - 0.023, 0.0205, x => { x.fillStyle = '#1b1c20'; x.fillRect(0, 0, 96, 24); x.fillStyle = '#b8bcc2'; x.font = '20px Jersey'; x.textAlign = 'center'; x.fillText('DRÄMTRON', 48, 18); });
		// Whose screen this is, in case anyone wondered.
		label(80, 26, 0.1, 0.0325, W / 2 - 0.045, cy - H / 2 - 0.024, 0.0207, x => { x.fillStyle = '#f6f6f3'; x.fillRect(0, 0, 80, 26); x.fillStyle = '#111'; x.font = '25px Jersey'; x.textAlign = 'center'; x.fillText('EMMY', 40, 21); });
		const note = label(96, 96, 0.088, 0.088, W / 2 + 0.052, cy + H / 2 - 0.075, 0.023, x => {
			x.fillStyle = '#7cc4ee'; x.fillRect(0, 0, 96, 96); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(0, 0, 96, 16);
			x.fillStyle = '#16283a'; x.font = '23px Jersey'; x.textAlign = 'center'; x.fillText('PRIORITERA', 48, 32); x.fillText('RÄTT!', 48, 52);
			x.fillStyle = '#8fd23f'; x.beginPath(); x.arc(48, 74, 15, 0, 7); x.fill(); x.fillStyle = '#16283a'; x.fillRect(42, 67, 3, 5); x.fillRect(51, 67, 3, 5); x.strokeStyle = '#16283a'; x.lineWidth = 2.5; x.beginPath(); x.arc(48, 75, 8, 0.3, 2.84); x.stroke();
		});
		note.rotation.z = -0.06;

		const bulge = (depth: number) => surface(9, 12, (u, v) => {
			const a = (u - 0.5) * 2, b = (v - 0.5) * 2;
			return new THREE.Vector3(a * W / 2, b * H / 2, depth * (1 - a * a * 0.55) * (1 - b * b * 0.55));
		});
		const black = add(bulge(0.004), retro({ color: '#050608', unlit: true }), 0, cy, 0.012);
		black.name = 'tube';
		this.mat = view.crtMaterial(this.tex);
		this.glass = new THREE.Mesh(bulge(0.004), this.mat);
		this.glass.matrixAutoUpdate = false;
		view.screenScene.add(this.glass);
		this.glass.userData.at = new THREE.Vector3(0, cy, 0.016);
	}

	/** Where to look for the full-screen menu view. */
	focusPose(fov: number, aspect: number) {
		this.group.updateWorldMatrix(true, false);
		const c = this.group.localToWorld(new THREE.Vector3(0, 0.355, 0.02)), n = new THREE.Vector3(Math.sin(this.baseY), 0, Math.cos(this.baseY));
		const half = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
		const d = Math.max(this.H / 2 / half, this.W / 2 / (half * aspect)) * 1.24;
		return { pos: c.clone().addScaledVector(n, d), target: c };
	}

	smack() { this.glitch = 1; this.wobbleV += 1.6; }

	private ray = new THREE.Raycaster();
	/** Canvas coordinates under the pointer, or undefined when it is not on the glass. */
	pointer(ndc: THREE.Vector2, cam: THREE.Camera): { x: number; y: number } | undefined {
		this.ray.setFromCamera(ndc, cam);
		const hit = this.ray.intersectObject(this.glass, false)[0];
		return hit?.uv ? { x: hit.uv.x * SW, y: (1 - hit.uv.y) * SH } : undefined;
	}

	/** Is the pointer anywhere on the monitor, bezel included? */
	over(ndc: THREE.Vector2, cam: THREE.Camera) {
		this.ray.setFromCamera(ndc, cam);
		return this.ray.intersectObject(this.group, true)[0]?.point;
	}

	commit() { this.tex.needsUpdate = true; }

	update(dt: number, time: number) {
		this.glitch = Math.max(0, damp(this.glitch, 0, 6, dt) - dt * 0.1);
		this.wobbleV += (-this.wobble * 300 - this.wobbleV * 9) * dt;
		this.wobble += this.wobbleV * dt;
		this.group.rotation.set(this.wobble * 0.5, this.baseY + this.wobble * 0.3, 0);
		this.mat.uniforms.uGlitch.value = this.glitch;
		this.mat.uniforms.uTime.value = time;
		this.group.updateWorldMatrix(true, false);
		this.glass.matrix.copy(this.group.matrixWorld).multiply(new THREE.Matrix4().setPosition(this.glass.userData.at));
		this.glass.matrixWorldNeedsUpdate = true;
	}
}
