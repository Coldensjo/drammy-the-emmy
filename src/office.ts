// The back office of the store: walls, furniture, and every hole a colleague can come out of.
import * as THREE from 'three';
import { loft, tiledBox } from './geo.ts';
import { U, retro } from './render.ts';
import { T, canvas, painted, sign, toTexture } from './textures.ts';
import { shadowMat } from './body.ts';
import { clamp, damp, rand, rng } from './util.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const ROOM = { x: 4.2, back: -8.6, front: 1.8, h: 2.75 };
export const DESK_Y = 0.74;
const PHONE_Y = 0.022;
const red = () => retro({ color: '#d0322a' });

export type SpotId = 'shop' | 'wc' | 'fika' | 'stock' | 'fridge' | 'counter' | 'pallet' | 'ceiling' | 'desk';

export interface Spot {
	id: SpotId;
	/** Where they come from first, then the way to the open floor. y is only used by the counter, pallet, desk and ceiling. */
	path: THREE.Vector3[];
	/** Opens doors: 0 closed, 1 open. Returns nothing, animates itself. */
	want: number;
	open: number;
	update: (open: number, dt: number) => void;
	sound: 'door' | 'lift' | 'locker' | 'none' | 'tile';
}

/** A board that can come off. The pivot is the end that holds; at rest its rotation is zero. */
export interface Board {
	kind: 'post' | 'ceiling';
	pivot: THREE.Group;
	/** From the pivot to the loose end, in the pivot's own space. */
	tip: THREE.Vector3;
	/** The gap behind it. */
	crack: THREE.Mesh;
}

/** Somewhere a fire can live. `foot` moves if the thing does. */
export interface Hearth { foot: () => THREE.Vector3; w: number; h: number }

export class Office {
	group = new THREE.Group();
	spots = {} as Record<SpotId, Spot>;
	phone = new THREE.Group();
	mug = new THREE.Group();
	phoneRinging = false;
	private hands: THREE.Object3D[] = [];
	private flicker = { t: 0, on: 1 };
	private lampMat!: THREE.ShaderMaterial;
	private incident!: { c: HTMLCanvasElement; x: CanvasRenderingContext2D; t: THREE.CanvasTexture };
	private t = 0;
	private queueSign!: { x: CanvasRenderingContext2D; t: THREE.CanvasTexture; n: number };
	vacuum = new THREE.Group();
	boards: Board[] = [];
	hearths: Hearth[] = [
		{ foot: () => V(2.62, 0.98, -3.18), w: 0.95, h: 1.05 },
		{ foot: () => V(-2.35, 0.95, -3.35), w: 0.9, h: 1.05 },
		{ foot: () => V(-1.5, 1.5, ROOM.back + 0.5), w: 1.0, h: 1.0 },
		{ foot: () => V(3.4, 0.9, -7.3), w: 0.85, h: 1.05 },
		{ foot: () => V(-0.32, 1.95, ROOM.back + 0.6), w: 0.95, h: 0.8 },
		{ foot: () => V(-3.5, 0.75, -7.6), w: 0.9, h: 1.4 },
		// Still vacuuming.
		{ foot: () => V(this.vacuum.position.x, 0.06, this.vacuum.position.z + 0.06), w: 0.6, h: 0.85 },
	];
	/** Where rats live, and the way down to the floor. */
	burrows: THREE.Vector3[][] = [
		[V(3.6, 1.38, -3.42), V(3.1, 1.38, -3.42), V(2.35, 1.42, -3.42), V(1.8, 0, -3.3)],
		[V(3.45, 0.46, -7.6), V(3.3, 0.46, -7.3), V(2.7, 0, -6.8)],
		[V(-1.95, 1.33, ROOM.back + 0.42), V(-1.1, 1.33, ROOM.back + 0.45), V(-0.95, 0, -7.6)],
		[V(-0.35, 0, ROOM.back + 0.3), V(-0.2, 0, -7.2)],
		[V(2.2, 0, ROOM.back + 0.1), V(1.9, 0, -7.4)],
		[V(-2.65, 0, ROOM.back + 0.1), V(-2.2, 0, -7.3)],
	];
	/** The one drawer nobody asks about. */
	drawer = { g: new THREE.Group(), gun: new THREE.Group(), open: 0, want: 0 };
	private shopDoor!: THREE.Group;
	private hole = new THREE.Group();
	private catPaw = new THREE.Group();

	constructor() {
		this.shell();
		this.doors();
		this.stacks();
		this.clutter();
		this.desk();
		this.emergency();
		this.wreck();
		this.lights();
	}

	private add(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.group) {
		const m = new THREE.Mesh(geo, mat);
		m.position.set(x, y, z);
		parent.add(m);
		return m;
	}

