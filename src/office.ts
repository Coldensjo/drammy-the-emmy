// The room: walls, furniture, and every hole a colleague can come out of.
import * as THREE from 'three';
import { loft, tiledBox } from './geo.ts';
import { U, retro } from './render.ts';
import { T, canvas, sign, toTexture } from './textures.ts';
import { shadowMat } from './body.ts';
import { clamp, damp, rand } from './util.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const ROOM = { x: 4.2, back: -8.6, front: 1.8, h: 2.75 };
export const DESK_Y = 0.74;

export type SpotId = 'wc' | 'kitchen' | 'hall' | 'lift' | 'storage' | 'cubicleL' | 'cubicleR' | 'ceiling' | 'desk';

export interface Spot {
	id: SpotId;
	/** Where they come from first, then the way to the open floor. y is only used by cubicles, desk and ceiling. */
	path: THREE.Vector3[];
	/** Opens doors: 0 closed, 1 open. Returns nothing, animates itself. */
	want: number;
	open: number;
	update: (open: number, dt: number) => void;
	sound: 'door' | 'lift' | 'locker' | 'none' | 'tile';
}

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
	private liftSign!: { x: CanvasRenderingContext2D; t: THREE.CanvasTexture; floor: number };

	constructor() {
		this.shell();
		this.doors();
		this.cubicles();
		this.clutter();
		this.desk();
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

	private doors() {
		const frame = retro({ map: T.wood('#7c5530', 3) });
		const dark = retro({ color: '#15181c', unlit: true });
		const knob = retro({ map: T.metal('#c9c3a4') });

		const hinged = (id: SpotId, label: string, x: number, z: number, rot: number, path: THREE.Vector3[], beyond: string, base: string, glass = false) => {
			const g = new THREE.Group();
			g.position.set(x, 0, z);
			g.rotation.y = rot;
			this.group.add(g);
			this.box(0.09, 2.12, 0.16, frame, -0.51, 1.06, 0, g);
			this.box(0.09, 2.12, 0.16, frame, 0.51, 1.06, 0, g);
			this.box(1.11, 0.09, 0.16, frame, 0, 2.125, 0, g);
			// What you glimpse behind the door.
			const room = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.4, 1.3, 3, 4, 3), retro({ map: T.plastic(beyond), side: THREE.BackSide }));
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
			return g;
		};
		hinged('hall', 'EKONOMI', -2.65, ROOM.back, 0, [V(-2.65, 0, ROOM.back - 0.75), V(-2.6, 0, ROOM.back + 0.7)], '#9c927c', '#a87a48', true);
		hinged('wc', 'WC', -ROOM.x, -5.7, Math.PI / 2, [V(-ROOM.x - 0.75, 0, -5.7), V(-ROOM.x + 0.75, 0, -5.5)], '#b9d0d4', '#c09a66');
		hinged('kitchen', 'KÖK', ROOM.x, -5.5, -Math.PI / 2, [V(ROOM.x + 0.75, 0, -5.5), V(ROOM.x - 0.75, 0, -5.3)], '#d9b25a', '#c09a66');

		// The lift.
		const lift = new THREE.Group();
		lift.position.set(2.2, 0, ROOM.back);
		this.group.add(lift);
		const steel = retro({ map: T.metal('#8b949a') }), steelDark = retro({ map: T.metal('#6b7378') });
		this.box(0.12, 2.2, 0.18, steelDark, -0.68, 1.1, 0, lift);
		this.box(0.12, 2.2, 0.18, steelDark, 0.68, 1.1, 0, lift);
		this.box(1.48, 0.12, 0.18, steelDark, 0, 2.14, 0, lift);
		const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 1.4, 3, 4, 3), retro({ map: T.metal('#b49a6c'), side: THREE.BackSide }));
		cab.position.set(0, 1.15, -0.72);
		lift.add(cab);
		this.box(1.3, 0.05, 0.05, steelDark, 0, 0.95, -1.32, lift);
		const l = this.box(0.62, 2.08, 0.05, steel, -0.31, 1.04, -0.03, lift), r = this.box(0.62, 2.08, 0.05, steel, 0.31, 1.04, -0.03, lift);
		for (const d of [l, r]) this.box(0.012, 2.08, 0.052, steelDark, d === l ? 0.3 : -0.3, 0, 0.001, d);
		this.box(0.1, 0.2, 0.03, steelDark, 0.86, 1.15, 0.03, lift);
		this.box(0.035, 0.035, 0.02, retro({ color: '#ffd04a', unlit: true }), 0.86, 1.18, 0.05, lift);
		const [lc, lx] = canvas(64, 32), lt = toTexture(lc);
		this.liftSign = { x: lx, t: lt, floor: 3 };
		this.add(new THREE.PlaneGeometry(0.34, 0.17), retro({ map: lt, unlit: true }), 0, 2.36, 0.03, lift);
		this.box(0.38, 0.21, 0.03, dark, 0, 2.36, 0.01, lift);
		this.spots.lift = { id: 'lift', path: [V(2.2, 0, ROOM.back - 0.75), V(2.2, 0, ROOM.back + 0.8)], want: 0, open: 0, sound: 'lift', update: o => { l.position.x = -0.31 - o * 0.6; r.position.x = 0.31 + o * 0.6; } };

		// Storage cupboard, in case you thought furniture was safe.
		const cup = new THREE.Group();
		cup.position.set(-0.35, 0, ROOM.back + 0.36);
		this.group.add(cup);
		const grey = retro({ map: T.metal('#8f9c8e') }), greyD = retro({ map: T.metal('#748073') });
		this.box(0.05, 2.02, 0.68, grey, -0.52, 1.01, 0, cup);
		this.box(0.05, 2.02, 0.68, grey, 0.52, 1.01, 0, cup);
		this.box(1.09, 0.05, 0.68, grey, 0, 2.02, 0, cup);
		this.box(1.0, 2.0, 0.03, greyD, 0, 1.01, -0.32, cup);
		const hinge = (s: number) => {
			const p = new THREE.Group();
			p.position.set(s * 0.52, 0, 0.35);
			cup.add(p);
			this.box(0.515, 1.94, 0.03, grey, -s * 0.258, 1.0, 0, p);
			for (let i = 0; i < 4; i++) this.box(0.24, 0.012, 0.035, greyD, -s * 0.258, 1.6 + i * 0.05, 0.002, p);
			this.box(0.02, 0.12, 0.05, knob, -s * 0.46, 1.0, 0.02, p);
			return p;
		};
		const hl = hinge(-1), hr = hinge(1);
		const ft = sign(128, 40, x => { x.fillStyle = '#e8e2cc'; x.fillRect(0, 0, 128, 40); x.fillStyle = '#222'; x.font = '26px Jersey'; x.textAlign = 'center'; x.fillText('FÖRRÅD', 64, 29); });
		this.add(new THREE.PlaneGeometry(0.62, 0.19), retro({ map: ft }), 0.1, 2.15, 0.33, cup);
		this.box(0.5, 0.22, 0.4, retro({ map: T.plastic('#a5784a') }), -0.22, 2.16, -0.1, cup);
		this.blobShadow(-0.35, ROOM.back + 0.5, 1.7, 1.2);
		this.spots.storage = { id: 'storage', path: [V(-0.35, 0, ROOM.back + 0.3), V(-0.35, 0, ROOM.back + 1.3)], want: 0, open: 0, sound: 'locker', update: o => { hl.rotation.y = -o * 2.0; hr.rotation.y = o * 2.0; } };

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

	private cubicles() {
		const cloth = [retro({ map: T.fabric('#5b7f86') }), retro({ map: T.fabric('#9a6f62') })];
		const rail = retro({ map: T.metal('#b9bcbd') }), top = retro({ map: T.wood('#c7a678', 4, false) });
		const cubicle = (cx: number, cz: number, s: number, id: SpotId) => {
			const h = 1.32, mat = cloth[s > 0 ? 0 : 1];
			const panel = (w: number, d: number, x: number, z: number) => {
				this.box(w, h, d, mat, cx + x, h / 2 + 0.03, cz + z, this.group, 0.6);
				this.box(w + 0.02, 0.035, d + 0.02, rail, cx + x, h + 0.045, cz + z);
			};
			panel(1.9, 0.06, 0, 0.75);
			panel(0.06, 1.5, s * 0.95, 0);
			this.box(1.8, 0.04, 0.62, top, cx, 0.74, cz + 0.4);
			// An old monitor and some life on the other side.
			this.box(0.42, 0.36, 0.4, retro({ map: T.plastic('#cdc6b0') }), cx - s * 0.45, 0.98, cz + 0.38);
			this.box(0.2, 0.26, 0.05, retro({ color: '#d9534a' }), cx + s * 0.55, 1.47, cz + 0.75);
			this.blobShadow(cx, cz + 0.8, 2.6, 0.9);
			const seat = V(cx, 0, cz - 0.15);
			this.spots[id] = { id, path: [V(seat.x, -1.0, seat.z), V(seat.x, 0, seat.z), V(cx - s * 1.45, 0, cz - 0.45), V(cx - s * 1.5, 0, cz + 1.25)], want: 0, open: 0, sound: 'none', update: () => { } };
		};
		cubicle(-2.75, -4.05, -1, 'cubicleL');
		cubicle(2.85, -3.95, 1, 'cubicleR');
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

		framed(0.66, 0.9, sign(148, 200, (x, w, h) => {
			const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f0a848'); g.addColorStop(0.55, '#b84a3a'); g.addColorStop(1, '#2c2a50');
			x.fillStyle = '#0d0d10'; x.fillRect(0, 0, w, h); x.fillStyle = g; x.fillRect(12, 12, w - 24, 120);
			x.fillStyle = '#1a1626'; x.beginPath(); x.moveTo(12, 132); x.lineTo(50, 70); x.lineTo(74, 100); x.lineTo(104, 48); x.lineTo(136, 132); x.fill();
			x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '24px Jersey'; x.fillText('TEAMWORK', w / 2, 160);
			x.font = '13px VT'; x.fillText('Someone else can', w / 2, 176); x.fillText('do it.', w / 2, 188);
		}), -1.5, 1.68, back);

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

		// Whiteboard on the left wall, window and blinds on the right.
		framed(1.5, 0.95, sign(300, 190, (x, w, h) => {
			x.fillStyle = '#f3f5f2'; x.fillRect(0, 0, w, h);
			x.strokeStyle = '#2a50b8'; x.lineWidth = 3; x.beginPath(); x.moveTo(24, 22); x.lineTo(24, 150); x.lineTo(160, 150); x.stroke();
			x.strokeStyle = '#c0322c'; x.lineWidth = 4; x.beginPath(); x.moveTo(28, 40); x.lineTo(60, 62); x.lineTo(86, 54); x.lineTo(118, 112); x.lineTo(152, 142); x.stroke();
			x.fillStyle = '#c0322c'; x.font = '20px Jersey'; x.fillText('Morale', 90, 40);
			x.fillStyle = '#1f7a3a'; x.fillText('SYNERGY =', 176, 50); x.fillText('people x hammer', 170, 76);
			x.fillStyle = '#2a50b8'; x.fillText('TODO: fika', 180, 124); x.fillRect(178, 130, 92, 3);
		}), -ROOM.x + 0.03, 1.6, -3.6, Math.PI / 2);

		const sky = sign(160, 120, (x, w, h) => {
			const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8fb4d8'); g.addColorStop(1, '#dfe9ea'); x.fillStyle = g; x.fillRect(0, 0, w, h);
			x.fillStyle = '#8b9aa0'; for (let i = 0; i < 9; i++) { const bh = 24 + ((i * 37) % 44); x.fillRect(i * 19, h - bh, 16, bh); x.fillStyle = i % 2 ? '#93a3a8' : '#7d8c92'; }
			x.fillStyle = '#5f7a50'; x.fillRect(0, h - 14, w, 14);
			for (let i = 0; i < h; i += 7) { x.fillStyle = 'rgba(236,232,218,.92)'; x.fillRect(0, i, w, 3); x.fillStyle = 'rgba(60,60,60,.35)'; x.fillRect(0, i + 3, w, 1); }
		});
		framed(1.6, 1.15, sky, ROOM.x - 0.03, 1.62, -7.3, -Math.PI / 2);
		framed(1.6, 1.15, sky, ROOM.x - 0.03, 1.62, -3.3, -Math.PI / 2);

		// Fika notice on the kitchen side.
		plane(0.42, 0.55, sign(96, 126, (x, w, h) => {
			x.fillStyle = '#ffe98a'; x.fillRect(0, 0, w, h); x.fillStyle = '#c0322c'; x.font = '30px Jersey'; x.textAlign = 'center'; x.fillText('FIKA', w / 2, 34);
			x.fillStyle = '#222'; x.font = '17px VT'; x.fillText('09:30', w / 2, 58); x.fillText('14:30', w / 2, 76); x.fillText('NO', w / 2, 98); x.fillText('HAMMERS', w / 2, 114);
		}), 3.55, 1.55, back);

		// Copier.
		const cop = new THREE.Group();
		cop.position.set(3.5, 0, -7.7);
		cop.rotation.y = -0.5;
		this.group.add(cop);
		const beige = retro({ map: T.plastic('#cfcab6') }), beigeD = retro({ map: T.plastic('#a8a390') });
		this.box(0.8, 0.85, 0.6, beige, 0, 0.45, 0, cop);
		this.box(0.84, 0.14, 0.64, beigeD, 0, 0.95, 0, cop);
		this.box(0.3, 0.02, 0.2, retro({ color: '#69e08a', unlit: true }), 0.2, 1.03, 0.16, cop);
		for (let i = 0; i < 3; i++) this.box(0.7, 0.015, 0.62, beigeD, 0, 0.2 + i * 0.2, 0.01, cop);
		this.box(0.34, 0.03, 0.42, retro({ color: '#f5f3ea' }), -0.52, 0.75, 0, cop);
		this.blobShadow(3.5, -7.6, 1.5, 1.2);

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
		plant(-3.8, -7.95, 1.25);
		plant(3.75, -2.1, 1.1);

		// Water cooler.
		const wc = new THREE.Group();
		wc.position.set(-1.62, 0, ROOM.back + 0.3);
		this.group.add(wc);
		this.box(0.32, 0.95, 0.32, beige, 0, 0.475, 0, wc);
		this.add(loft([{ y: 0, rx: 0.06, rz: 0.06 }, { y: 0.06, rx: 0.14, rz: 0.14 }, { y: 0.4, rx: 0.14, rz: 0.14 }, { y: 0.43, rx: 0.1, rz: 0.1 }], 10), retro({ color: '#7cc0e4', transparent: true, opacity: 0.72, depthWrite: true }), 0, 0.95, 0, wc);
		this.box(0.05, 0.05, 0.05, retro({ color: '#3a6ad0' }), -0.06, 0.8, 0.17, wc);
		this.box(0.05, 0.05, 0.05, retro({ color: '#d03a3a' }), 0.06, 0.8, 0.17, wc);
		this.blobShadow(-1.62, ROOM.back + 0.35, 0.8, 0.8);
	}

	private desk() {
		const wood = retro({ map: T.wood('#b98f5a', 21, false) });
		const top = tiledBox(3.5, 0.045, 1.05, 0.9, 0.2);
		this.add(top, wood, 0.1, DESK_Y - 0.022, -0.98);
		this.box(3.5, 0.6, 0.03, retro({ map: T.wood('#a07a4a', 22, false) }), 0.1, 0.42, -1.44);
		const shadowOn = (x: number, z: number, w: number, d: number) => { const m = this.add(new THREE.PlaneGeometry(w, d), shadowMat(), x, DESK_Y + 0.003, z); m.rotation.x = -Math.PI / 2; };

		// Phone.
		this.phone.position.set(1.02, DESK_Y, -1.12);
		this.phone.rotation.y = -0.45;
		this.group.add(this.phone);
		const ph = retro({ map: T.plastic('#3c4046') }), phD = retro({ map: T.plastic('#24272b') });
		const base = this.box(0.21, 0.05, 0.22, ph, 0, 0.03, 0, this.phone);
		base.rotation.x = 0.12;
		const handset = new THREE.Group();
		handset.name = 'handset';
		handset.position.set(-0.055, 0.075, 0);
		this.phone.add(handset);
		this.box(0.045, 0.028, 0.2, phD, 0, 0.012, 0, handset);
		this.box(0.055, 0.04, 0.055, phD, 0, 0, 0.085, handset);
		this.box(0.055, 0.04, 0.055, phD, 0, 0, -0.085, handset);
		for (let i = 0; i < 12; i++) this.box(0.02, 0.012, 0.018, retro({ color: '#d9d6c8' }), 0.022 + (i % 3) * 0.028, 0.062 - Math.floor(i / 3) * 0.0035, -0.045 + Math.floor(i / 3) * 0.03, this.phone);
		const led = this.box(0.03, 0.012, 0.014, retro({ color: '#ff3a2a', unlit: true }), 0.05, 0.072, -0.085, this.phone);
		led.name = 'led';
		shadowOn(1.02, -1.1, 0.42, 0.4);

		// Coffee.
		this.mug.position.set(0.42, DESK_Y, -1.02);
		this.group.add(this.mug);
		const mt = sign(96, 48, (x, w, h) => { x.fillStyle = '#efece0'; x.fillRect(0, 0, w, h); x.fillStyle = '#c0322c'; x.font = '15px Jersey'; x.textAlign = 'center'; x.fillText('WORLD\'S OK-EST', w / 2, 20); x.fillText('SPECIALIST', w / 2, 36); });
		this.add(loft([{ y: 0, rx: 0.042, rz: 0.042 }, { y: 0.1, rx: 0.045, rz: 0.045 }], 12, 'bottom'), retro({ map: mt, side: THREE.DoubleSide }), 0, 0, 0, this.mug);
		this.add(new THREE.CircleGeometry(0.043, 12), retro({ color: '#3a2010' }), 0, 0.088, 0, this.mug).rotation.x = -Math.PI / 2;
		const handle = this.add(new THREE.TorusGeometry(0.028, 0.007, 4, 8), retro({ color: '#efece0' }), 0.058, 0.05, 0, this.mug);
		handle.scale.y = 1.15;
		shadowOn(0.42, -1.02, 0.2, 0.18);

		// Dala horse, stapler, pens, papers.
		const dala = new THREE.Group();
		dala.position.set(0.72, DESK_Y, -1.3);
		dala.rotation.y = -0.7;
		this.group.add(dala);
		const red = retro({ map: T.plastic('#d0331f') });
		this.add(loft([{ y: 0, rx: 0.03, rz: 0.055 }, { y: 0.03, rx: 0.036, rz: 0.06 }, { y: 0.06, rx: 0.024, rz: 0.05 }], 8), red, 0, 0.055, 0, dala);
		for (const [x, z] of [[-0.018, 0.04], [0.018, 0.04], [-0.018, -0.04], [0.018, -0.04]]) this.box(0.02, 0.065, 0.022, red, x, 0.03, z, dala);
		const nk = this.box(0.034, 0.085, 0.034, red, 0, 0.135, 0.05, dala); nk.rotation.x = 0.35;
		const hd = this.box(0.03, 0.034, 0.066, red, 0, 0.172, 0.082, dala); hd.rotation.x = 0.35;
		this.box(0.042, 0.014, 0.05, retro({ color: '#3a7a46' }), 0, 0.117, 0, dala);
		this.box(0.043, 0.006, 0.052, retro({ color: '#f2e6c0' }), 0, 0.108, 0, dala);
		shadowOn(0.72, -1.3, 0.2, 0.22);

		const cup = new THREE.Group();
		cup.position.set(1.42, DESK_Y, -1.25);
		this.group.add(cup);
		this.add(loft([{ y: 0, rx: 0.035, rz: 0.035 }, { y: 0.1, rx: 0.038, rz: 0.038 }], 8, 'bottom'), retro({ map: T.plastic('#35506e'), side: THREE.DoubleSide }), 0, 0, 0, cup);
		['#d8b420', '#2c55c0', '#c0322c', '#222'].forEach((c, i) => { const p = this.box(0.008, 0.17, 0.008, retro({ color: c }), Math.cos(i * 1.7) * 0.016, 0.1, Math.sin(i * 1.7) * 0.016, cup); p.rotation.set(Math.sin(i * 1.7) * 0.2, 0, -Math.cos(i * 1.7) * 0.2); });

		const sheet = sign(96, 128, (x, w, h) => { x.fillStyle = '#f7f5ec'; x.fillRect(0, 0, w, h); x.fillStyle = '#444'; x.font = '15px Jersey'; x.fillText('TIDRAPPORT', 10, 20); x.fillStyle = '#9aa'; for (let i = 0; i < 11; i++) x.fillRect(10, 32 + i * 8, 76 - (i * 13) % 30, 2); });
		for (const [x, z, a] of [[0.62, -0.92, 0.2], [0.66, -0.95, -0.12], [-0.98, -1.15, 0.5]]) { const p = this.add(new THREE.PlaneGeometry(0.2, 0.28), retro({ map: sheet }), x, DESK_Y + 0.006 + a * 0.004, z); p.rotation.set(-Math.PI / 2, 0, a); }
		const post = sign(48, 48, (x) => { x.fillStyle = '#ffe75e'; x.fillRect(0, 0, 48, 48); x.fillStyle = '#333'; x.font = '15px Jersey'; x.fillText('DO NOT', 4, 20); x.fillText('DISTURB', 3, 36); });
		const pn = this.add(new THREE.PlaneGeometry(0.085, 0.085), retro({ map: post }), 0.27, DESK_Y + 0.007, -0.93); pn.rotation.set(-Math.PI / 2, 0, 0.15);
		const st = this.box(0.045, 0.04, 0.16, retro({ map: T.plastic('#b3262a') }), 1.32, DESK_Y + 0.025, -0.95); st.rotation.y = 0.8;
	}

	private lights() {
		const lm = this.lampMat = retro({ map: T.lamp(), unlit: true });
		const good = retro({ map: T.lamp(), unlit: true });
		let i = 0;
		for (const z of [-1.0, -4.2, -7.2]) for (const x of [-1.8, 1.8]) {
			const bad = x > 0 && z === -7.2;
			this.add(new THREE.PlaneGeometry(1.2, 0.6), bad ? lm : good, x, ROOM.h - 0.006, z).rotation.x = Math.PI / 2;
			U.uLight.value[i].set(x, ROOM.h - 0.15, z, 5.2);
			U.uLightCol.value[i].set(0.82, 0.8, 0.7);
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
		U.uLightCol.value[5].set(0.82, 0.8, 0.7).multiplyScalar(lv.r);

		const hs = this.phone.getObjectByName('handset')!, led = this.phone.getObjectByName('led')!;
		const ring = this.phoneRinging && (this.t % 1.6) < 0.95;
		hs.position.y = 0.075 + (ring ? Math.abs(Math.sin(this.t * 42)) * 0.012 : 0);
		hs.rotation.z = ring ? Math.sin(this.t * 38) * 0.09 : damp(hs.rotation.z, 0, 10, dt);
		led.visible = this.phoneRinging && (this.t % 0.8) < 0.5;

		const lf = Math.max(1, Math.round(3 + Math.sin(this.t * 0.17) * 2.6));
		const shown = this.spots.lift.open > 0.1 ? 4 : lf;
		if (shown !== this.liftSign.floor) {
			this.liftSign.floor = shown;
			const x = this.liftSign.x;
			x.fillStyle = '#180a06'; x.fillRect(0, 0, 64, 32);
			x.fillStyle = '#ff6a2a'; x.font = '30px Jersey'; x.textAlign = 'center'; x.fillText(`${shown} ${shown === 4 ? '-' : Math.sin(this.t) > 0 ? '^' : 'v'}`, 32, 26);
			this.liftSign.t.needsUpdate = true;
		}
	}

	/** 0 to 1: fuller mug when coffee is ready. */
	setCoffee(k: number) { this.mug.children[1].position.y = clamp(0.02 + k * 0.072, 0.02, 0.092); }
}
