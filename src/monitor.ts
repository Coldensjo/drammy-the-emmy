// The CRT on the desk, and DrämOS 97: a tiny immediate-mode window toolkit painted on a canvas.
import * as THREE from 'three';
import { loft, surface } from './geo.ts';
import { retro, type View } from './render.ts';
import { T, canvas, toTexture } from './textures.ts';
import { DESK_Y } from './office.ts';
import { clamp, damp } from './util.ts';

export const SW = 640, SH = 480;
type Ctx = CanvasRenderingContext2D;

export interface Region { id: string; x: number; y: number; w: number; h: number; act: () => void; hot?: boolean }

export class Ui {
	regions: Region[] = [];
	hover = '';
	focus = '';
	down = '';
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

		const beige = retro({ map: T.plastic('#d3ccb4') }), dark = retro({ map: T.plastic('#a9a28b') });
		const add = (g: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number) => { const o = new THREE.Mesh(g, m); o.position.set(px, py, pz); this.group.add(o); return o; };
		const cy = 0.355, W = this.W, H = this.H;
		// Bezel: four bars round the glass, then the big tube behind.
		add(new THREE.BoxGeometry(W + 0.11, 0.045, 0.07, 6, 1, 1), beige, 0, cy + H / 2 + 0.02, 0);
		add(new THREE.BoxGeometry(W + 0.11, 0.068, 0.07, 6, 1, 1), beige, 0, cy - H / 2 - 0.032, 0);
		for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.058, H + 0.09, 0.07, 1, 6, 1), beige, s * (W / 2 + 0.027), cy - 0.006, 0);
		const back = add(loft([{ y: 0, rx: 0.335, rz: 0.262, sq: 12 }, { y: 0.12, rx: 0.33, rz: 0.255, sq: 10 }, { y: 0.34, rx: 0.2, rz: 0.17, cz: 0.02, sq: 6 }, { y: 0.4, rx: 0.19, rz: 0.16, cz: 0.02, sq: 6 }], 16), beige, 0, cy, -0.02);
		back.rotation.x = -Math.PI / 2;
		add(loft([{ y: 0, rx: 0.17, rz: 0.15 }, { y: 0.02, rx: 0.17, rz: 0.15 }, { y: 0.05, rx: 0.09, rz: 0.08 }, { y: 0.1, rx: 0.08, rz: 0.08 }], 12), dark, 0, 0, -0.12);
		add(new THREE.BoxGeometry(0.022, 0.014, 0.012), retro({ color: '#58ff6a', unlit: true }), W / 2 - 0.01, cy - H / 2 - 0.036, 0.034);
		for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.026, 0.012, 0.01), dark, W / 2 - 0.09 - i * 0.036, cy - H / 2 - 0.036, 0.035);
		const [lc, lx] = canvas(96, 24);
		lx.fillStyle = '#d3ccb4'; lx.fillRect(0, 0, 96, 24); lx.fillStyle = '#4a4636'; lx.font = '20px Jersey'; lx.fillText('DRÄMTRON', 6, 18);
		add(new THREE.PlaneGeometry(0.12, 0.03), retro({ map: toTexture(lc, false, true) }), -W / 2 + 0.075, cy - H / 2 - 0.034, 0.0355);
		// Sticky note on the bezel.
		const [nc, nx] = canvas(64, 64);
		nx.fillStyle = '#ffe75e'; nx.fillRect(0, 0, 64, 64); nx.fillStyle = '#2a2a2a'; nx.font = '19px Jersey'; nx.fillText('pw:', 6, 20); nx.fillText('hammer', 4, 38); nx.fillText('123', 6, 56);
		const note = add(new THREE.PlaneGeometry(0.075, 0.075), retro({ map: toTexture(nc, false, true) }), W / 2 + 0.032, cy + H / 2 - 0.01, 0.038);
		note.rotation.z = -0.12;

		const bulge = (depth: number) => surface(9, 12, (u, v) => {
			const a = (u - 0.5) * 2, b = (v - 0.5) * 2;
			return new THREE.Vector3(a * W / 2, b * H / 2, depth * (1 - a * a * 0.55) * (1 - b * b * 0.55));
		});
		const black = add(bulge(0.022), retro({ color: '#050608', unlit: true }), 0, cy, 0.004);
		black.name = 'tube';
		this.mat = view.crtMaterial(this.tex);
		this.glass = new THREE.Mesh(bulge(0.022), this.mat);
		this.glass.matrixAutoUpdate = false;
		view.screenScene.add(this.glass);
		this.glass.userData.at = new THREE.Vector3(0, cy, 0.006);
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
