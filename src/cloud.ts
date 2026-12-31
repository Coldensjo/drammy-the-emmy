// Flames, smoke, foam, mist, sparks and receipts: one batch of flat pictures that always face you.
// See-through parts are drawn as a dot pattern, so nothing has to be sorted and it looks like 1998.
import * as THREE from 'three';
import { canvas } from './textures.ts';
import { clamp, rand, rng } from './util.ts';

const MAX = 1200, COLS = 8, ROWS = 4, CELL = 64, FLAMES = 16;
const PICTURES = { smoke: 16, foam: 17, mist: 18, spark: 19, paper: 20, flash: 21, chip: 22 } as const;
export type Picture = keyof typeof PICTURES;

export interface Puff {
	pic: Picture;
	p: THREE.Vector3;
	v: THREE.Vector3;
	/** Seconds to live. */
	left: number;
	size: number;
	/** Metres per second. */
	grow?: number;
	color?: string;
	alpha?: number;
	/** Downward pull. Negative rises. */
	fall?: number;
	drag?: number;
	spin?: number;
	/** Stops at this height. */
	floor?: number;
}
interface Live extends Puff { life: number; rot: number; rgb: THREE.Color }

function noise(seed: number) {
	const r = rng(seed), n = Array.from({ length: 64 * 16 }, r);
	/** Repeats every 16 steps upwards, so the flames loop. */
	return (x: number, y: number) => {
		const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
		const at = (i: number, j: number) => n[(((j % 16) + 16) % 16) * 64 + (((i % 64) + 64) % 64)];
		return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
	};
}

function atlas() {
	const [c, x] = canvas(COLS * CELL, ROWS * CELL), a = noise(4), b = noise(9), heat = [[92, 16, 8], [190, 40, 12], [238, 96, 18], [255, 168, 38], [255, 226, 92], [255, 250, 208]];
	const cell = (i: number, f: (u: number, v: number) => [number, number, number, number] | undefined) => {
		const d = x.createImageData(CELL, CELL);
		for (let py = 0; py < CELL; py++) for (let px = 0; px < CELL; px++) {
			const o = f((px + 0.5) / CELL, 1 - (py + 0.5) / CELL);
			if (o) d.data.set(o, (py * CELL + px) * 4);
		}
		x.putImageData(d, (i % COLS) * CELL, Math.floor(i / COLS) * CELL);
	};
	for (let f = 0; f < FLAMES; f++) cell(f, (u, v) => {
		const s = f / FLAMES * 16, sway = (a(3 + v * 1.5, v * 2 - s / 2) - 0.5) * v * 0.5;
		const n = a(u * 5 + 1, v * 4 - s) * 0.62 + b(u * 11, v * 8 - s) * 0.38, wide = 0.92 - v * 0.62, d = Math.abs(u - 0.5 + sway) * 2 / wide;
		const k = (1 - d * d) * (1.18 - v * 1.02) + (n - 0.52) * (0.35 + v * 1.5) - (v < 0.05 ? (0.05 - v) * 6 : 0);
		if (k < 0.16 || d > 1.15) return undefined;
		return [...heat[Math.min(5, Math.floor((k - 0.16) / 0.15))] as [number, number, number], 255];
	});
	const soft = (seed: number, rough: number, tone: (k: number, n: number) => [number, number, number, number]) => (u: number, v: number) => {
		const n = a(u * 6 + seed, v * 6) * 0.6 + b(u * 13, v * 13 + seed) * 0.4, d = Math.hypot(u - 0.5, v - 0.5) * 2, k = clamp(1 - d + (n - 0.5) * rough);
		return k > 0 ? tone(k, n) : undefined;
	};
	cell(PICTURES.smoke, soft(2, 0.8, (k, n) => { const g = 180 + n * 75; return [g, g, g, clamp(k * 1.5) * 235]; }));
	cell(PICTURES.foam, soft(11, 0.45, (k, n) => { const g = 214 + n * 41; return [g, g, 255, clamp(k * 5) * 255]; }));
	cell(PICTURES.mist, soft(21, 0.6, (k) => [255, 255, 255, clamp(k * 1.1) * 150]));
	cell(PICTURES.spark, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2; return d < 0.9 ? [255, 255, d < 0.4 ? 255 : 160, 255] : undefined; });
	cell(PICTURES.paper, (u, v) => u > 0.26 && u < 0.74 && v > 0.04 && v < 0.96 - 0.03 * (Math.floor(u * 30) % 2) ? ((v * 12) % 1 < 0.35 && u > 0.33 && u < 0.45 + a(1, Math.floor(v * 12)) * 0.22 ? [96, 98, 110, 255] : [250, 248, 238, 255]) : undefined);
	cell(PICTURES.flash, (u, v) => {
		const dx = u - 0.5, dy = v - 0.5, d = Math.hypot(dx, dy) * 2, k = 1 - d - Math.abs(Math.sin(Math.atan2(dy, dx) * 4)) * 0.55 * clamp(d * 2);
		return k > 0.02 ? [255, 214 + clamp(k * 2) * 41, 110 + clamp(k * 3) * 145, 255] : undefined;
	});
	cell(PICTURES.chip, (u, v) => Math.abs(u - 0.5) + Math.abs(v - 0.5) * 0.7 < 0.42 ? [255, 255, 255, 255] : undefined);
	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.NoColorSpace;
	t.magFilter = THREE.NearestFilter;
	t.minFilter = THREE.LinearFilter;
	t.generateMipmaps = false;
	return t;
}

