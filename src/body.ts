// A jointed low-poly colleague: geometry, face swaps and animation. No game rules in here.
import * as THREE from 'three';
import { loft, starShape, surface, tiledBox } from './geo.ts';
import type { Look } from './looks.ts';
import type { Act } from './people.ts';
import { retro } from './render.ts';
import { FACE, JACKET, PANTS, PIKE, T, clothTexture, faceTexture, hairTexture, holidayTexture, skinTexture, torsoTexture, type Mood } from './textures.ts';
import { clamp, damp, lerp, mix, pick, rng } from './util.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RAD = Math.PI / 180;
const HEAD_H = 0.3;
const UPPER = 0.27, FORE = 0.31;
const gauss = (x: number, m: number, s: number) => Math.exp(-((x - m) ** 2) / (2 * s * s));

/* ---------------------------------------------------------------- the head */

const PROFILE: [number, number, number, number][] = [
	[0, 0.046, 0.05, 0.026], [0.05, 0.066, 0.071, 0.018], [0.14, 0.085, 0.091, 0.006], [0.25, 0.097, 0.103, 0], [0.4, 0.106, 0.111, -0.002],
	[0.55, 0.11, 0.115, -0.004], [0.68, 0.11, 0.118, -0.006], [0.8, 0.103, 0.113, -0.008], [0.9, 0.084, 0.093, -0.008], [0.965, 0.054, 0.06, -0.007], [1, 0.004, 0.004, -0.006],
];

/** Point on the skull. `a` in radians with 0 = straight ahead, v = 0 chin to 1 crown. */
function headPoint(l: Look, a: number, v: number): THREE.Vector3 {
	v = clamp(v);
	let i = 0;
	while (i < PROFILE.length - 2 && PROFILE[i + 1][0] < v) i++;
	const p = PROFILE[i], q = PROFILE[i + 1], t = (v - p[0]) / (q[0] - p[0]);
	const jaw = lerp(l.jaw, 1, clamp(v / 0.35));
	const rx = lerp(p[1], q[1], t) * l.headW * jaw, rz = lerp(p[2], q[2], t) * lerp(1, l.headW, 0.5), cz = lerp(p[3], q[3], t);
	const deg = Math.atan2(Math.sin(a), Math.cos(a)) / RAD;
	let d = 0;
	const e = gauss(Math.abs(deg), FACE.eyeAngle, 11);
	d -= 0.0085 * e * gauss(v, FACE.eye, 0.05);
	d += 0.006 * gauss(deg, 0, 34) * gauss(v, FACE.brow + 0.015, 0.035);
	d += 0.005 * gauss(Math.abs(deg), 40, 12) * gauss(v, 0.44, 0.06);
	d += 0.012 * l.jaw * gauss(deg, 0, 17) * gauss(v, 0.06, 0.05);
	d += 0.006 * gauss(deg, 0, 15) * gauss(v, FACE.mouth, 0.05);
	if (l.age > 0.5) d += 0.005 * gauss(Math.abs(deg), 34, 12) * gauss(v, 0.15, 0.06);
	return V(Math.sin(a) * (rx + d), v * HEAD_H * l.headH, Math.cos(a) * (rz + d) + cz);
}