	private box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.group, tile = 0) {
		return this.add(tiledBox(w, h, d, tile), mat, x, y, z, parent);
	}

	private blobShadow(x: number, z: number, w: number, d: number) {
		const m = this.add(new THREE.PlaneGeometry(w, d), shadowMat(), x, 0.008, z);
		m.rotation.x = -Math.PI / 2;
	}

	/** A wall panel facing into the room, with holes cut out for doors. */
	private wall(len: number, holes: { at: number; w: number; h: number }[], place: (m: THREE.Mesh) => void) {
		const mat = this.wallMat ??= retro({ map: T.wall() });
		const cuts = [...holes].sort((a, b) => a.at - b.at);
		const pieces: [number, number, number, number][] = [];
		let x = 0;
		for (const c of cuts) {
			pieces.push([x, c.at - c.w / 2, 0, ROOM.h], [c.at - c.w / 2, c.at + c.w / 2, c.h, ROOM.h]);
			x = c.at + c.w / 2;
		}
		pieces.push([x, len, 0, ROOM.h]);
		for (const [x0, x1, y0, y1] of pieces) {
			const w = x1 - x0, h = y1 - y0;
			if (w <= 0.01) continue;
			const g = new THREE.PlaneGeometry(w, h, Math.max(1, Math.round(w / 0.45)), Math.max(1, Math.round(h / 0.35)));
			const p = g.attributes.position, uv = g.attributes.uv;
			for (let i = 0; i < p.count; i++) {
				const px = p.getX(i) + (x0 + x1) / 2, py = p.getY(i) + (y0 + y1) / 2;
				p.setXY(i, px - len / 2, py);
				uv.setXY(i, px / 1.4, py / ROOM.h);
			}
			const m = new THREE.Mesh(g, mat);
			place(m);
			this.group.add(m);
		}
	}
	private wallMat?: THREE.Material;
	private shopTex!: THREE.Texture;

	private shell() {
		const depth = ROOM.front - ROOM.back, midZ = (ROOM.front + ROOM.back) / 2;
		const floor = new THREE.PlaneGeometry(ROOM.x * 2, depth, 20, 26);
		const fuv = floor.attributes.uv, fp = floor.attributes.position;
		for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fp.getX(i) / 1.2, fp.getY(i) / 1.2);
		this.add(floor, retro({ map: T.carpet() }), 0, 0, midZ).rotation.x = -Math.PI / 2;
		const ceil = new THREE.PlaneGeometry(ROOM.x * 2, depth, 20, 26);
		const cuv = ceil.attributes.uv, cp = ceil.attributes.position;
		for (let i = 0; i < cuv.count; i++) cuv.setXY(i, cp.getX(i) / 1.2, (cp.getY(i) + midZ) / 1.2);
		this.add(ceil, retro({ map: T.ceiling() }), 0, ROOM.h, midZ).rotation.x = Math.PI / 2;

		this.wall(ROOM.x * 2, [{ at: ROOM.x - 2.65, w: 0.96, h: 2.08 }, { at: ROOM.x + 2.2, w: 1.24, h: 2.08 }], m => { m.position.z = ROOM.back; });
		this.wall(depth, [{ at: -5.7 * -1 + ROOM.front, w: 0.96, h: 2.08 }], m => { m.position.set(-ROOM.x, 0, midZ); m.rotation.y = Math.PI / 2; });
		this.wall(depth, [{ at: -5.5 - ROOM.back, w: 0.96, h: 2.08 }], m => { m.position.set(ROOM.x, 0, midZ); m.rotation.y = -Math.PI / 2; });
	}

	/** The shop floor, seen through a door or a window: a wall of TVs, price tags and customers. */
	private shopView = () => sign(192, 128, (x, w, h) => {
		const r = rng(41);
		x.fillStyle = '#23262e'; x.fillRect(0, 0, w, h);
		x.fillStyle = '#e9ecef'; for (let i = 0; i < 5; i++) x.fillRect(8 + i * 38, 5, 24, 3);
		const pics = [['#3f8fd8', '#e8c25a'], ['#d8583f', '#2a1c3a'], ['#58b06a', '#cfe8f4'], ['#8a5ac0', '#f0a0c0'], ['#e09a3a', '#30506a']];
		for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) {
			const px = 6 + i * 37, py = 16 + j * 31, [a, b] = pics[(i * 2 + j) % 5], g = x.createLinearGradient(px, py, px + 33, py + 20);
			g.addColorStop(0, a); g.addColorStop(1, b);
			x.fillStyle = '#08090b'; x.fillRect(px - 1, py - 1, 35, 22); x.fillStyle = g; x.fillRect(px, py, 33, 20);
			x.fillStyle = '#ffd23a'; x.fillRect(px + 9, py + 23, 14, 5);
		}
		x.fillStyle = '#5a5d63'; x.fillRect(0, 88, w, 40);
		x.fillStyle = '#e8e6e0'; for (let i = 0; i < 4; i++) x.fillRect(4 + i * 50, 82, 40, 22);
		for (let i = 0; i < 5; i++) { const px = 14 + r() * 165, k = 0.8 + r() * 0.5; x.fillStyle = ['#7a2f3a', '#3a5a44', '#6a6f7a', '#a88a4a', '#2f3f6a'][i]; x.fillRect(px - 6 * k, 84, 12 * k, 40); x.fillStyle = '#c99a7a'; x.beginPath(); x.arc(px, 78, 5 * k, 0, 7); x.fill(); }
	});

	private doors() {
		const frame = retro({ map: T.wood('#c9a679', 3) });
		const dark = retro({ color: '#15181c', unlit: true });
		const knob = retro({ map: T.metal('#aeb4b8') });
		const view = this.shopTex = this.shopView();

		const hinged = (id: SpotId, label: string, x: number, z: number, rot: number, path: THREE.Vector3[], beyond: THREE.Texture, base: string, glass = false) => {
			const g = new THREE.Group();
			g.position.set(x, 0, z);
			g.rotation.y = rot;
			this.group.add(g);
			if (id === 'shop') this.shopDoor = g;
			this.box(0.09, 2.12, 0.16, frame, -0.51, 1.06, 0, g);
			this.box(0.09, 2.12, 0.16, frame, 0.51, 1.06, 0, g);
			this.box(1.11, 0.09, 0.16, frame, 0, 2.125, 0, g);
			// What you glimpse behind the door.
			const room = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.4, 1.3, 3, 4, 3), retro({ map: beyond, side: THREE.BackSide }));
			room.position.set(0, 1.2, -0.68);
			g.add(room);
			const pivot = new THREE.Group();
			pivot.position.set(-0.46, 0, 0.02);
			g.add(pivot);
			const leaf = new THREE.Mesh(tiledBox(0.92, 2.06, 0.05, 0, 0.5), retro({ map: T.door(label, base, glass) }));
			leaf.position.set(0.46, 1.03, 0);
			pivot.add(leaf);
			for (const s of [-1, 1]) this.box(0.13, 0.025, 0.04, knob, 0.82, 1.0, s * 0.045, pivot);
			this.spots[id] = { id, path, want: 0, open: 0, sound: 'door', update: o => { pivot.rotation.y = -o * 1.75; } };
		};
		hinged('shop', 'BUTIK', -2.65, ROOM.back, 0, [V(-2.65, 0, ROOM.back - 0.75), V(-2.6, 0, ROOM.back + 0.7)], view, '#cba878', true);
		hinged('wc', 'WC', -ROOM.x, -5.7, Math.PI / 2, [V(-ROOM.x - 0.75, 0, -5.7), V(-ROOM.x + 0.75, 0, -5.5)], T.plastic('#b9d0d4'), '#dedbd2');
		hinged('fika', 'FIKA', ROOM.x, -5.5, -Math.PI / 2, [V(ROOM.x + 0.75, 0, -5.5), V(ROOM.x - 0.75, 0, -5.3)], T.plastic('#d9b25a'), '#dedbd2');

		// Sliding doors to the warehouse.
		const stock = new THREE.Group();
		stock.position.set(2.2, 0, ROOM.back);
		this.group.add(stock);
		const steelDark = retro({ map: T.metal('#6b7378') });
		this.box(0.12, 2.2, 0.18, steelDark, -0.68, 1.1, 0, stock);
		this.box(0.12, 2.2, 0.18, steelDark, 0.68, 1.1, 0, stock);
		this.box(1.48, 0.12, 0.18, steelDark, 0, 2.14, 0, stock);
		const behind = T.carton('LAGER', 9, '#a07a4c');
		behind.wrapS = behind.wrapT = THREE.RepeatWrapping;
		behind.repeat.set(2.6, 3.4);
		const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 1.4, 3, 4, 3), retro({ map: behind, side: THREE.BackSide }));
		cab.position.set(0, 1.15, -0.72);
		stock.add(cab);
		const leaf = (word: string) => painted(96, 320, (x, w, h) => {
			x.fillStyle = '#9aa3a8'; x.fillRect(0, 0, w, h);
			const r = rng(word.length);
			for (let i = 0; i < w; i++) { x.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.07})`; x.fillRect(i, 0, 1, h); }
			x.fillStyle = '#23282d'; x.font = '62px Jersey'; x.textAlign = word === 'LA' ? 'right' : 'left'; x.fillText(word, word === 'LA' ? w - 4 : 4, 130);
			x.save(); x.beginPath(); x.rect(0, h - 40, w, 24); x.clip(); x.fillStyle = '#f0c02a'; x.fillRect(0, h - 40, w, 24); x.strokeStyle = '#1a1a1a'; x.lineWidth = 9; for (let i = -40; i < w + 40; i += 24) { x.beginPath(); x.moveTo(i, h - 14); x.lineTo(i + 28, h - 42); x.stroke(); } x.restore();
			x.fillStyle = 'rgba(20,24,28,.5)'; x.fillRect(word === 'LA' ? w - 2 : 0, 0, 2, h);
		});
		const l = this.box(0.62, 2.08, 0.05, retro({ map: leaf('LA') }), -0.31, 1.04, -0.03, stock), r = this.box(0.62, 2.08, 0.05, retro({ map: leaf('GER') }), 0.31, 1.04, -0.03, stock);
		// How many customers are waiting. It only ever goes up.
		const [lc, lx] = canvas(96, 40), lt = toTexture(lc);
		this.queueSign = { x: lx, t: lt, n: 0 };
		this.add(new THREE.PlaneGeometry(0.5, 0.208), retro({ map: lt, unlit: true }), 0, 2.38, 0.03, stock);
		this.box(0.55, 0.25, 0.03, dark, 0, 2.38, 0.01, stock);
		this.spots.stock = { id: 'stock', path: [V(2.2, 0, ROOM.back - 0.75), V(2.2, 0, ROOM.back + 0.8)], want: 0, open: 0, sound: 'lift', update: o => { l.position.x = -0.31 - o * 0.6; r.position.x = 0.31 + o * 0.6; } };

		// A returned fridge, in case you thought white goods were safe.
		const cup = new THREE.Group();
		cup.position.set(-0.35, 0, ROOM.back + 0.36);
		this.group.add(cup);
		const steel = retro({ map: T.metal('#c3c9cc') }), side = retro({ map: T.plastic('#8e9599') }), inner = retro({ map: T.plastic('#f3f6f6'), emissive: 0.35 });
		this.box(0.05, 2.02, 0.68, side, -0.52, 1.01, 0, cup);
		this.box(0.05, 2.02, 0.68, side, 0.52, 1.01, 0, cup);
		this.box(1.09, 0.05, 0.68, side, 0, 2.02, 0, cup);
		this.box(1.0, 2.0, 0.03, inner, 0, 1.01, -0.32, cup);
		for (const y of [1.55, 1.8]) this.box(0.98, 0.015, 0.2, inner, 0, y, -0.2, cup);
		const note = (w: number, h: number, draw: (x: CanvasRenderingContext2D, w: number, h: number) => void) => retro({ map: sign(w, h, draw) });
		const hinge = (s: number) => {
			const p = new THREE.Group();
			p.position.set(s * 0.52, 0, 0.35);
			cup.add(p);
			this.box(0.515, 1.97, 0.05, steel, -s * 0.258, 1.0, 0, p);
			this.box(0.02, 0.85, 0.045, side, -s * 0.465, 1.15, 0.045, p);
			return p;
		};
		const hl = hinge(-1), hr = hinge(1);
		this.box(0.2, 0.32, 0.012, retro({ color: '#14171b' }), 0.22, 1.32, 0.027, hl);
		this.box(0.12, 0.03, 0.014, retro({ color: '#58c8ff', unlit: true }), 0.22, 1.42, 0.029, hl);
		this.add(new THREE.PlaneGeometry(0.3, 0.17), note(112, 64, (x, w, h) => { x.fillStyle = '#ff7a1f'; x.fillRect(0, 0, w, h); x.fillStyle = '#1b120a'; x.font = '38px Jersey'; x.textAlign = 'center'; x.fillText('RETUR', w / 2, 34); x.font = '17px VT'; x.fillText('"it hums"', w / 2, 53); }), -0.24, 1.42, 0.03, hr).rotation.z = 0.08;
		this.add(new THREE.PlaneGeometry(0.15, 0.25), note(60, 100, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#1f4aa0'; x.fillRect(0, 0, w, 15); ['#1f9a48', '#58b84a', '#b8d23a', '#f7e02e', '#f5b02a', '#ee7a26', '#e0322a'].forEach((c, i) => { x.fillStyle = c; x.fillRect(5, 21 + i * 11, 16 + i * 5, 8); }); }), -0.3, 0.95, 0.03, hr);
		this.box(0.5, 0.26, 0.42, retro({ map: T.carton('MIKROVÅGSUGN', 6) }), -0.2, 2.18, -0.05, cup);
		this.box(0.34, 0.2, 0.36, retro({ map: T.carton('KABLAR', 8, '#c69a68') }), 0.28, 2.15, -0.08, cup);
		this.blobShadow(-0.35, ROOM.back + 0.5, 1.7, 1.2);
		this.spots.fridge = { id: 'fridge', path: [V(-0.35, 0, ROOM.back + 0.3), V(-0.35, 0, ROOM.back + 1.3)], want: 0, open: 0, sound: 'locker', update: o => { hl.rotation.y = -o * 2.0; hr.rotation.y = o * 2.0; } };

		// Ceiling tile above the aisle.
		const tx = 0.75, tz = -2.55;
		this.add(new THREE.PlaneGeometry(0.62, 0.62), dark, tx, ROOM.h - 0.004, tz).rotation.x = Math.PI / 2;
		const tilePivot = new THREE.Group();
		tilePivot.position.set(tx - 0.31, ROOM.h - 0.01, tz);
		this.group.add(tilePivot);
		const ct = T.ceiling();
		ct.repeat.set(0.5, 0.5);
		this.box(0.62, 0.02, 0.62, retro({ map: ct }), 0.31, 0, 0, tilePivot);
		this.spots.ceiling = { id: 'ceiling', path: [V(tx, 4.6, tz), V(tx, 0, tz)], want: 0, open: 0, sound: 'tile', update: o => { tilePivot.rotation.z = -o * 1.65; } };

		// In front of the desk, from below.
		this.spots.desk = { id: 'desk', path: [V(1.0, -1.35, -1.78), V(1.0, 0, -1.78)], want: 0, open: 0, sound: 'none', update: () => { } };
	}

	/** Two places to hide behind: the repair counter on the left and today's delivery on the right. */
	private stacks() {
		const labels = ['TV 55"', 'ROBOT\nVACUUM', 'KAFFE-\nBRYGGARE', 'THIS SIDE\nUP', 'HÖGTALARE', 'FRAGILE', 'LAPTOP', 'VÅFFEL-\nJÄRN', 'HAMMARE\n(1 st)'];
		const carton = labels.map((t, i) => retro({ map: T.carton(t, i + 1, i % 3 === 1 ? '#c69a68' : i % 3 === 2 ? '#ad8354' : '#b98d5c') }));
		const plain = (w: number, h: number, d: number, i: number, x: number, y: number, z: number, ry = 0) => { const m = this.add(new THREE.BoxGeometry(w, h, d, 2, 2, 2), carton[i % carton.length], x, y + h / 2, z); m.rotation.y = ry; return m; };
		const hide = (id: SpotId, cx: number, cz: number, s: number) => {
			const seat = V(cx, 0, cz - 0.15);
			this.blobShadow(cx, cz + 0.8, 2.6, 0.9);
			this.spots[id] = { id, path: [V(seat.x, -1.0, seat.z), V(seat.x, 0, seat.z), V(cx - s * 1.45, 0, cz - 0.45), V(cx - s * 1.5, 0, cz + 1.25)], want: 0, open: 0, sound: 'none', update: () => { } };
		};

		// Repair counter: white drawers between birch ends.
		{
			const cx = -2.75, cz = -4.05, birch = retro({ map: T.wood('#d0ae80', 12) }), white = retro({ map: T.plastic('#e6e5e0') }), top = retro({ map: T.plastic('#f0efea') }), gap = retro({ color: '#8f908c' });
			this.box(1.84, 0.86, 0.5, white, cx, 0.45, cz + 0.5);
			this.box(1.96, 0.045, 0.6, top, cx, 0.9, cz + 0.48);
			for (const x of [-0.95, 0.95]) this.box(0.05, 0.92, 0.56, birch, cx + x, 0.46, cz + 0.49);
			this.box(0.06, 0.9, 1.3, birch, cx - 0.95, 0.45, cz - 0.3);
			for (const x of [-0.31, 0.31]) this.box(0.012, 0.8, 0.01, gap, cx + x, 0.45, cz + 0.752);
			for (const y of [0.32, 0.6]) this.box(1.84, 0.012, 0.01, gap, cx, y, cz + 0.752);
			plain(0.52, 0.34, 0.36, 7, cx - 0.55, 0.92, cz + 0.48, 0.1);
			plain(0.42, 0.26, 0.34, 4, cx + 0.02, 0.92, cz + 0.5, -0.08);
			plain(0.34, 0.16, 0.3, 5, cx + 0.0, 1.18, cz + 0.5, 0.2);
			// A patient: laptop with its screen up.
			const lap = retro({ map: T.metal('#8d9296') });
			this.box(0.36, 0.02, 0.25, lap, cx + 0.56, 0.93, cz + 0.46);
			const lid = this.box(0.36, 0.24, 0.015, lap, cx + 0.56, 1.05, cz + 0.6); lid.rotation.x = 0.25;
			hide('counter', cx, cz, -1);
		}
		// The delivery, on a pallet, stacked by an optimist.
		{
			const cx = 2.85, cz = -3.95, wood = retro({ map: T.wood('#b08a58', 17, false) });
			for (const z of [0.3, 0.52, 0.74]) this.box(1.95, 0.03, 0.12, wood, cx, 0.13, cz + z);
			for (const x of [-0.9, 0, 0.9]) this.box(0.1, 0.11, 0.5, wood, cx + x, 0.06, cz + 0.52);
			plain(0.98, 0.62, 0.46, 0, cx - 0.47, 0.145, cz + 0.52); plain(0.9, 0.56, 0.46, 1, cx + 0.5, 0.145, cz + 0.52, 0.02);
			plain(0.62, 0.4, 0.44, 2, cx - 0.62, 0.765, cz + 0.52, -0.05); plain(0.55, 0.44, 0.42, 6, cx - 0.01, 0.765, cz + 0.5, 0.06); plain(0.6, 0.4, 0.44, 4, cx + 0.6, 0.705, cz + 0.52, -0.03);
			plain(0.44, 0.24, 0.36, 8, cx - 0.55, 1.165, cz + 0.5, 0.14); plain(0.5, 0.26, 0.38, 5, cx + 0.52, 1.105, cz + 0.5, -0.12);
			plain(0.6, 0.7, 0.6, 3, cx + 0.75, 0, cz - 0.15, 0.05); plain(0.5, 0.45, 0.5, 7, cx + 0.75, 0.7, cz - 0.15, -0.1);
			hide('pallet', cx, cz, 1);
		}
	}

	private clutter() {
		const plane = (w: number, h: number, tex: THREE.Texture, x: number, y: number, z: number, ry = 0) => {
			const m = this.add(new THREE.PlaneGeometry(w, h, 2, 2), retro({ map: tex }), x, y, z);
			m.rotation.y = ry;
			return m;
		};
		const framed = (w: number, h: number, tex: THREE.Texture, x: number, y: number, z: number, ry = 0) => {
			const f = this.box(w + 0.06, h + 0.06, 0.02, retro({ color: '#2c2a28' }), x, y, z);
			f.rotation.y = ry;
			const n = V(Math.sin(ry), 0, Math.cos(ry)).multiplyScalar(0.035);
			plane(w, h, tex, x + n.x, y, z + n.z, ry);
		};
		const back = ROOM.back + 0.02;

		// Birch posts, like the shop fitters left them.
		const birch = retro({ map: T.wood('#d0ae80', 23) }), nail = retro({ map: T.metal('#5d6468') });
		for (const [x, z] of [[-1, -4.75], [1, -4.55]]) this.box(0.07, ROOM.h, 0.11, birch, x * (ROOM.x - 0.035), ROOM.h / 2, z);
		// What a board leaves behind when it goes.
		const crack = (seed: number) => retro({ alphaTest: 0.5, map: painted(32, 256, (x, w, h) => {
			const r = rng(seed);
			x.fillStyle = '#0c0a09'; x.beginPath(); x.moveTo(w / 2, 4);
			for (let y = 8; y < h; y += 9) x.lineTo(w / 2 + 5 + r() * 8, y);
			for (let y = h; y > 8; y -= 9) x.lineTo(w / 2 - 5 - r() * 8, y);
			x.fill();
			x.fillStyle = '#6b655c'; for (let i = 0; i < 30; i++) x.fillRect(w / 2 - 13 + r() * 26, r() * h, 1.5, 3);
		}) });
		// Four on the far wall, one on each side.
		for (const [i, [x, z, yaw]] of ([[-2.06, ROOM.back, 0], [0.32, ROOM.back, 0], [1.38, ROOM.back, 0], [3.02, ROOM.back, 0], [-ROOM.x, -6.6, Math.PI / 2], [ROOM.x, -6.35, -Math.PI / 2]] as const).entries()) {
			const g = new THREE.Group(), pivot = new THREE.Group();
			g.position.set(x, 0, z); g.rotation.y = yaw;
			this.group.add(g);
			const gap = this.add(new THREE.PlaneGeometry(0.17, 2.5, 1, 4), crack(i + 60), 0, 1.3, 0.012, g);
			gap.visible = false;
			pivot.position.z = 0.035;
			this.box(0.11, ROOM.h - 0.02, 0.07, birch, 0, ROOM.h / 2, 0, pivot);
			for (const y of [0.3, ROOM.h - 0.35]) for (const s of [-1, 1]) this.box(0.018, 0.018, 0.02, nail, s * 0.025, y, 0.04, pivot);
			g.add(pivot);
			this.boards.push({ kind: 'post', pivot, tip: V(0, ROOM.h - 0.05, 0), crack: gap });
		}
		// And three holding up the ceiling, which was only ever going to be temporary.
		for (const [i, [x, z, s]] of ([[-1.15, -4.7, 1], [1.05, -6.3, -1], [-3.75, -5.7, 1]] as const).entries()) {
			const g = new THREE.Group(), pivot = new THREE.Group(), len = 1.55;
			g.position.set(x, ROOM.h - 0.025, z); g.rotation.y = s > 0 ? 0 : Math.PI;
			this.group.add(g);
			const c = this.add(new THREE.PlaneGeometry(0.17, len - 0.1), crack(i + 80), len / 2, 0.012, 0, g);
			c.rotation.set(Math.PI / 2, 0, Math.PI / 2);
			c.visible = false;
			this.box(len, 0.035, 0.16, birch, len / 2, 0, 0, pivot);
			for (const px of [0.1, len - 0.1]) for (const k of [-1, 1]) this.box(0.02, 0.02, 0.02, nail, px, -0.022, k * 0.04, pivot);
			g.add(pivot);
			this.boards.push({ kind: 'ceiling', pivot, tip: V(len - 0.05, 0, 0), crack: c });
		}

		// Shelving with whatever did not fit in the shop.
		{
			const rail = retro({ map: T.metal('#d7dadb') }), white = retro({ map: T.plastic('#eceeed') }), black = retro({ color: '#1c1e22' }), g = new THREE.Group();
			g.position.set(-1.5, 0, ROOM.back + 0.24);
			this.group.add(g);
			for (const x of [-0.46, 0.46]) for (const z of [-0.18, 0.18]) this.box(0.035, 2.2, 0.035, rail, x, 1.1, z, g);
			for (const y of [0.12, 0.72, 1.3, 1.82]) this.box(0.96, 0.03, 0.42, rail, 0, y, 0, g);
			const c = (w: number, h: number, t: string, i: number, x: number, y: number, base?: string) => this.add(new THREE.BoxGeometry(w, h, 0.34, 2, 2, 2), retro({ map: T.carton(t, i, base) }), x, y + h / 2 + 0.015, 0, g);
			c(0.52, 0.42, 'DAMM-\nSUGARE', 21, -0.17, 0.12); c(0.3, 0.3, 'KABEL', 22, 0.29, 0.12, '#c69a68');
			c(0.4, 0.38, 'ROBO-9', 23, 0.2, 0.72, '#ad8354'); c(0.3, 0.22, 'TONER', 24, -0.25, 0.72, '#3a6a4a');
			// The printer. Of course it is out of toner.
			this.box(0.5, 0.2, 0.34, white, -0.14, 1.42, 0, g); this.box(0.36, 0.045, 0.02, black, -0.1, 1.38, 0.17, g); this.box(0.06, 0.03, 0.02, retro({ color: '#ff9a2a', unlit: true }), -0.33, 1.46, 0.172, g);
			c(0.22, 0.26, 'LAMPA', 25, 0.31, 1.3, '#d9763a');
			c(0.46, 0.34, 'TV 32"', 26, -0.2, 1.82); c(0.34, 0.26, 'FRAGILE', 27, 0.26, 1.82, '#c69a68');
			this.blobShadow(-1.5, ROOM.back + 0.35, 1.4, 0.9);
		}

		// Roll-up. Somebody has improved the slogan.
		{
			const g = new THREE.Group();
			g.position.set(-3.66, 0, -7.85);
			g.rotation.y = 0.42;
			this.group.add(g);
			this.add(new THREE.PlaneGeometry(0.86, 1.98, 2, 5), retro({ map: sign(172, 396, (x, w, h) => {
				x.fillStyle = '#2f2a68'; x.fillRect(0, 0, w, h);
				x.strokeStyle = '#8fd23f'; x.lineWidth = 6; x.strokeRect(54, 40, 64, 44); x.beginPath(); x.moveTo(40, 96); x.lineTo(132, 96); x.stroke();
				x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '44px Jersey'; x.fillText('TRÖTT PÅ', w / 2, 150); x.fillStyle = '#8fd23f'; x.font = '40px Jersey'; x.fillText('KOLLEGOR?', w / 2, 188);
				x.fillStyle = '#fff'; x.font = '20px VT'; x.fillText('Vi hjälper dig med', w / 2, 218); x.fillText('hammare och tystnad', w / 2, 236);
				x.save(); x.translate(w / 2, 312); x.rotate(-0.6); x.fillStyle = '#b8864e'; x.fillRect(-7, -10, 14, 92); x.fillStyle = '#d9ad6e'; x.fillRect(-42, -42, 84, 38); x.fillStyle = '#c3c8cb'; x.fillRect(-36, -44, 9, 42); x.fillRect(27, -44, 9, 42); x.restore();
			}) }), 0, 1.03, 0, g);
			this.box(0.92, 0.07, 0.2, retro({ map: T.metal('#b9bec1') }), 0, 0.035, 0, g);
			this.box(0.9, 0.03, 0.03, retro({ map: T.metal('#b9bec1') }), 0, 2.03, 0, g);
			this.blobShadow(-3.66, -7.8, 1.2, 0.6);
		}

		// "Days since last hammer incident"
		const [ic, ix] = canvas(192, 144), it = toTexture(ic, false, true);
		this.incident = { c: ic, x: ix, t: it };
		framed(0.78, 0.585, it, 0.85, 1.72, back);
		this.setIncidents(0);

		// Wall clock with real hands.
		const clock = new THREE.Group();
		clock.position.set(0.86, 2.3, back + 0.02);
		this.group.add(clock);
		const cf = sign(128, 128, x => {
			x.fillStyle = '#20242a'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#f5f3ea'; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill();
			x.fillStyle = '#111'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.save(); x.translate(64 + Math.sin(a) * 49, 64 - Math.cos(a) * 49); x.rotate(a); x.fillRect(-2.5, -5, 5, i % 3 ? 7 : 13); x.restore(); }
		});
		this.add(new THREE.CircleGeometry(0.2, 18), retro({ map: cf }), 0, 0, 0, clock);
		this.add(new THREE.TorusGeometry(0.2, 0.016, 5, 18), retro({ color: '#23272c' }), 0, 0, 0, clock);
		for (const [len, w] of [[0.1, 0.018], [0.15, 0.012]]) {
			const p = new THREE.Group();
			p.position.z = 0.012;
			clock.add(p);
			this.add(new THREE.PlaneGeometry(w, len), retro({ color: '#14161a' }), 0, len / 2 - 0.015, 0, p);
			this.hands.push(p);
		}

		// Whiteboard on the left wall, windows to the shop on the right.
		framed(1.5, 0.95, sign(300, 190, (x, w, h) => {
			x.fillStyle = '#f3f5f2'; x.fillRect(0, 0, w, h);
			x.strokeStyle = '#2a50b8'; x.lineWidth = 3; x.beginPath(); x.moveTo(24, 22); x.lineTo(24, 150); x.lineTo(160, 150); x.stroke();
			x.strokeStyle = '#c0322c'; x.lineWidth = 4; x.beginPath(); x.moveTo(28, 40); x.lineTo(60, 62); x.lineTo(86, 54); x.lineTo(118, 112); x.lineTo(152, 142); x.stroke();
			x.fillStyle = '#c0322c'; x.font = '20px Jersey'; x.fillText('Morale', 90, 40);
			x.fillStyle = '#1f7a3a'; x.fillText('DAGENS MÅL', 176, 50); x.fillText('TV: 64  Hammare: 1', 160, 76);
			x.fillStyle = '#2a50b8'; x.fillText('TODO: fika', 180, 124); x.fillRect(178, 130, 92, 3);
		}), -ROOM.x + 0.03, 1.6, -3.6, Math.PI / 2);

		framed(1.6, 1.07, this.shopTex, ROOM.x - 0.03, 1.62, -7.3, -Math.PI / 2);
		framed(1.6, 1.07, this.shopTex, ROOM.x - 0.03, 1.62, -3.3, -Math.PI / 2);

		// Fika notice by the kitchen.
		plane(0.42, 0.55, sign(96, 126, (x, w, h) => {
			x.fillStyle = '#ffe98a'; x.fillRect(0, 0, w, h); x.fillStyle = '#c0322c'; x.font = '30px Jersey'; x.textAlign = 'center'; x.fillText('FIKA', w / 2, 34);
			x.fillStyle = '#222'; x.font = '17px VT'; x.fillText('09:30', w / 2, 58); x.fillText('14:30', w / 2, 76); x.fillText('NO', w / 2, 98); x.fillText('HAMMERS', w / 2, 114);
		}), 3.55, 1.55, back);

		// A washing machine, waiting for someone strong.
		{
			const g = new THREE.Group();
			g.position.set(3.5, 0, -7.75);
			g.rotation.y = -0.45;
			this.group.add(g);
			const white = retro({ map: T.plastic('#eceeed') }), grey = retro({ map: T.metal('#a9afb2') });
			this.box(0.72, 0.92, 0.62, white, 0, 0.47, 0, g);
			this.box(0.72, 0.012, 0.01, grey, 0, 0.77, 0.312, g);
			this.add(new THREE.TorusGeometry(0.19, 0.032, 6, 18), grey, 0, 0.46, 0.315, g);
			this.add(new THREE.CircleGeometry(0.18, 18), retro({ color: '#20323f' }), 0, 0.46, 0.318, g);
			this.add(new THREE.CircleGeometry(0.035, 10), grey, -0.02, 0.85, 0.316, g);
			this.box(0.16, 0.05, 0.01, retro({ color: '#58ff9a', unlit: true }), 0.2, 0.85, 0.313, g);
			this.add(new THREE.BoxGeometry(0.5, 0.3, 0.42, 2, 2, 2), retro({ map: T.carton('STRYKJÄRN', 31, '#c69a68') }), -0.06, 1.08, 0, g).rotation.y = 0.2;
			this.blobShadow(3.5, -7.65, 1.4, 1.1);
		}

		// Plastic ficus.
		const plant = (px: number, pz: number, k: number) => {
			const g = new THREE.Group();
			g.position.set(px, 0, pz);
			g.scale.setScalar(k);
			this.group.add(g);
			this.add(loft([{ y: 0, rx: 0.15, rz: 0.15 }, { y: 0.32, rx: 0.2, rz: 0.2 }], 9), retro({ map: T.plastic('#9c4f32') }), 0, 0, 0, g);
			this.box(0.04, 0.8, 0.04, retro({ map: T.wood('#6a4a2c', 9) }), 0, 0.65, 0, g);
			const leaf = retro({ map: T.fabric('#3f7a3c'), side: THREE.DoubleSide }), lg = new THREE.PlaneGeometry(0.15, 0.42, 1, 3);
			const lp = lg.attributes.position;
			for (let i = 0; i < lp.count; i++) { const v = lp.getY(i) / 0.42 + 0.5; lp.setX(i, lp.getX(i) * Math.sin(v * 2.7 + 0.3)); lp.setZ(i, -v * v * 0.2); }
			lg.computeVertexNormals();
			for (let i = 0; i < 26; i++) {
				const m = this.add(lg, leaf, 0, 0, 0, g), a = i * 2.4, y = 0.62 + (i / 26) * 0.6;
				m.rotation.set(-0.5 - (i % 5) * 0.16, a, 0, 'YXZ');
				m.position.set(Math.sin(a) * 0.12, y, Math.cos(a) * 0.12);
				m.translateY(0.17);
			}
			this.blobShadow(px, pz, 0.9 * k, 0.9 * k);
		};
		plant(3.75, -2.1, 1.1);

		// A robot vacuum on patrol. It has seen things.
		this.group.add(this.vacuum);
		this.add(loft([{ y: 0.015, rx: 0.17, rz: 0.17 }, { y: 0.075, rx: 0.175, rz: 0.175 }, { y: 0.09, rx: 0.165, rz: 0.165 }], 16), retro({ map: T.plastic('#eceeed') }), 0, 0, 0, this.vacuum);
		this.add(loft([{ y: 0.088, rx: 0.055, rz: 0.055 }, { y: 0.112, rx: 0.05, rz: 0.05 }], 10), retro({ color: '#2a2d32' }), 0, 0, -0.05, this.vacuum);
		this.box(0.05, 0.008, 0.02, retro({ color: '#58c8ff', unlit: true }), 0, 0.094, 0.09, this.vacuum);
		const vs = this.add(new THREE.PlaneGeometry(0.5, 0.5), shadowMat(), 0, 0.009, 0, this.vacuum);
		vs.rotation.x = -Math.PI / 2;
	}

	private desk() {
		const Y = DESK_Y;
		const top = painted(256, 128, (x, w, h) => {
			x.fillStyle = '#b4b3ad'; x.fillRect(0, 0, w, h);
			const r = rng(77);
			for (let i = 0; i < 70; i++) { x.strokeStyle = `rgba(90,88,84,${0.05 + r() * 0.1})`; x.lineWidth = 0.6 + r(); const px = r() * w, py = r() * h, a = r() * 6; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * 16, py + Math.sin(a) * 9); x.stroke(); }
		}, true);
		this.add(tiledBox(3.5, 0.045, 1.05, 0.9, 0.2), retro({ map: top }), 0.1, Y - 0.022, -0.98);
		this.box(3.5, 0.6, 0.03, retro({ map: T.plastic('#cfcfca') }), 0.1, 0.42, -1.44);
		const shadowOn = (x: number, z: number, w: number, d: number) => { const m = this.add(new THREE.PlaneGeometry(w, d), shadowMat(), x, Y + 0.003, z); m.rotation.x = -Math.PI / 2; };
		const at = (x: number, z: number, ry = 0) => { const g = new THREE.Group(); g.position.set(x, Y, z); g.rotation.y = ry; this.group.add(g); return g; };
		const black = retro({ map: T.plastic('#1d1f23') }), coal = retro({ map: T.plastic('#2b2e33') });

		// The low screen between you and them, with its aluminium rail.
		this.box(3.5, 0.2, 0.03, retro({ map: T.fabric('#7f988c') }), 0.1, Y + 0.07, -1.52);
		this.box(3.52, 0.035, 0.05, retro({ map: T.metal('#cdd1d3') }), 0.1, Y + 0.185, -1.52);

		// Cordless phone in its cradle.
		this.phone.position.set(1.0, Y, -1.14);
		this.phone.rotation.y = -0.4;
		this.group.add(this.phone);
		const silver = retro({ map: T.metal('#c9ced1') });
		this.add(loft([{ y: 0, rx: 0.062, rz: 0.07, sq: 3 }, { y: 0.03, rx: 0.05, rz: 0.055, sq: 3 }], 10), black, 0, 0, 0, this.phone);
		const handset = new THREE.Group();
		handset.name = 'handset';
		handset.position.set(0, PHONE_Y, 0);
		handset.rotation.x = -0.2;
		this.phone.add(handset);
		this.box(0.058, 0.17, 0.028, silver, 0, 0.085, 0, handset);
		this.box(0.044, 0.05, 0.004, retro({ color: '#1c2a38' }), 0, 0.13, 0.015, handset);
		for (let i = 0; i < 12; i++) this.box(0.011, 0.008, 0.004, retro({ color: '#5d646a' }), -0.015 + (i % 3) * 0.015, 0.085 - Math.floor(i / 3) * 0.016, 0.015, handset);
		const led = this.box(0.036, 0.03, 0.005, retro({ color: '#58ff8a', unlit: true }), 0, 0.13, 0.0155, handset);
		led.name = 'led';
		shadowOn(1.0, -1.12, 0.3, 0.3);

		// Coffee.
		this.mug.position.set(0.4, Y, -1.07);
		this.group.add(this.mug);
		const mt = sign(96, 48, (x, w, h) => { x.fillStyle = '#efece0'; x.fillRect(0, 0, w, h); x.fillStyle = '#1f2f63'; x.font = '15px Jersey'; x.textAlign = 'center'; x.fillText('WORLD\'S OK-EST', w / 2, 20); x.fillText('SPECIALIST', w / 2, 36); });
		this.add(loft([{ y: 0, rx: 0.042, rz: 0.042 }, { y: 0.1, rx: 0.045, rz: 0.045 }], 12, 'bottom'), retro({ map: mt, side: THREE.DoubleSide }), 0, 0, 0, this.mug);
		this.add(new THREE.CircleGeometry(0.043, 12), retro({ color: '#3a2010' }), 0, 0.088, 0, this.mug).rotation.x = -Math.PI / 2;
		const handle = this.add(new THREE.TorusGeometry(0.028, 0.007, 4, 8), retro({ color: '#efece0' }), 0.058, 0.05, 0, this.mug);
		handle.scale.y = 1.15;
		shadowOn(0.4, -1.07, 0.2, 0.18);

		// The collection: a rocker still in his box, a lucky cat on top, a small dark knight.
		{
			const g = at(0.03, -1.36, 0.22);
			this.box(0.105, 0.15, 0.085, retro({ map: sign(84, 120, (x, w, h) => {
				x.fillStyle = '#f0f0ee'; x.fillRect(0, 0, w, h); x.fillStyle = '#17181c'; x.fillRect(5, 5, w - 10, h - 10);
				x.fillStyle = '#ffb52e'; x.font = '19px Jersey'; x.textAlign = 'center'; x.fillText('ROCKER', w / 2, 23);
				x.fillStyle = '#2c1c14'; x.beginPath(); x.arc(w / 2, 56, 23, 0, 7); x.fill(); x.fillStyle = '#d3a07c'; x.beginPath(); x.ellipse(w / 2, 62, 14, 13, 0, 0, 7); x.fill();
				x.fillStyle = '#0b0b0d'; x.fillRect(w / 2 - 13, 56, 11, 8); x.fillRect(w / 2 + 2, 56, 11, 8); x.fillRect(w / 2 - 17, 30, 34, 9);
				x.fillStyle = '#3a3d44'; x.fillRect(w / 2 - 9, 76, 18, 20); x.fillStyle = '#c9742e'; x.fillRect(w / 2 - 18, 82, 32, 8);
				x.fillStyle = '#fff'; x.font = '14px VT'; x.fillText('No. 42', w / 2, 109);
			}) }), 0, 0.075, 0, g);
			// Sitting, one paw up, waving customers in.
			const cat = retro({ color: '#f1ece0' }), ink = retro({ color: '#1a1a1c' }), gold = retro({ color: '#e0a92e' }), pink = retro({ color: '#d98a7a' });
			this.add(loft([{ y: 0, rx: 0.026, rz: 0.021 }, { y: 0.02, rx: 0.028, rz: 0.022 }, { y: 0.045, rx: 0.017, rz: 0.015 }], 10), cat, 0, 0.15, 0, g);
			this.add(new THREE.TorusGeometry(0.0165, 0.004, 5, 12), red(), 0, 0.194, 0, g).rotation.x = Math.PI / 2;
			this.box(0.02, 0.022, 0.006, gold, 0, 0.176, 0.021, g);
			this.add(new THREE.SphereGeometry(0.024, 10, 7), cat, 0, 0.214, 0, g).scale.set(1.08, 0.94, 0.95);
			for (const s of [-1, 1]) { this.add(new THREE.ConeGeometry(0.01, 0.02, 4), s < 0 ? gold : cat, s * 0.015, 0.238, 0, g).rotation.z = -s * 0.25; this.box(0.007, 0.0025, 0.003, ink, s * 0.01, 0.217, 0.0225, g); }
			this.box(0.005, 0.0035, 0.003, pink, 0, 0.21, 0.0235, g);
			this.catPaw.position.set(0.024, 0.182, 0.006);
			this.box(0.011, 0.046, 0.011, cat, 0, 0.022, 0, this.catPaw);
			this.add(new THREE.SphereGeometry(0.0085, 7, 5), cat, 0, 0.046, 0.002, this.catPaw);
			g.add(this.catPaw);
			shadowOn(0.03, -1.35, 0.24, 0.2);
			const k = at(0.19, -1.4, -0.2);
			this.add(loft([{ y: 0, rx: 0.034, rz: 0.03 }, { y: 0.045, rx: 0.018, rz: 0.018 }, { y: 0.06, rx: 0.024, rz: 0.02 }], 8), black, 0, 0, 0, k);
			this.add(new THREE.SphereGeometry(0.023, 8, 6), black, 0, 0.078, 0, k);
			this.box(0.022, 0.005, 0.004, retro({ color: '#ff3a2a', unlit: true }), 0, 0.08, 0.021, k);
			for (const s of [-1, 0, 1]) this.add(new THREE.ConeGeometry(0.005, 0.016, 4), black, s * 0.013, 0.104, 0, k);
		}

		// Marker, tape, and the cup with everything in it.
		{
			const m = at(0.28, -1.33);
			this.add(new THREE.CylinderGeometry(0.0125, 0.0125, 0.1, 9), retro({ color: '#f2f3f1' }), 0, 0.05, 0, m);
			this.add(new THREE.CylinderGeometry(0.0128, 0.0128, 0.016, 9), retro({ color: '#2f8a4a' }), 0, 0.022, 0, m);
			this.add(new THREE.CylinderGeometry(0.0128, 0.0128, 0.012, 9), red(), 0, 0.037, 0, m);
			this.add(new THREE.CylinderGeometry(0.0115, 0.0135, 0.045, 9), black, 0, 0.12, 0, m);
			const t = at(0.52, -1.34, 0.35);
			this.box(0.06, 0.035, 0.16, black, 0, 0.018, 0, t); this.box(0.06, 0.04, 0.03, black, 0, 0.05, 0.062, t); this.box(0.06, 0.05, 0.03, black, 0, 0.05, -0.062, t);
			this.add(new THREE.TorusGeometry(0.03, 0.013, 6, 12), retro({ color: '#e8d9a0' }), 0, 0.065, -0.012, t).rotation.y = Math.PI / 2;
			shadowOn(0.52, -1.34, 0.18, 0.24);

			const c = at(0.8, -1.37, -0.15);
			this.add(loft([{ y: 0, rx: 0.045, rz: 0.045 }, { y: 0.12, rx: 0.048, rz: 0.048 }], 12, 'bottom'), retro({ map: T.plastic('#1d1f23'), side: THREE.DoubleSide }), 0, 0, 0, c);
			this.box(0.045, 0.05, 0.002, retro({ color: '#e8ecf2' }), 0, 0.05, 0.047, c);
			for (const [x, z, h, col, a] of [[-0.02, 0.012, 0.17, '#2f9a4a', 0.12], [0.008, 0.02, 0.19, '#2c55c0', -0.05], [0.02, 0.004, 0.18, '#8d9296', -0.16]] as const) { const p = this.box(0.013, h, 0.013, retro({ color: col }), x, h / 2 + 0.01, z, c); p.rotation.z = a; }
			// Scissors, handles up.
			for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * 0.05, 0.16, 0.012); g.rotation.z = -s * 0.42; c.add(g); for (const k of [-1, 1]) { const o = this.add(new THREE.TorusGeometry(0.016, 0.005, 5, 10), black, k * 0.017, 0.03, 0, g); o.scale.y = 1.3; } this.box(0.012, 0.08, 0.004, silver, 0, -0.03, 0, g); }
			// The doll who really runs the place.
			const doll = retro({ color: '#e9bd9c' }), blue = retro({ color: '#3038a8' }), hair = retro({ color: '#f0c48a' });
			this.add(loft([{ y: 0.11, rx: 0.02, rz: 0.014 }, { y: 0.17, rx: 0.027, rz: 0.016 }, { y: 0.185, rx: 0.012, rz: 0.01 }], 8), blue, 0.005, 0, -0.022, c);
			this.add(new THREE.SphereGeometry(0.0185, 9, 7), doll, 0.005, 0.21, -0.02, c).scale.set(0.9, 1.15, 0.95);
			this.add(new THREE.SphereGeometry(0.02, 9, 6), hair, 0.005, 0.219, -0.026, c); this.add(new THREE.SphereGeometry(0.011, 7, 5), hair, 0.005, 0.246, -0.026, c);
			for (const s of [-1, 1]) { const arm = this.box(0.009, 0.062, 0.01, blue, 0.005 + s * 0.043, 0.158, -0.018, c); arm.rotation.z = s * 0.85; this.box(0.003, 0.004, 0.002, coal, 0.005 + s * 0.006, 0.212, -0.0035, c); }
			shadowOn(0.8, -1.36, 0.24, 0.22);
		}

		// Label printer, scanner, cloth.
		{
			const p = at(1.36, -1.26, -0.45), grey = retro({ map: T.plastic('#6d7378') });
			this.add(loft([{ y: 0, rx: 0.08, rz: 0.1, sq: 7 }, { y: 0.09, rx: 0.08, rz: 0.1, sq: 7 }, { y: 0.15, rx: 0.07, rz: 0.075, cz: -0.012, sq: 6 }], 12), grey, 0, 0, 0, p);
			this.box(0.11, 0.05, 0.004, coal, 0, 0.045, 0.1, p); this.box(0.012, 0.03, 0.03, retro({ color: '#f09a2a' }), 0.081, 0.085, 0.03, p);
			const paper = this.box(0.085, 0.002, 0.07, retro({ color: '#f4f0dc' }), 0, 0.078, 0.13, p); paper.rotation.x = 0.35;
			shadowOn(1.36, -1.24, 0.34, 0.34);
			const s = at(0.17, -1.13, 0.9);
			this.box(0.045, 0.035, 0.085, black, 0, 0.05, 0.05, s).rotation.x = 0.25; this.box(0.033, 0.03, 0.12, black, 0, 0.022, -0.035, s); this.box(0.034, 0.02, 0.004, red(), 0, 0.044, 0.095, s);
			shadowOn(0.17, -1.13, 0.16, 0.24);
			const cg = new THREE.PlaneGeometry(0.24, 0.16, 6, 4), cp = cg.attributes.position;
			for (let i = 0; i < cp.count; i++) cp.setZ(i, 0.008 + Math.abs(Math.sin(cp.getX(i) * 31 + cp.getY(i) * 17)) * 0.012);
			cg.computeVertexNormals();
			this.add(cg, retro({ map: T.fabric('#5fae8a'), side: THREE.DoubleSide }), 1.2, Y + 0.004, -1.03).rotation.set(-Math.PI / 2, 0, 0.35);
		}

		// Paperwork.
		const slip = sign(96, 128, (x, w, h) => {
			const r = rng(5);
			x.fillStyle = '#f7f7f4'; x.fillRect(0, 0, w, h); x.fillStyle = '#333'; x.font = '15px Jersey'; x.fillText('FÖLJESEDEL', 8, 18);
			for (let i = 0; i < 20; i++) x.fillRect(58 + i * 1.6, 24, r() > 0.5 ? 1.2 : 0.6, 12);
			x.fillStyle = '#9a9c9e'; for (let i = 0; i < 10; i++) x.fillRect(8, 44 + i * 7, 80 - (i * 17) % 38, 1.6);
			x.fillStyle = '#1f2f63'; x.fillRect(66, 114, 22, 5);
		});
		const form = sign(96, 128, (x, w, h) => { x.fillStyle = '#fafaf7'; x.fillRect(0, 0, w, h); x.fillStyle = '#333'; x.font = '12px Jersey'; x.textAlign = 'center'; x.fillText('PRODUKTER FRÅN', w / 2, 18); x.fillText('BUTIK', w / 2, 29); x.strokeStyle = '#555'; x.lineWidth = 1; for (let i = 0; i < 5; i++) x.strokeRect(12.5, 36.5 + i * 9, 72, 9); x.beginPath(); x.moveTo(34.5, 36); x.lineTo(34.5, 82); x.stroke(); });
		for (const [x, z, a, t] of [[0.74, -1.0, 0.35, slip], [0.66, -0.95, -0.16, form], [-0.86, -0.78, 0.4, form]] as const) { const p = this.add(new THREE.PlaneGeometry(0.21, 0.29), retro({ map: t }), x, Y + 0.006 + a * 0.004, z); p.rotation.set(-Math.PI / 2, 0, a); }
		const post = sign(48, 48, (x) => { x.fillStyle = '#ffe75e'; x.fillRect(0, 0, 48, 48); x.fillStyle = '#333'; x.font = '15px Jersey'; x.fillText('DO NOT', 4, 20); x.fillText('DISTURB', 3, 36); });
		this.add(new THREE.PlaneGeometry(0.085, 0.085), retro({ map: post }), 0.27, Y + 0.007, -0.98).rotation.set(-Math.PI / 2, 0, 0.15);

		// Keyboard, wrist rest, mouse.
		const keys = painted(256, 84, (x, w, h) => { x.fillStyle = '#202227'; x.fillRect(0, 0, w, h); for (let j = 0; j < 6; j++) for (let i = 0; i < 21; i++) { if (i === 15 || i === 17) continue; x.fillStyle = '#34373d'; x.fillRect(5 + i * 11.8, 5 + j * 12.8, 10, 10.6); x.fillStyle = '#c9ccd0'; if ((i * 7 + j * 3) % 4) x.fillRect(8 + i * 11.8, 8 + j * 12.8, 2.5, 3); } });
		const kb = at(-0.4, -0.7, 0.1);
		this.box(0.62, 0.02, 0.6, retro({ map: T.fabric('#24262b') }), 0.14, -0.006, 0.02, kb);
		this.box(0.46, 0.022, 0.15, retro({ map: keys }), 0, 0.02, 0, kb);
		this.box(0.46, 0.022, 0.07, black, 0, 0.018, 0.125, kb);
		this.add(new THREE.SphereGeometry(0.035, 9, 6), black, 0.33, 0.015, 0, kb).scale.set(0.9, 0.55, 1.5);

		// The other screen, left of the one you read: stock levels nobody trusts.
		{
			const g = at(-1.09, -1.02, 0.62);
			this.box(0.62, 0.42, 0.03, black, 0, 0.35, 0, g);
			this.box(0.3, 0.3, 0.05, black, 0, 0.32, -0.035, g);
			this.box(0.06, 0.2, 0.04, coal, 0, 0.12, -0.05, g); this.box(0.24, 0.014, 0.18, coal, 0, 0.007, -0.04, g);
			this.add(new THREE.PlaneGeometry(0.585, 0.37), retro({ unlit: true, map: sign(292, 184, (x, w, h) => {
				x.fillStyle = '#0e2036'; x.fillRect(0, 0, w, h); x.fillStyle = '#1f4a78'; x.fillRect(0, 0, w, 26); x.fillStyle = '#fff'; x.font = '22px Jersey'; x.fillText('LAGERSALDO', 10, 20); x.textAlign = 'right'; x.fillText('v.53', w - 10, 20); x.textAlign = 'left';
				x.font = '20px VT'; [['TV 55"', 12], ['Robo-9', 3], ['Toaster (used)', 41], ['HDMI cable', -6], ['Hammer', 1], ['Painkillers', 0]].forEach(([n, v], i) => {
					const y = 50 + i * 23, k = +v, col = k < 1 ? '#ff6a4a' : k < 5 ? '#ffd23a' : '#7fe08a';
					x.fillStyle = '#17314e'; x.fillRect(12, y + 5, w - 24, 1);
					x.fillStyle = '#9fc4e8'; x.fillText(String(n), 12, y); x.fillStyle = col; x.textAlign = 'right'; x.fillText(String(v), 160, y); x.textAlign = 'left';
					x.fillRect(170, y - 11, Math.max(4, Math.min(108, Math.abs(k) * 2.6 + 8)), 10);
				});
			}) }), 0, 0.352, 0.0155, g);
			shadowOn(-1.09, -1.02, 0.6, 0.4);
		}
	}

	/** Under the desktop, on the right. Out of sight until you lean over. */
	private emergency() {
		const { g, gun } = this.drawer, wood = retro({ map: T.wood('#8d6a44', 51, false) }), felt = retro({ map: T.fabric('#7a1c22') }), steel = retro({ map: T.metal('#aeb4b8') });
		g.position.set(0.55, 0.65, -0.68);
		this.group.add(g);
		this.box(0.78, 0.13, 0.02, retro({ map: T.plastic('#cfcfca') }), 0, 0, 0.215, g);
		this.box(0.2, 0.022, 0.03, steel, 0, 0.01, 0.24, g);
		for (const s of [-1, 1]) this.box(0.015, 0.11, 0.42, wood, s * 0.375, -0.005, 0, g);
		this.box(0.75, 0.11, 0.015, wood, 0, -0.005, -0.205, g);
		this.box(0.75, 0.012, 0.42, felt, 0, -0.055, 0, g);
		const label = (w: number, h: number, pw: number, ph: number, x: number, y: number, z: number, rx: number, draw: (x: CanvasRenderingContext2D, w: number, h: number) => void) => { const m = this.add(new THREE.PlaneGeometry(pw, ph), retro({ map: sign(w, h, draw) }), x, y, z, g); m.rotation.x = rx; return m; };
		label(160, 28, 0.23, 0.04, 0.24, 0.02, 0.2265, 0, (x, w, h) => { x.fillStyle = '#f0c02a'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.font = '24px Jersey'; x.textAlign = 'center'; x.fillText('SVÅRA KUNDER', w / 2, 21); });
		label(150, 60, 0.2, 0.08, -0.23, -0.047, 0.12, -Math.PI / 2, (x, w, h) => { x.fillStyle = '#fffbe8'; x.fillRect(0, 0, w, h); x.fillStyle = '#a01c10'; x.font = '27px Jersey'; x.textAlign = 'center'; x.fillText('ENDAST I', w / 2, 26); x.fillText('NÖDFALL', w / 2, 50); }).rotation.z = 0.08;
		// Spare shells.
		for (let i = 0; i < 5; i++) { const c = this.add(new THREE.CylinderGeometry(0.0125, 0.0125, 0.05, 8), retro({ color: '#c8281e' }), 0.1 + i * 0.045, -0.036, 0.13 + (i % 2) * 0.01, g); c.rotation.set(Math.PI / 2, 0, 0.2 - i * 0.13); const k = this.add(new THREE.CylinderGeometry(0.0132, 0.0132, 0.014, 8), retro({ color: '#e0a92e' }), 0, -0.022, 0, c); k.name = 'brass'; }
		gun.position.set(-0.04, -0.012, -0.05);
		g.add(gun);
	}

	/** What is left of the shop door after 16:59 on a Friday. */
	private wreck() {
		const g = this.hole, w = 2.5, h = 2.72;
		g.visible = false;
		this.group.add(g);
		const [vc] = [this.shopTex.image as HTMLCanvasElement];
		this.add(new THREE.PlaneGeometry(w, h, 5, 5), retro({ alphaTest: 0.5, map: painted(250, 272, (x, W, H) => {
			const r = rng(16), edge: [number, number][] = [];
			for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2, k = 0.86 + r() * 0.14; edge.push([W / 2 + clamp(Math.sin(a) * 1.25, -1, 1) * W * 0.47 * k, H / 2 - clamp(Math.cos(a) * 1.3, -1, 1) * H * 0.48 * k]); }
			const path = (k: number) => { x.beginPath(); edge.forEach(([a, b], i) => { const px = W / 2 + (a - W / 2) * k, py = H / 2 + (b - H / 2) * k; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.closePath(); };
			path(1); x.fillStyle = '#8c8478'; x.fill();
			x.save(); path(1); x.clip(); x.strokeStyle = '#5c554b'; x.lineWidth = 1.5; for (let y = 0; y < H; y += 11) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); for (let b = (y / 11) % 2 * 13; b < W; b += 26) { x.beginPath(); x.moveTo(b, y); x.lineTo(b, y + 11); x.stroke(); } } x.restore();
			x.save(); path(0.86); x.clip(); x.fillStyle = '#17181c'; x.fillRect(0, 0, W, H); x.globalAlpha = 0.85; x.drawImage(vc, 0, H * 0.12, W, H * 0.8); x.restore();
		}) }), -2.65, h / 2, ROOM.back + 0.02, g);
		const brick = retro({ map: T.plastic('#a39a8c') }), r = rng(3);
		for (let i = 0; i < 16; i++) { const k = 0.08 + r() * 0.2, m = this.box(k * 1.4, k, k, brick, -2.65 + (r() - 0.5) * 2.7, k * 0.4, ROOM.back + 0.25 + r() * 1.0, g); m.rotation.set(r() * 0.6, r() * 3, r() * 0.6); }
	}

	/** Swaps the door for a hole in its place, and back again before Monday. */
	breach(on: boolean) { this.shopDoor.visible = !on; this.hole.visible = on; }

	private lights() {
		const lm = this.lampMat = retro({ map: T.lamp(), unlit: true });
		const good = retro({ map: T.lamp(), unlit: true });
		let i = 0;
		for (const z of [-1.0, -4.2, -7.2]) for (const x of [-1.8, 1.8]) {
			const bad = x > 0 && z === -7.2;
			this.add(new THREE.PlaneGeometry(1.2, 0.6), bad ? lm : good, x, ROOM.h - 0.006, z).rotation.x = Math.PI / 2;
			U.uLight.value[i].set(x, ROOM.h - 0.15, z, 5.2);
			U.uLightCol.value[i].set(0.8, 0.8, 0.75);
			i++;
		}
		// Cold spill from the monitor, warm fill on faces that lean over the desk.
		U.uLight.value[6].set(-0.2, 1.25, -1.25, 2.2);
		U.uLightCol.value[6].set(0.22, 0.32, 0.42);
		U.uLight.value[7].set(0.3, 1.9, 0.2, 5);
		U.uLightCol.value[7].set(0.34, 0.32, 0.3);
	}

	private setIncidents(n: number) {
		const { x, t } = this.incident;
		x.fillStyle = '#f4f1e4'; x.fillRect(0, 0, 192, 144);
		x.fillStyle = '#1f7a3a'; x.fillRect(0, 0, 192, 30);
		x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '24px Jersey'; x.fillText('SAFETY FIRST', 96, 23);
		x.fillStyle = '#1a1a1a'; x.font = '18px Jersey'; x.fillText('DAYS SINCE LAST', 96, 50); x.fillText('HAMMER INCIDENT', 96, 68);
		x.fillStyle = '#14161a'; x.fillRect(66, 78, 60, 54);
		x.fillStyle = '#ffb52e'; x.font = '54px Jersey'; x.fillText(String(n), 96, 123);
		t.needsUpdate = true;
	}

	/** Hour as a decimal, 8 to 17. */
	setClock(h: number) {
		this.hands[0].rotation.z = -(h / 12) * Math.PI * 2;
		this.hands[1].rotation.z = -(h % 1) * Math.PI * 2;
	}

	update(dt: number, calm: boolean) {
		this.t += dt;
		for (const s of Object.values(this.spots)) {
			s.open = damp(s.open, s.want, s.sound === 'lift' ? 5 : 8, dt);
			s.update(s.open, dt);
			s.want = 0;
		}
		// One tired tube. Slow on purpose: never more than two dips a second.
		const f = this.flicker;
		f.t -= dt;
		if (f.t < 0) { f.on = f.on === 1 && !calm ? 0.45 : 1; f.t = f.on === 1 ? rand(1.2, 6) : 0.25; }
		const lv = this.lampMat.uniforms.uColor.value as THREE.Color;
		lv.setScalar(damp(lv.r, f.on, 18, dt));
		U.uLightCol.value[5].set(0.8, 0.8, 0.75).multiplyScalar(lv.r);

		const hs = this.phone.getObjectByName('handset')!, led = this.phone.getObjectByName('led')!;
		const ring = this.phoneRinging && (this.t % 1.6) < 0.95;
		hs.position.y = PHONE_Y + (ring ? Math.abs(Math.sin(this.t * 42)) * 0.014 : 0);
		hs.rotation.z = ring ? Math.sin(this.t * 38) * 0.09 : damp(hs.rotation.z, 0, 10, dt);
		led.visible = this.phoneRinging && (this.t % 0.8) < 0.5;

		const waiting = 14 + Math.floor(this.t / 11);
		if (waiting !== this.queueSign.n) {
			this.queueSign.n = waiting;
			const x = this.queueSign.x;
			x.fillStyle = '#180a06'; x.fillRect(0, 0, 96, 40);
			x.fillStyle = '#ff6a2a'; x.font = '36px Jersey'; x.textAlign = 'center'; x.fillText(`KÖ ${waiting}`, 48, 32);
			this.queueSign.t.needsUpdate = true;
		}

		const d = this.drawer;
		d.open = damp(d.open, d.want, 9, dt);
		d.g.position.z = -0.68 + d.open * 0.42;

		this.catPaw.rotation.x = 0.25 + Math.sin(this.t * 2.6) * 0.3;

		// Round and round, slowly, with opinions about corners.
		const va = this.t * 0.16, vx = Math.cos(va) * 1.35 + Math.sin(va * 3.1) * 0.18, vz = -4.7 + Math.sin(va) * 1.25 + Math.cos(va * 2.3) * 0.2;
		this.vacuum.rotation.y = Math.atan2(vx - this.vacuum.position.x, vz - this.vacuum.position.z);
		this.vacuum.position.set(vx, 0, vz);
	}

	/** 0 to 1: fuller mug when coffee is ready. */
	setCoffee(k: number) { this.mug.children[1].position.y = clamp(0.02 + k * 0.072, 0.02, 0.092); }
}