const white = new THREE.Color('#ffffff'), TOP = new THREE.Vector3(0, 1, 0);

export class Cloud {
	mesh: THREE.Mesh;
	private pos = new Float32Array(MAX * 12);
	private uv = new Float32Array(MAX * 8);
	private col = new Float32Array(MAX * 16);
	private puffs: Live[] = [];
	private n = 0;
	private right = new THREE.Vector3();
	private up = new THREE.Vector3();
	private flat = new THREE.Vector3();

	constructor() {
		const g = new THREE.BufferGeometry(), idx = new Uint16Array(MAX * 6);
		for (let i = 0; i < MAX; i++) idx.set([0, 1, 2, 0, 2, 3].map(k => i * 4 + k), i * 6);
		for (const [name, data, size] of [['position', this.pos, 3], ['uv', this.uv, 2], ['tint', this.col, 4]] as const) { const a = new THREE.BufferAttribute(data, size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); }
		g.setIndex(new THREE.BufferAttribute(idx, 1));
		this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
			uniforms: { uMap: { value: atlas() } },
			side: THREE.DoubleSide,
			vertexShader: 'attribute vec4 tint; varying vec2 vUv; varying vec4 vTint; void main() { vUv = uv; vTint = tint; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
			fragmentShader: /* glsl */`
				uniform sampler2D uMap;
				varying vec2 vUv;
				varying vec4 vTint;
				float bayer(vec2 p) {
					ivec2 i = ivec2(mod(p, 4.0));
					int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
					return (float(m[i.y * 4 + i.x]) + 0.5) / 16.0;
				}
				void main() {
					vec4 t = texture2D(uMap, vUv);
					if (t.a * vTint.a <= bayer(gl_FragCoord.xy)) discard;
					gl_FragColor = vec4(t.rgb * vTint.rgb, 1.0);
				}`,
		}));
		this.mesh.frustumCulled = false;
	}

	private quad(cell: number, p: THREE.Vector3, w: number, h: number, c: THREE.Color, alpha: number, rx: THREE.Vector3, up: THREE.Vector3, flip = false) {
		if (this.n >= MAX) return;
		const i = this.n++, u0 = (cell % COLS) / COLS, v1 = 1 - Math.floor(cell / COLS) / ROWS, u1 = u0 + 1 / COLS, v0 = v1 - 1 / ROWS, e = 0.5 / (COLS * CELL), f = 0.5 / (ROWS * CELL);
		for (let k = 0; k < 4; k++) {
			const sx = k === 0 || k === 3 ? -w : w, sy = k < 2 ? -h : h;
			this.pos.set([p.x + rx.x * sx + up.x * sy, p.y + rx.y * sx + up.y * sy, p.z + rx.z * sx + up.z * sy], (i * 4 + k) * 3);
			this.uv.set([(sx < 0) !== flip ? u0 + e : u1 - e, sy < 0 ? v0 + f : v1 - f], (i * 4 + k) * 2);
			this.col.set([c.r, c.g, c.b, alpha], (i * 4 + k) * 4);
		}
	}

	/** Starts a new picture. Flames are drawn between this and `end`. */
	begin(cam: THREE.Camera) {
		this.n = 0;
		this.right.setFromMatrixColumn(cam.matrixWorld, 0);
		this.up.setFromMatrixColumn(cam.matrixWorld, 1);
		this.flat.copy(this.right).setY(0).normalize();
	}

	/** Stands on `foot`. `t` in seconds. */
	flame(foot: THREE.Vector3, w: number, h: number, t: number, flip = false) {
		this.quad(Math.floor(t * 15) % FLAMES, foot.clone().setY(foot.y + h / 2), w / 2, h / 2, white, 1, this.flat, TOP, flip);
	}

	puff(o: Puff) {
		if (this.puffs.length > 700) this.puffs.shift();
		this.puffs.push({ ...o, p: o.p.clone(), v: o.v.clone(), life: o.left, rot: rand(6.28), rgb: o.color ? new THREE.Color(o.color) : white });
	}

	/** A handful at once, flying outwards. */
	burst(n: number, o: Omit<Puff, 'v'> & { speed: number; lift?: number }) {
		for (let i = 0; i < n; i++) {
			const a = rand(6.28), s = o.speed * rand(0.3, 1);
			this.puff({ ...o, v: new THREE.Vector3(Math.cos(a) * s, (o.lift ?? 1) * rand(0.2, 1), Math.sin(a) * s), size: o.size * rand(0.6, 1.3), left: o.left * rand(0.6, 1.2) });
		}
	}

	end(dt: number) {
		const rx = new THREE.Vector3(), up = new THREE.Vector3();
		for (const o of this.puffs) {
			o.left -= dt;
			if (o.left <= 0) continue;
			o.v.y -= (o.fall ?? 0) * dt;
			if (o.drag) o.v.multiplyScalar(Math.exp(-o.drag * dt));
			o.p.addScaledVector(o.v, dt);
			if (o.floor !== undefined && o.p.y < o.floor) { o.p.y = o.floor; o.v.set(0, 0, 0); o.spin = 0; }
			o.rot += (o.spin ?? 0) * dt;
			o.size += (o.grow ?? 0) * dt;
			const c = Math.cos(o.rot), s = Math.sin(o.rot), k = o.left / o.life, half = o.size / 2;
			rx.copy(this.right).multiplyScalar(c).addScaledVector(this.up, s);
			up.copy(this.up).multiplyScalar(c).addScaledVector(this.right, -s);
			// Paper turns over while it falls.
			const thin = o.pic === 'paper' && o.spin ? Math.abs(Math.cos(o.rot * 1.7)) * 0.9 + 0.1 : 1;
			this.quad(PICTURES[o.pic], o.p, half * thin, half, o.rgb, (o.alpha ?? 1) * clamp(k * 2.2), rx, up);
		}
		this.puffs = this.puffs.filter(o => o.left > 0);
		const g = this.mesh.geometry;
		g.setDrawRange(0, this.n * 6);
		for (const k of ['position', 'uv', 'tint']) { const a = g.attributes[k] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * a.itemSize); a.needsUpdate = true; }
	}

	clear() { this.puffs = []; }

	/** One flame on a flat canvas, for the paperwork. */
	sketch(x: CanvasRenderingContext2D, frame: number, px: number, py: number, w: number, h: number) {
		const c = ((this.mesh.material as THREE.ShaderMaterial).uniforms.uMap.value as THREE.Texture).image as HTMLCanvasElement;
		x.imageSmoothingEnabled = false;
		x.drawImage(c, (frame % COLS) * CELL, Math.floor(frame / COLS) * CELL, CELL, CELL, px, py, w, h);
	}
}