function buildHead(l: Look, kit: Kit) {
	const g = new THREE.Group();
	const rows = [0, 0.03, 0.08, 0.15, 0.2, 0.25, 0.31, 0.38, 0.46, 0.52, 0.58, 0.64, 0.7, 0.79, 0.88, 0.95, 1];
	const faceMat = retro({ map: kit.faces.idle });
	const skull = new THREE.Mesh(surface(rows.length, 22, (u, v) => {
		// Pack more columns towards the face.
		const s = (u - 0.5) * 2, a = Math.sign(s) * Math.pow(Math.abs(s), 1.25) * Math.PI;
		return headPoint(l, a, rows[Math.round(v * (rows.length - 1))]);
	}), faceMat);
	// Texture follows the true angle and height, not the packed grid.
	const uv = skull.geometry.attributes.uv as THREE.BufferAttribute;
	for (let i = 0; i < uv.count; i++) {
		const s = (uv.getX(i) - 0.5) * 2;
		uv.setXY(i, 0.5 + Math.sign(s) * Math.pow(Math.abs(s), 1.25) * 0.5, rows[Math.round(uv.getY(i) * (rows.length - 1))]);
	}
	g.add(skull);

	const noseSkin = kit.nose;
	const n = l.nose, front = (v: number) => headPoint(l, 0, v);
	const top = front(FACE.eye + 0.03), base = front(FACE.nose - 0.02);
	const w = 0.0185 * (0.65 + n * 0.45), dep = 0.03 * n, hy = HEAD_H * l.headH;
	const tip = V(0, FACE.nose * hy + 0.004, base.z + dep);
	const P = [
		V(-0.007, top.y, top.z - 0.002), V(0.007, top.y, top.z - 0.002),
		V(-w * 0.55, tip.y + 0.014, tip.z - 0.007), V(w * 0.55, tip.y + 0.014, tip.z - 0.007),
		V(-w * 1.1, base.y + 0.004, base.z - 0.006), V(w * 1.1, base.y + 0.004, base.z - 0.006),
		V(-w * 0.5, tip.y - 0.008, tip.z - 0.003), V(w * 0.5, tip.y - 0.008, tip.z - 0.003),
	];
	const ng = new THREE.BufferGeometry();
	ng.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap(p => [p.x, p.y, p.z]), 3));
	ng.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap((p, i) => [i % 2, i / 8]), 2));
	ng.setIndex([0, 2, 1, 1, 2, 3, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5, 4, 5, 6, 5, 7, 6]);
	ng.computeVertexNormals();
	g.add(new THREE.Mesh(ng, noseSkin));
	const nostril = retro({ color: mix(l.skin, '#1a0805', 0.8) });
	for (const s of [-1, 1]) {
		const h = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 5, 4), nostril);
		h.position.set(s * w * 0.42, tip.y - 0.0075, tip.z - 0.009);
		g.add(h);
	}

	if (l.hair !== 'headscarf' && l.hair !== 'long' && l.hair !== 'bob') for (const s of [-1, 1]) {
		const ear = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), noseSkin);
		const p = headPoint(l, s * 92 * RAD, 0.47);
		ear.scale.set(0.4, 1.1, 0.72);
		ear.position.set(p.x + s * 0.004, p.y, p.z - 0.004);
		ear.rotation.y = s * 0.35;
		g.add(ear);
	}

	const hair = buildHair(l, kit.seed, kit.hair);
	if (hair.length) g.add(...hair);

	if (l.mustache) for (const s of [-1, 1]) {
		const m = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), kit.beard);
		const p = headPoint(l, s * 9 * RAD, 0.29);
		m.scale.set(1.15 * l.mustache, 0.42 * (0.5 + l.mustache * 0.6), 0.55);
		m.position.set(p.x + s * 0.006 * l.mustache, p.y, p.z + 0.005);
		m.rotation.z = -s * 0.32;
		g.add(m);
	}
	if (l.beard) {
		const bm = new THREE.Mesh(surface(5, 12, (u, v) => {
			const a = (u - 0.5) * 2.5, vv = lerp(-0.02, 0.17, v);
			const p = headPoint(l, a, Math.max(0.01, vv));
			const k = 1 + 0.16 * l.beard! * (1 - Math.abs(u - 0.5) * 1.8);
			return V(p.x * 1.04, vv * HEAD_H * l.headH - 0.03 * l.beard! * (1 - v) * (1 - Math.abs(u - 0.5) * 2), p.z * k);
		}), kit.beard);
		g.add(bm);
	}

	let glasses: THREE.Group | undefined;
	if (l.glasses) {
		glasses = new THREE.Group();
		const shades = l.glasses === 'shades';
		const frame = retro({ color: shades ? '#101014' : l.glasses === 'square' ? '#17161a' : '#8c7433' });
		const lens = retro({ color: shades ? '#15171f' : '#dcecf2', transparent: !shades, opacity: shades ? 1 : 0.16, depthWrite: shades });
		const z = headPoint(l, 0, FACE.eye).z + 0.02;
		for (const s of [-1, 1]) {
			const sides = l.glasses === 'round' ? 10 : 4;
			const ring = new THREE.Mesh(new THREE.TorusGeometry(l.glasses === 'round' ? 0.031 : 0.036, 0.0036, 4, sides), frame);
			const pane = new THREE.Mesh(new THREE.CircleGeometry(l.glasses === 'round' ? 0.031 : 0.036, sides), lens);
			const h = new THREE.Group();
			h.add(ring, pane);
			if (sides === 4) { ring.rotation.z = pane.rotation.z = Math.PI / 4; h.scale.set(1.18, 0.86, 1); }
			h.position.set(s * 0.044 * l.headW, FACE.eye * HEAD_H * l.headH, z);
			h.rotation.y = s * 0.22;
			const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.006, 0.115), frame);
			arm.position.set(s * 0.101 * l.headW, FACE.eye * HEAD_H * l.headH + 0.004, z - 0.067);
			glasses.add(h, arm);
		}
		const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.005, 0.005), frame);
		bridge.position.set(0, FACE.eye * HEAD_H * l.headH + 0.006, z + 0.006);
		glasses.add(bridge);
		g.add(glasses);
	}

	return { group: g, faceMat, glasses };
}

function buildHair(l: Look, seed: number, mat: THREE.Material): THREE.Mesh[] {
	const r = rng(seed + 77);
	const bump = Array.from({ length: 400 }, () => r());
	const H = HEAD_H * l.headH;
	if (l.hair === 'bald') return [];
	if (l.hair === 'headscarf') return buildScarf(l, mat);
	type Shape = { lo: (d: number) => number; hi: (d: number) => number; th: (d: number, s: number, k: number) => number };
	const all = () => 1;
	const long: Shape = { lo: d => d < 34 ? 0.81 : d < 72 ? lerp(0.81, 0.5, (d - 34) / 38) : 0.3, hi: all, th: (d, s) => 0.012 + 0.012 * Math.sin(s * 2.4) + (d > 60 ? 0.006 : 0) };
	const styles: Record<Exclude<Look['hair'], 'bald' | 'headscarf'>, Shape> = {
		// d = degrees from the front, s = 0 at the hairline to 1 at the top, k = a random number per vertex
		short: { lo: d => d < 50 ? 0.8 : d < 100 ? lerp(0.8, 0.5, (d - 50) / 50) : 0.22, hi: all, th: (d, s) => 0.005 + 0.014 * Math.sin(s * 2.2) },
		buzz: { lo: d => d < 50 ? 0.81 : d < 100 ? lerp(0.81, 0.5, (d - 50) / 50) : 0.2, hi: all, th: () => 0.0085 },
		balding: { lo: d => d < 62 ? 0.72 : d < 100 ? lerp(0.72, 0.48, (d - 62) / 38) : 0.18, hi: d => d < 62 ? 0.74 : lerp(0.74, 0.87, (d - 62) / 118), th: (d, s, k) => d < 60 ? -0.006 : 0.004 + (0.013 * Math.sin(s * 3.1) + k * 0.004) * clamp((d - 66) / 40) },
		curly: { lo: d => d < 45 ? 0.77 : d < 95 ? lerp(0.77, 0.36, (d - 45) / 50) : 0.12, hi: all, th: (d, s, k) => 0.022 + 0.02 * Math.sin(s * 2.6 + 0.3) + k * 0.018 },
		afro: { lo: d => d < 45 ? 0.76 : d < 95 ? lerp(0.76, 0.34, (d - 45) / 50) : 0.14, hi: all, th: (d, s, k) => 0.042 + 0.036 * Math.sin(s * 2.5 + 0.4) + k * 0.009 },
		messy: { lo: d => d < 55 ? 0.77 : d < 100 ? lerp(0.77, 0.42, (d - 55) / 45) : 0.16, hi: all, th: (d, s, k) => 0.008 + 0.016 * s + k * (0.014 + 0.026 * s) },
		slick: { lo: d => d < 40 ? 0.83 : d < 100 ? lerp(0.83, 0.5, (d - 40) / 60) : 0.12, hi: all, th: (d, s) => 0.006 + 0.012 * Math.sin(s * 2.4) + (d > 120 ? 0.01 * (1 - s) : 0) },
		ponytail: { lo: d => d < 40 ? 0.82 : d < 100 ? lerp(0.82, 0.5, (d - 40) / 60) : 0.26, hi: all, th: (d, s) => 0.005 + 0.012 * Math.sin(s * 2.4) },
		bun: { lo: d => d < 45 ? 0.79 : d < 100 ? lerp(0.79, 0.44, (d - 45) / 55) : 0.2, hi: all, th: (d, s, k) => 0.012 + 0.014 * Math.sin(s * 2.4) + k * 0.004 },
		bob: long, long,
	};
	const st = styles[l.hair];
	const rows = 8, sides = 20, c = V(0, 0.5 * HEAD_H * l.headH, 0);
	const shell = new THREE.Mesh(surface(rows, sides, (u, v) => {
		const a = (u - 0.5) * Math.PI * 2, d = Math.abs(a) / RAD;
		const j = Math.round(v * (rows - 1)), i = Math.round(u * sides) % sides;
		const lo = st.lo(d), hi = st.hi(d);
		const p = headPoint(l, a, lerp(lo, hi, v));
		const th = j === 0 ? 0.003 : st.th(d, v, bump[(j * sides + i) % bump.length]);
		return p.clone().add(p.clone().sub(c).normalize().multiplyScalar(th));
	}), mat);
	const uv = shell.geometry.attributes.uv as THREE.BufferAttribute;
	for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 1.5);
	const out = [shell];
	const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0) => {
		const m = new THREE.Mesh(g, mat);
		m.position.set(x, y, z);
		m.rotation.set(rx, 0, rz);
		out.push(m);
		return m;
	};
	if (l.hair === 'long' || l.hair === 'bob') {
		// A curtain from temple to temple round the back.
		const from = 58 * RAD, bob = l.hair === 'bob';
		out.push(new THREE.Mesh(surface(7, 18, (u, v) => {
			const a = Math.PI + (u - 0.5) * 2 * (Math.PI - from), d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / RAD, back = clamp((d - 58) / 70);
			const y = lerp(bob ? lerp(0.1, 0.02, back) * H : lerp(-0.045, -0.2, back), 0.8 * H, v), low = 1 - v;
			const p = headPoint(l, a, Math.max(0.42, y / H)), out = 1.13 + (bob ? 0.12 * Math.sin(low * 2.4) : 0.1 * Math.sin(low * 2.8) + 0.05 * low);
			return V(p.x * out, y, p.z * out - (bob ? 0 : 0.028 * low * back));
		}), mat));
		const cv = out[1].geometry.attributes.uv as THREE.BufferAttribute;
		for (let i = 0; i < cv.count; i++) cv.setXY(i, cv.getX(i) * 4, cv.getY(i) * 1.8);
	}
	if (l.hair === 'ponytail') {
		add(new THREE.SphereGeometry(0.028, 6, 5), 0, 0.72 * H, -0.125);
		add(loft([{ y: 0, rx: 0.006, rz: 0.006 }, { y: 0.06, rx: 0.026, rz: 0.022 }, { y: 0.15, rx: 0.032, rz: 0.026 }, { y: 0.23, rx: 0.016, rz: 0.014 }], 7), 0, 0.72 * H - 0.215, -0.175, 0.2);
	}
	if (l.hair === 'bun') add(new THREE.SphereGeometry(0.05, 8, 6), 0, 0.97 * H, -0.06);
	if (l.hair === 'messy') for (let i = 0; i < 9; i++) {
		const a = r() * 6.3, p = headPoint(l, a, 0.86 + r() * 0.1);
		add(new THREE.ConeGeometry(0.02, 0.06 + r() * 0.03, 4), p.x * 1.05, p.y + 0.02, p.z * 1.05, Math.cos(a) * 0.9, -Math.sin(a) * 0.9);
	}
	return out;
}

/** Covers hair, ears and neck and leaves the face free. */
function buildScarf(l: Look, mat: THREE.Material): THREE.Mesh[] {
	const H = HEAD_H * l.headH, c = V(0, 0.5 * H, 0);
	const cols = [-180, -150, -122, -98, -80, -67, -58, -51, -44, -30, -15, 0, 15, 30, 44, 51, 58, 67, 80, 98, 122, 150, 180];
	const edge = (d: number) => d <= 30 ? 0.83 : d <= 44 ? lerp(0.83, 0.77, (d - 30) / 14) : d <= 51 ? lerp(0.77, 0.6, (d - 44) / 7) : d <= 58 ? lerp(0.6, 0.3, (d - 51) / 7) : d <= 67 ? lerp(0.3, 0.02, (d - 58) / 9) : lerp(0.02, -0.3, clamp((d - 67) / 40));
	const hood = new THREE.Mesh(surface(10, cols.length - 1, (u, v) => {
		const deg = cols[Math.round(u * (cols.length - 1))], a = deg * RAD, h = lerp(edge(Math.abs(deg)), 1, v);
		const p = headPoint(l, a, Math.max(0.3, h)), n = p.clone().sub(c).normalize();
		p.addScaledVector(n, v === 0 ? 0.006 : 0.017 + 0.006 * Math.sin(v * 3 + Math.abs(deg) / 40));
		if (h < 0.3) { const t = clamp((0.3 - h) / 0.55); p.set(Math.sin(a) * lerp(Math.hypot(p.x, p.z), 0.155, t), h * H, Math.cos(a) * lerp(Math.hypot(p.x, p.z), 0.13, t)); }
		return p;
	}), mat);
	const wrap = new THREE.Mesh(loft([{ y: -0.115, rx: 0.168, rz: 0.135 }, { y: -0.06, rx: 0.125, rz: 0.112, cz: 0.008 }, { y: -0.015, rx: 0.095, rz: 0.092, cz: 0.012 }, { y: 0.02, rx: 0.088, rz: 0.084, cz: 0.012 }], 14, 'none'), mat);
	return [hood, wrap];
}

/* ---------------------------------------------------------------- the body */

export type Pose = 'walk' | 'talk' | 'hold' | 'flail' | 'tray' | 'phone' | 'dangle' | 'rage' | 'guard' | 'throw' | 'crawl';

/** What can come off. Left and right as you see them. */
export type Part = 'armL' | 'armR' | 'legL' | 'legR' | 'head';

/** Paint and materials for one look. Shared by everyone wearing it, because painting takes far longer than building. */
interface Kit { seed: number; faces: Record<Mood, THREE.Texture>; torso: THREE.Material; sleeve: THREE.Material; legs: THREE.Material; shoes: THREE.Material; skin: THREE.Material; nose: THREE.Material; hair: THREE.Material; beard: THREE.Material }
const kits = new Map<string, Kit>();
const keyOf = (l: Look, name: string) => JSON.stringify([name, l]);

function kitFor(l: Look, name: string): Kit {
	const key = keyOf(l, name);
	let k = kits.get(key);
	if (!k) {
		const seed = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);
		const face = (m: Mood) => faceTexture(l, m, seed), curly = l.hair === 'curly' || l.hair === 'afro';
		k = {
			seed, faces: { idle: face('idle'), talk: face('talk'), hurt: face('hurt'), dizzy: face('dizzy') },
			torso: retro({ map: l.guest ? holidayTexture(seed, true) : torsoTexture(l, name, seed) }), sleeve: retro({ map: l.guest ? holidayTexture(seed + 1, false) : clothTexture(l.boss ? JACKET : PIKE, seed) }), legs: retro({ map: clothTexture(l.guest ? '#b7a27a' : PANTS, seed + 3) }), shoes: retro({ map: T.plastic(l.shoes) }),
			skin: retro({ map: skinTexture(l.skin, seed + 4) }), nose: retro({ map: skinTexture(mix(l.skin, '#c8503c', 0.06 + l.blush * 0.18), seed + 1) }),
			hair: retro({ map: l.hair === 'headscarf' ? clothTexture(l.hairColor, seed + 2) : hairTexture(l.hairColor, seed + 2, curly), side: THREE.DoubleSide }), beard: retro({ map: hairTexture(l.browColor, seed + 2, curly), side: THREE.DoubleSide }),
		};
		kits.set(key, k);
	}
	return k;
}

/** Frees the paint of a look nobody wears any more. */
export function forget(l: Look, name: string) {
	const key = keyOf(l, name), k = kits.get(key);
	if (!k) return;
	kits.delete(key);
	for (const t of Object.values(k.faces)) t.dispose();
	for (const m of [k.torso, k.sleeve, k.legs, k.shoes, k.skin, k.nose, k.hair, k.beard]) { ((m as THREE.ShaderMaterial).uniforms.uMap.value as THREE.Texture).dispose(); m.dispose(); }
}

const stuff = new Map<string, THREE.Material>();
/** Materials for things people carry: made once, then shared. */
const shared = (id: string, map: () => THREE.Texture) => { let m = stuff.get(id); if (!m) stuff.set(id, m = retro({ map: map() })); return m; };

const starGeo = starShape(), starMat = retro({ color: '#ffe23a', unlit: true, side: THREE.DoubleSide });
const bumpMat = retro({ color: '#f08a78' });
const DOWN = V(0, -1, 0);

interface Arm { shoulder: THREE.Group; elbow: THREE.Group; hand: THREE.Group; side: number }
interface Leg { hip: THREE.Group; knee: THREE.Group; foot: THREE.Group; side: number }

export class Body {
	root = new THREE.Group();
	hips = new THREE.Group();
	torso = new THREE.Group();
	head = new THREE.Group();
	glasses?: THREE.Group;
	hat?: THREE.Group;
	tray?: THREE.Group;
	/** Whatever they carry. Flies off when hit. */
	carried: THREE.Object3D[] = [];
	readonly headScale: number;
	pose: Pose = 'walk';
	mood: Mood = 'idle';
	talking = false;
	/** 0 to 1, how much the legs move. */
	stride = 0;
	phase = Math.random() * 6;
	/** Extra lean in radians: + is forward. */
	lean = 0;
	sway = 0;
	/** Head tracking: yaw/pitch towards the player. */
	lookYaw = 0;
	lookPitch = 0;
	private squash = 0;
	private squashV = 0;
	private bump: THREE.Mesh;
	private bumpSize = 0;
	private bumpTarget = 0;
	private stars = new THREE.Group();
	private arms: Arm[] = [];
	private legs: Leg[] = [];
	private lost = new Set<Part>();
	/** Lifts the head off the neck, in metres. */
	headLift = 0;
	private kit: Kit;
	private faceMat: THREE.ShaderMaterial;
	private shadow: THREE.Mesh;
	private t = Math.random() * 10;

	constructor(public look: Look, name: string, act?: Act) {
		const l = look, kit = this.kit = kitFor(l, name);
		const topMat = kit.torso, sleeveMat = kit.sleeve, legMat = kit.legs, shoeMat = kit.shoes, skinMat = kit.skin;
		const b = l.belly, fem = l.curvy ? 1 : 0;

		this.root.scale.setScalar(l.height);
		this.root.add(this.hips);
		this.hips.position.y = 0.9;
		this.hips.add(this.torso);

		const sh = lerp(0.19, 0.165, fem);
		this.torso.add(new THREE.Mesh(loft([
			{ y: -0.07, rx: 0.15 + fem * 0.012, rz: 0.11, sq: 2.3 },
			{ y: 0.04, rx: 0.152 + b * 0.035, rz: 0.108 + b * 0.05, cz: b * 0.035, sq: 2.3 },
			{ y: 0.15, rx: 0.145 - fem * 0.016 + b * 0.05, rz: 0.104 + b * 0.075, cz: b * 0.055, sq: 2.3 },
			{ y: 0.26, rx: 0.155 - fem * 0.008 + b * 0.035, rz: 0.112 + b * 0.045, cz: b * 0.035 + fem * 0.012, sq: 2.4 },
			{ y: 0.37, rx: sh - 0.004, rz: 0.12, cz: fem * 0.018, sq: 2.5 },
			{ y: 0.465, rx: sh + 0.014, rz: 0.108, sq: 2.6 },
			{ y: 0.515, rx: sh + 0.004, rz: 0.094, sq: 2.3 },
			{ y: 0.55, rx: sh * 0.66, rz: 0.08 },
			{ y: 0.58, rx: 0.07, rz: 0.066 },
		], 14, 'both'), topMat));
		const neck = new THREE.Mesh(loft([{ y: 0.53, rx: 0.062, rz: 0.062 }, { y: 0.66, rx: 0.056, rz: 0.06, cz: 0.012 }], 8, 'none'), skinMat);
		this.torso.add(neck);

		for (const s of [-1, 1]) {
			const shoulder = new THREE.Group(), elbow = new THREE.Group(), hand = new THREE.Group();
			shoulder.position.set(s * (sh + 0.004), 0.468, 0);
			const k = lerp(1, 0.86, fem);
			shoulder.add(new THREE.Mesh(loft([{ y: 0.056, rx: 0.02, rz: 0.024 }, { y: 0.042, rx: 0.046 * k, rz: 0.05 * k }, { y: 0.004, rx: 0.061 * k, rz: 0.066 * k }, { y: -0.08, rx: 0.053 * k, rz: 0.057 * k }, { y: l.boss ? -UPPER : -0.19, rx: (l.boss ? 0.043 : 0.055) * k, rz: (l.boss ? 0.046 : 0.059) * k }], 8), sleeveMat));
			if (!l.boss) shoulder.add(new THREE.Mesh(loft([{ y: -0.12, rx: 0.044 * k, rz: 0.048 * k }, { y: -UPPER - 0.01, rx: 0.041 * k, rz: 0.044 * k }], 8), skinMat));
			elbow.position.y = -UPPER;
			elbow.add(new THREE.Mesh(loft([{ y: 0.02, rx: 0.04 * k, rz: 0.044 * k }, { y: -0.08, rx: 0.043 * k, rz: 0.044 * k }, { y: -0.235, rx: 0.032 * k, rz: 0.034 * k }], 8), l.boss ? sleeveMat : skinMat));
			hand.position.y = -0.245;
			hand.add(new THREE.Mesh(loft([{ y: 0.02, rx: 0.02, rz: 0.026 }, { y: -0.03, rx: 0.02, rz: 0.042 }, { y: -0.075, rx: 0.018, rz: 0.04 }, { y: -0.115, rx: 0.011, rz: 0.028 }], 7), skinMat));
			const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.02), skinMat);
			thumb.position.set(-s * 0.012, -0.035, 0.045);
			thumb.rotation.x = -0.5;
			hand.add(thumb);
			elbow.add(hand);
			shoulder.add(elbow);
			this.torso.add(shoulder);
			this.arms.push({ shoulder, elbow, hand, side: s });
		}

		this.hips.add(new THREE.Mesh(loft([{ y: -0.12, rx: 0.13, rz: 0.095 }, { y: -0.02, rx: 0.152, rz: 0.112 + b * 0.02 }, { y: 0.03, rx: 0.15 + b * 0.03, rz: 0.11 + b * 0.04 }], 10), legMat));
		for (const s of [-1, 1]) {
			const hip = new THREE.Group(), knee = new THREE.Group(), foot = new THREE.Group();
			hip.position.set(s * 0.078, -0.05, 0);
			hip.add(new THREE.Mesh(loft([{ y: 0.02, rx: 0.077, rz: 0.088 }, { y: -0.16, rx: 0.073, rz: 0.08 }, { y: -0.39, rx: 0.056, rz: 0.06 }], 8), legMat));
			knee.position.y = -0.38;
			knee.add(new THREE.Mesh(loft([{ y: 0.03, rx: 0.054, rz: 0.058 }, { y: -0.12, rx: 0.053, rz: 0.061, cz: -0.008 }, { y: -0.4, rx: 0.05, rz: 0.058 }], 8), legMat));
			foot.position.y = -0.4;
			foot.add(new THREE.Mesh(loft([{ y: -0.065, rx: 0.045, rz: 0.125, cz: 0.045, sq: 2.6 }, { y: -0.02, rx: 0.045, rz: 0.115, cz: 0.04, sq: 2.6 }, { y: 0.025, rx: 0.036, rz: 0.05, cz: 0 }], 10), shoeMat));
			knee.add(foot);
			hip.add(knee);
			this.hips.add(hip);
			this.legs.push({ hip, knee, foot, side: s });
		}

		const h = buildHead(l, kit);
		this.faceMat = h.faceMat;
		this.glasses = h.glasses;
		this.headScale = 1.24 / Math.sqrt(l.height);
		this.head.position.y = 0.6;
		this.head.scale.setScalar(this.headScale);
		this.head.add(h.group);
		this.torso.add(this.head);

		this.bump = new THREE.Mesh(new THREE.SphereGeometry(0.036, 9, 7), bumpMat);
		this.bump.position.set(0.018, 0.955 * HEAD_H * l.headH, 0.012);
		this.bump.visible = false;
		this.head.add(this.bump);
		for (let i = 0; i < 5; i++) {
			const m = new THREE.Mesh(starGeo, starMat);
			m.scale.setScalar(0.024);
			this.stars.add(m);
		}
		this.stars.position.y = 1.1 * HEAD_H * l.headH;
		this.stars.visible = false;
		this.head.add(this.stars);

		this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.8), shadowMat());
		this.shadow.rotation.x = -Math.PI / 2;
		this.shadow.position.y = 0.012;
		this.root.add(this.shadow);
		if (act) this.props(act);
	}

	private props(act: Act) {
		const right = this.arms[1].hand, left = this.arms[0].hand, l = this.look, H = HEAD_H * l.headH;
		const box = (w: number, h: number, d: number, color: string) => new THREE.Mesh(tiledBox(w, h, d), retro({ color }));
		const give = (hand: THREE.Object3D, o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); hand.add(o); this.carried.push(o); return o; };
		if (act === 'run') {
			const p = give(right, box(0.014, 0.15, 0.075, '#14161b'), -0.03, -0.06, 0.01), glow = box(0.004, 0.13, 0.064, '#9fd8ff');
			glow.position.x = -0.008;
			p.add(glow);
		} else if (act === 'walk') {
			// Something from the shop floor, for credibility.
			switch (pick(['paper', 'parcel', 'scanner', 'nothing'])) {
				case 'paper': { const p = give(left, box(0.01, 0.29, 0.21, '#2c4a7c'), 0.03, -0.1, 0.02), s = box(0.006, 0.27, 0.19, '#f4f2ea'); s.position.x = 0.008; p.add(s); break; }
				case 'parcel': give(left, new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.26), retro({ map: carton() })), -0.06, -0.12, 0.05); break;
				case 'scanner': { const p = give(right, box(0.03, 0.12, 0.035, '#1b1d22'), 0, -0.08, 0.02), h = box(0.045, 0.045, 0.1, '#1b1d22'), e = box(0.034, 0.03, 0.006, '#ff4a3a'); h.position.set(0, 0.07, 0.03); e.position.z = 0.052; h.add(e); p.add(h); break; }
			}
		} else if (act === 'boss') {
			give(right, new THREE.Mesh(loft([{ y: 0, rx: 0.036, rz: 0.036 }, { y: 0.085, rx: 0.038, rz: 0.038 }], 9), retro({ color: '#e9e6da' })), -0.045, -0.13, 0.02);
			give(left, box(0.012, 0.25, 0.18, '#22262e'), 0.03, -0.09, 0.02);
		} else if (act === 'roof') {
			const c = give(right, new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 5, 12), shared('cable', () => T.plastic('#3f7fd0'))), 0, -0.1, 0.03);
			c.rotation.y = Math.PI / 2;
		} else if (act === 'box') {
			this.hat = new THREE.Group();
			const m = retro({ map: carton() }), y = 0.13;
			const b = new THREE.Mesh(new THREE.BoxGeometry(0.31, y * 2, 0.33), m);
			b.position.y = y * 0.62;
			for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.3), m); f.position.set(s * 0.185, -0.055, 0); f.rotation.z = s * 0.75; this.hat.add(f); }
			this.hat.add(b);
			this.hat.position.set(0, 0.9 * H, 0);
			this.hat.rotation.set(-0.06, 0, 0.05);
			this.head.add(this.hat);
		} else if (act === 'duck') {
			const g = 0.02 + (l.hair === 'afro' ? 0.06 : l.hair === 'curly' ? 0.03 : 0);
			this.head.add(new THREE.Mesh(loft([{ y: 0.7 * H, rx: 0.109 * l.headW + g, rz: 0.113 + g, cz: -0.004 }, { y: 0.8 * H, rx: 0.103 * l.headW + g, rz: 0.108 + g, cz: -0.006 }], 16, 'none'), retro({ color: '#e0322a', side: THREE.DoubleSide })));
		} else if (act === 'buns') {
			const t = new THREE.Group();
			t.add(new THREE.Mesh(loft([{ y: 0, rx: 0.23, rz: 0.17 }, { y: 0.018, rx: 0.24, rz: 0.18 }], 14), shared('tray', () => T.metal('#c3c8cb'))));
			const bun = shared('bun', () => T.bun()), g = loft([{ y: 0, rx: 0.052, rz: 0.052 }, { y: 0.025, rx: 0.055, rz: 0.055 }, { y: 0.045, rx: 0.036, rz: 0.036 }], 9);
			const at = [[-0.13, 0.02, -0.03], [-0.02, 0.02, -0.06], [0.1, 0.02, -0.03], [-0.07, 0.02, 0.07], [0.05, 0.02, 0.07], [0, 0.06, 0.005], [-0.08, 0.055, 0.01]];
			for (const [x, y, z] of at) { const m = new THREE.Mesh(g, bun); m.position.set(x, y, z); t.add(m); }
			t.position.set(0, 0.24, 0.36);
			this.torso.add(t);
			this.tray = t;
		}
	}

	/** The comic part: head goes flat, springs back, a bump grows. */
	bonk(force = 1) {
		this.squash = -0.5 * force;
		this.squashV = -4 * force;
		this.bumpTarget = Math.min(2.4, this.bumpTarget + (this.bumpTarget ? 0.35 : 1));
		this.stars.visible = true;
	}

	clank() { this.squash = -0.12; this.squashV = -2; }

	setStars(on: boolean) { this.stars.visible = on; }

	headCenter(out = V()): THREE.Vector3 { return this.head.localToWorld(out.set(0, 0.5 * HEAD_H * this.look.headH, 0)); }
	headTop(out = V()): THREE.Vector3 { return this.head.localToWorld(out.set(0, 0.98 * HEAD_H * this.look.headH, 0.01)); }
	chest(out = V()): THREE.Vector3 { return this.torso.localToWorld(out.set(0, 0.2, 0.05)); }
	get headRadius() { return 0.15 * this.headScale * this.look.height; }

	private limb(p: Exclude<Part, 'head'>): Arm | Leg { return (p.startsWith('arm') ? this.arms : this.legs)[p.endsWith('L') ? 0 : 1]; }

	/** Joints from the root of a limb outwards, in the world. */
	joints(p: Part): THREE.Vector3[] {
		if (p === 'head') return [this.headCenter()];
		const l = this.limb(p);
		return ('shoulder' in l ? [l.shoulder, l.elbow, l.hand] : [l.hip, l.knee, l.foot]).map(o => o.getWorldPosition(V()));
	}
	has(p: Part) { return !this.lost.has(p); }

	/** Takes a part off, like a shop mannequin, with a peg where it used to sit. */
	detach(p: Part): THREE.Object3D {
		this.lost.add(p);
		const l = p === 'head' ? undefined : this.limb(p), o = !l ? this.head : 'shoulder' in l ? l.shoulder : l.hip, side = l?.side ?? 0, peg = shared('peg', () => T.metal('#aab0b5')), disc = shared('disc', () => T.plastic('#d8d2c4'));
		const r = p === 'head' ? 0.05 : l && 'shoulder' in l ? 0.05 : 0.07, stump = new THREE.Group(), cap = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.012, 12), disc), pin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 7), peg);
		pin.position.y = 0.03;
		stump.add(cap, pin);
		stump.position.copy(o.position);
		if (p === 'head') stump.position.y += 0.06; else if (p.startsWith('arm')) stump.rotation.z = -side * Math.PI / 2; else { stump.position.y -= 0.06; stump.rotation.z = Math.PI; }
		o.parent!.add(stump);
		if (p !== 'head') { const end = cap.clone(); if (p.startsWith('arm')) { end.rotation.z = Math.PI / 2; end.position.x = -side * 0.045; } else end.position.y = 0.03; o.add(end); }
		return o;
	}

	private aimArm(arm: Arm, target: THREE.Vector3, pole: THREE.Vector3, k: number) {
		const s = arm.shoulder.position, d = target.clone().sub(s);
		const len = clamp(d.length(), 0.08, UPPER + FORE - 0.005);
		const dir = d.normalize();
		const cosA = clamp((UPPER * UPPER + len * len - FORE * FORE) / (2 * UPPER * len), -1, 1);
		const sinA = Math.sqrt(1 - cosA * cosA);
		const perp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
		const elbow = dir.clone().multiplyScalar(UPPER * cosA).add(perp.multiplyScalar(UPPER * sinA));
		const qU = new THREE.Quaternion().setFromUnitVectors(DOWN, elbow.clone().normalize());
		const fore = dir.multiplyScalar(len).sub(elbow).normalize();
		const qF = new THREE.Quaternion().setFromUnitVectors(DOWN, fore);
		arm.shoulder.quaternion.slerp(qU, k);
		arm.elbow.quaternion.slerp(qU.invert().multiply(qF), k);
	}

	update(dt: number, cam: THREE.Camera) {
		this.t += dt;
		const t = this.t, ph = this.phase, st = this.stride;
		const dizzy = this.mood === 'dizzy' || this.mood === 'hurt';

		// Legs and hips.
		for (const leg of this.legs) {
			if (!this.has(leg.side < 0 ? 'legL' : 'legR')) continue;
			const p = ph + (leg.side > 0 ? 0 : Math.PI);
			const amp = 0.55;
			const hang = this.pose === 'dangle';
			leg.hip.rotation.x = damp(leg.hip.rotation.x, hang ? 0.05 : -Math.sin(p) * amp * st, 25, dt);
			leg.knee.rotation.x = damp(leg.knee.rotation.x, hang ? 0.1 : Math.max(0, Math.sin(p - 2.1)) * 1.05 * st + 0.04, 25, dt);
			leg.foot.rotation.x = damp(leg.foot.rotation.x, hang ? 0.9 : Math.sin(p + 0.6) * 0.25 * st, 20, dt);
		}
		this.hips.position.y = 0.9 - (1 - Math.abs(Math.cos(ph))) * 0.035 * st;
		this.hips.rotation.y = Math.sin(ph) * 0.09 * st;
		this.torso.rotation.y = -Math.sin(ph) * 0.17 * st + (this.pose === 'talk' ? Math.sin(t * 1.9) * 0.05 : 0);
		this.torso.rotation.x = damp(this.torso.rotation.x, this.lean + (dizzy ? 0.12 + Math.sin(t * 1.7) * 0.05 : 0), 9, dt);
		this.torso.rotation.z = damp(this.torso.rotation.z, this.sway, 9, dt);

		// Arms.
		const hy = this.head.position.y + 0.5 * HEAD_H * this.headScale;
		const k = 1 - Math.exp(-(this.pose === 'flail' ? 26 : 13) * dt);
		for (const a of this.arms) {
			if (!this.has(a.side < 0 ? 'armL' : 'armR')) continue;
			const s = a.side, swing = Math.sin(ph + (s > 0 ? 0 : Math.PI));
			let target = V(s * 0.24, -0.08, 0.05 - swing * 0.2 * st), pole = V(s * 0.3, -0.2, -1);
			switch (this.pose) {
				case 'talk':
					target = s > 0 ? V(0.24 + Math.sin(t * 3.1) * 0.05, 0.28 + Math.sin(t * 4.3) * 0.07, 0.32) : V(-0.22, 0.1, 0.2);
					break;
				case 'hold': target = V(s * 0.155, hy + 0.035 + Math.sin(t * 5 + s) * 0.008, 0.045); pole = V(s, -0.25, 0.35); break;
				case 'flail': target = V(s * 0.52, 0.58 + Math.sin(t * 21 + s) * 0.09, 0.12); pole = V(s * 0.2, -1, -0.3); break;
				case 'rage': target = V(s * 0.34, 0.72 + Math.sin(t * 17 + s) * 0.05, 0.16); pole = V(s, -0.5, 0); break;
				case 'guard': target = V(s * 0.075, hy - 0.03 + s * 0.035 + Math.sin(t * 2.2 + s) * 0.01, 0.3); pole = V(s, -0.9, 0.2); break;
				case 'throw': target = V(s * 0.27, 0.86, s > 0 ? -0.05 : 0.12); pole = V(s, -0.4, -0.2); break;
				case 'crawl': target = V(s * 0.3, -0.12 + Math.max(0, swing) * 0.22, 0.34 + swing * 0.2); pole = V(s, 0.3, -0.4); break;
				case 'tray': target = V(s * 0.19, 0.23, 0.33); pole = V(s, -0.6, -0.3); break;
				case 'phone': if (s > 0) { target = V(0.165, hy - 0.05, 0.05); pole = V(1, -0.6, 0.2); } else target = V(-0.24, 0.02, 0.05 + swing * -0.3 * st); break;
				case 'dangle': target = s > 0 ? V(0.24 + Math.sin(t * 2.7) * 0.06, 0.66, 0.3) : V(-0.3, 0.8 + Math.sin(t * 1.3) * 0.03, 0.06); pole = V(s, 0, -0.4); break;
			}
			this.aimArm(a, target, pole, k);
		}

		if (!this.has('head')) { this.shadow.visible = this.root.position.y > -0.05; return; }
		this.head.position.y = 0.6 + this.headLift;
		// Head: squash spring, wobble, tracking.
		this.squashV += (-this.squash * 420 - this.squashV * 15) * dt;
		this.squash = clamp(this.squash + this.squashV * dt, -0.55, 0.4);
		const q = this.squash, hs = this.headScale;
		this.head.scale.set(hs * (1 - q * 0.6), hs * (1 + q), hs * (1 - q * 0.6));
		const nod = this.talking ? Math.sin(t * 9) * 0.045 : 0;
		this.head.rotation.x = damp(this.head.rotation.x, dizzy ? 0.2 + Math.cos(t * 2.6) * 0.12 : this.lookPitch - this.lean + nod, 12, dt);
		this.head.rotation.y = damp(this.head.rotation.y, dizzy ? 0 : this.lookYaw, 10, dt);
		this.head.rotation.z = damp(this.head.rotation.z, dizzy ? Math.sin(t * 2.6) * 0.2 : this.talking ? Math.sin(t * 2.3) * 0.07 : 0, 9, dt);

		// Bump and stars.
		this.bumpSize = damp(this.bumpSize, this.bumpTarget, 6, dt);
		this.bump.visible = this.bumpSize > 0.03;
		const throb = 1 + Math.sin(t * 7) * 0.06;
		this.bump.scale.set(this.bumpSize * throb * 0.92, this.bumpSize * throb * 1.25, this.bumpSize * throb * 0.92);
		if (this.stars.visible) {
			this.stars.rotation.y = t * 3.4;
			this.stars.children.forEach((m, i) => {
				const a = (i / 5) * Math.PI * 2;
				m.position.set(Math.cos(a) * 0.155, Math.sin(t * 4 + i * 1.7) * 0.014, Math.sin(a) * 0.155);
				m.quaternion.copy(this.stars.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(cam.quaternion));
			});
		}

		// Face.
		let m = this.mood;
		if (this.talking && m === 'idle') m = Math.sin(t * 19) + Math.sin(t * 13.7) > 0 ? 'talk' : 'idle';
		if (this.talking && m === 'dizzy') m = Math.sin(t * 15) > 0.2 ? 'hurt' : 'dizzy';
		this.faceMat.uniforms.uMap.value = this.kit.faces[m];
		this.shadow.visible = this.pose !== 'dangle' && this.root.position.y > -0.05;
	}

	dispose() {
		this.root.traverse(o => { if (o instanceof THREE.Mesh && o.geometry !== starGeo) o.geometry.dispose(); });
		this.root.removeFromParent();
	}
}

let _shadow: THREE.Material | undefined;
export function shadowMat(): THREE.Material {
	return _shadow ??= retro({ map: T.shadow(), transparent: true, unlit: true, opacity: 0.55 });
}

let _carton: THREE.Texture | undefined;
const carton = () => _carton ??= T.carton('FRAGILE', 4);
