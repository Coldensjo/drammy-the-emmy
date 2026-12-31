// What you can hold besides the hammer: fire extinguisher, rat spray and the thing in the drawer.
// Each has a place in the room and a version in your hand. Never two at once.
import * as THREE from 'three';
import type { Audio } from './audio.ts';
import { loft } from './geo.ts';
import { fist, forearm, hammerHead, type Hammer, type HammerKind } from './hammer.ts';
import { DESK_Y } from './office.ts';
import { retro } from './render.ts';
import { T, sign } from './textures.ts';
import { clamp, damp, smooth } from './util.ts';

export type ToolId = 'hammer' | 'foam' | 'spray' | 'gun';
type Loose = 'hammer' | 'foam' | 'spray';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const RELOAD = 1.15, RECOIL = 0.42;

interface Held { g: THREE.Group; tip: THREE.Object3D; rest: THREE.Vector3; raise: number }

const add = (g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
const arm = (g: THREE.Object3D, skin: THREE.Material, from: THREE.Vector3, dir: THREE.Vector3) => { const a = forearm(skin); a.position.copy(from); a.quaternion.setFromUnitVectors(UP, dir.normalize()); g.add(a); };

/** Stands on its base. The valve is at the top, the horn points along -z. */
export function extinguisher(): THREE.Group {
	const g = new THREE.Group(), red = retro({ map: T.plastic('#d0261c') }), black = retro({ map: T.plastic('#1b1c20') }), steel = retro({ map: T.metal('#c3c8cb') });
	add(g, loft([{ y: 0, rx: 0.056, rz: 0.056 }, { y: 0.012, rx: 0.062, rz: 0.062 }, { y: 0.24, rx: 0.062, rz: 0.062 }, { y: 0.285, rx: 0.045, rz: 0.045 }, { y: 0.305, rx: 0.022, rz: 0.022 }], 14), red);
	const label = add(g, new THREE.CylinderGeometry(0.0632, 0.0632, 0.13, 14, 1, true, -1.1, 2.2), retro({ map: sign(120, 76, (x, w, h) => {
		x.fillStyle = '#f4f2ea'; x.fillRect(0, 0, w, h); x.fillStyle = '#c0221a'; x.font = '34px Jersey'; x.textAlign = 'center'; x.fillText('SKUM', w / 2, 32);
		x.fillStyle = '#222'; x.font = '16px VT'; x.fillText('Aim. Hold.', w / 2, 50); x.fillText('Not for coffee', w / 2, 66);
	}) }), 0, 0.13, 0);
	label.name = 'label';
	add(g, new THREE.CylinderGeometry(0.019, 0.019, 0.05, 8), steel, 0, 0.325, 0);
	add(g, new THREE.BoxGeometry(0.02, 0.012, 0.12), black, 0, 0.352, 0.045);
	add(g, new THREE.BoxGeometry(0.018, 0.01, 0.11), black, 0, 0.385, 0.045).rotation.x = -0.22;
	const horn = add(g, loft([{ y: 0, rx: 0.012, rz: 0.012 }, { y: 0.05, rx: 0.014, rz: 0.014 }, { y: 0.17, rx: 0.036, rz: 0.036 }], 10, 'bottom'), black, 0, 0.345, -0.015);
	(horn.material as THREE.ShaderMaterial).side = THREE.DoubleSide;
	horn.rotation.x = -Math.PI / 2;
	return g;
}

/** Stands on its base. Sprays along -z. */
export function can(): THREE.Group {
	const g = new THREE.Group();
	add(g, loft([{ y: 0, rx: 0.031, rz: 0.031 }, { y: 0.15, rx: 0.031, rz: 0.031 }, { y: 0.168, rx: 0.02, rz: 0.02 }], 12), retro({ map: sign(128, 96, (x, w, h) => {
		x.fillStyle = '#f2c81e'; x.fillRect(0, 0, w, h); x.fillStyle = '#17181c'; x.fillRect(0, 0, w, 16); x.fillRect(0, h - 12, w, 12);
		// Texture runs all the way round, so the picture is on it twice.
		for (const cx of [0, w / 2, w]) {
			x.fillStyle = '#17181c'; x.beginPath(); x.ellipse(cx, 50, 14, 8, 0, 0, 7); x.fill(); x.beginPath(); x.arc(cx - 13, 47, 6, 0, 7); x.fill(); x.beginPath(); x.arc(cx - 10, 41, 3, 0, 7); x.fill();
			x.strokeStyle = '#17181c'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(cx + 12, 52); x.quadraticCurveTo(cx + 23, 58, cx + 19, 44); x.stroke();
			x.strokeStyle = '#d0261c'; x.lineWidth = 4; x.beginPath(); x.arc(cx, 49, 22, 0, 7); x.moveTo(cx - 15, 34); x.lineTo(cx + 15, 64); x.stroke();
			x.fillStyle = '#17181c'; x.font = '15px Jersey'; x.textAlign = 'center'; x.fillText('RÅTT-X', cx, 82);
		}
	}) }));
	add(g, new THREE.CylinderGeometry(0.0115, 0.013, 0.026, 8), retro({ map: T.plastic('#d0261c') }), 0, 0.181, 0);
	add(g, new THREE.BoxGeometry(0.007, 0.007, 0.006), retro({ color: '#111' }), 0, 0.186, -0.012);
	return g;
}

/** Points along -z, with the grip at the origin. `barrels` opens for loading. */
export function shotgun(): { g: THREE.Group; barrels: THREE.Group; shells: THREE.Object3D[] } {
	const g = new THREE.Group(), barrels = new THREE.Group(), steel = retro({ map: T.metal('#4a4f56') }), dark = retro({ map: T.metal('#2c3036') }), wood = retro({ map: T.wood('#7a4522', 61, false) }), bore = retro({ color: '#08090a' });
	barrels.position.set(0, 0.012, -0.075);
	g.add(barrels);
	const shells: THREE.Object3D[] = [];
	for (const s of [-1, 1]) {
		add(barrels, new THREE.CylinderGeometry(0.0145, 0.0155, 0.4, 10).rotateX(Math.PI / 2), steel, s * 0.0155, 0.012, -0.2);
		add(barrels, new THREE.CircleGeometry(0.0105, 9), bore, s * 0.0155, 0.012, -0.4012).rotation.y = Math.PI;
		const c = new THREE.Group();
		c.position.set(s * 0.0155, 0.012, 0.004);
		add(c, new THREE.CylinderGeometry(0.0125, 0.0125, 0.012, 9).rotateX(Math.PI / 2), retro({ color: '#e0a92e' }));
		barrels.add(c);
		shells.push(c);
	}
	add(barrels, new THREE.BoxGeometry(0.008, 0.006, 0.38), dark, 0, 0.026, -0.2);
	add(barrels, new THREE.SphereGeometry(0.0045, 6, 5), retro({ color: '#ffd23a', unlit: true }), 0, 0.031, -0.39);
	add(barrels, loft([{ y: 0, rx: 0.026, rz: 0.019, sq: 3 }, { y: 0.16, rx: 0.022, rz: 0.015, sq: 3 }], 10).rotateX(-Math.PI / 2), wood, 0, -0.009, -0.07);
	add(g, new THREE.BoxGeometry(0.044, 0.05, 0.1), dark, 0, 0.006, -0.03);
	for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.008, 0.022, 0.012), steel, s * 0.012, 0.038, 0.012).rotation.x = -0.5;
	add(g, new THREE.TorusGeometry(0.018, 0.003, 5, 10), dark, 0, -0.03, -0.02).rotation.y = Math.PI / 2;
	// Sawn off behind the grip. Somebody had a long Friday once before.
	const stock = add(g, loft([{ y: 0, rx: 0.02, rz: 0.026, sq: 3 }, { y: 0.07, rx: 0.017, rz: 0.021, sq: 3 }, { y: 0.17, rx: 0.02, rz: 0.03, sq: 3 }], 10), wood, 0, 0.004, 0.01);
	stock.rotation.x = Math.PI / 2 + 0.55;
	return { g, barrels, shells };
}

export class Tools {
	held: ToolId = 'hammer';
	/** Where each tool waits when it is not in your hand. */
	private homes: Record<Loose, { g: THREE.Group; a: THREE.Vector3; b: THREE.Vector3; r: number }>;
	private hands: Record<'foam' | 'spray' | 'gun', Held>;
	private head = new THREE.Group();
	private arrow = new THREE.Group();
	/** Which place to point at, if any. */
	hint?: THREE.Vector3;
	/** Trigger held down on the foam or the spray. */
	flowing = false;
	/** Keeps a quick click going long enough to do something. */
	private least = 0;
	private swap = 0;
	shells = 2;
	private wait = 0;
	private loading = 0;
	private kick = 0;
	private gun = shotgun();
	private t = 0;

	constructor(room: THREE.Object3D, camera: THREE.Object3D, private hammer: Hammer, private audio: Audio) {
		const home = (g: THREE.Group, x: number, y: number, z: number, ry: number, height: number, r: number) => { g.position.set(x, y, z); g.rotation.y = ry; room.add(g); return { g, a: V(x, y + 0.02, z), b: V(x, y + height, z), r }; };
		// The hammer stands on its head, handle up.
		const h = new THREE.Group();
		this.head.position.y = 0.06;
		h.add(this.head);
		add(h, new THREE.CylinderGeometry(0.0155, 0.013, 0.33, 7), retro({ map: T.wood('#b8864e', 31) }), 0, 0.2, 0);
		const foam = extinguisher(), hook = retro({ map: T.metal('#8d9296') });
		add(foam, new THREE.BoxGeometry(0.05, 0.16, 0.012), hook, 0, 0.17, 0.064).name = 'hook';
		this.homes = { hammer: home(h, 0.62, DESK_Y, -1.17, 0.7, 0.36, 0.06), foam: home(foam, 1.24, 0.8, -1.42, 2.7, 0.36, 0.075), spray: home(can(), 1.02, DESK_Y, -1.4, 0.4, 0.19, 0.06) };
		// The hook stays on the divider when the extinguisher leaves.
		room.attach(foam.getObjectByName('hook')!);

		const skin = hammer.skin;
		const hold = (g: THREE.Group, tip: THREE.Vector3, rest: THREE.Vector3): Held => { const t = new THREE.Object3D(); t.position.copy(tip); g.add(t); g.visible = false; camera.add(g); return { g, tip: t, rest, raise: 0 }; };
		const f = new THREE.Group(), body = extinguisher();
		body.position.y = -0.36;
		f.add(body);
		const grip = fist(skin);
		grip.position.set(0, 0.008, 0.055); grip.rotation.x = Math.PI / 2;
		f.add(grip);
		arm(f, skin, V(0.004, 0, 0.09), V(0.35, -0.5, 1));
		const s = new THREE.Group(), tin = can();
		tin.position.y = -0.095;
		s.add(tin);
		const grab = fist(skin), press = add(s, new THREE.CapsuleGeometry(0.012, 0.045, 2, 6), skin, 0, 0.1, 0.012);
		grab.position.y = -0.03; press.rotation.x = 1.25;
		s.add(grab);
		arm(s, skin, V(0.012, -0.05, 0.02), V(0.3, -0.75, 0.55));
		const n = new THREE.Group(), right = fist(skin), left = fist(skin);
		n.add(this.gun.g);
		right.position.set(0, -0.035, 0.05); right.rotation.x = 0.55;
		left.position.set(0, -0.018, -0.17); left.rotation.set(Math.PI / 2, 0, 0); left.scale.set(-1, 1, 1);
		n.add(right);
		this.gun.barrels.add(left);
		arm(n, skin, V(0.01, -0.05, 0.07), V(0.45, -0.6, 0.7));
		arm(this.gun.barrels, skin, V(-0.01, -0.035, -0.14), V(-0.75, -0.6, 0.55));
		this.hands = { foam: hold(f, V(0, -0.015, -0.2), V(0.35, -0.19, -0.66)), spray: hold(s, V(0, 0.092, -0.02), V(0.33, -0.185, -0.58)), gun: hold(n, V(0, 0.024, -0.5), V(0.13, -0.17, -0.42)) };

		const cone = new THREE.ConeGeometry(0.036, 0.075, 4), edge = add(this.arrow, new THREE.ConeGeometry(0.05, 0.1, 4), retro({ color: '#1d0b2c', unlit: true, side: THREE.BackSide }));
		add(this.arrow, cone, retro({ color: '#ffd23a', unlit: true }));
		edge.position.y = 0.002;
		this.arrow.rotation.x = Math.PI;
		this.arrow.visible = false;
		const spin = new THREE.Group();
		spin.name = 'spin';
		spin.add(this.arrow);
		room.add(spin);
	}

	/** The hammer on the desk is the one you picked in the cupboard. */
	dress(kind: HammerKind) { this.head.clear(); this.head.add(hammerHead(kind)); }

	/** The tool waiting under the pointer. */
	at(ray: THREE.Ray): Loose | undefined {
		let best: Loose | undefined, near = Infinity;
		for (const id of ['hammer', 'foam', 'spray'] as const) {
			const h = this.homes[id];
			if (this.held === id || !h.g.visible) continue;
			const d = Math.sqrt(ray.distanceSqToSegment(h.a, h.b)) - h.r;
			if (d < 0.02 && d < near) { near = d; best = id; }
		}
		return best;
	}

	above(id: Loose) { return this.homes[id].b.clone().add(V(0, 0.1, 0)); }

	take(id: ToolId, quiet = false) {
		if (this.held === id) return;
		this.held = id;
		this.release();
		this.least = 0;
		this.swap = 0.22;
		if (id === 'gun') { this.shells = 2; this.loading = this.wait = this.kick = 0; }
		if (!quiet) this.audio.grab(id !== 'hammer');
	}

	press() { this.flowing = true; this.least = 0.3; }
	release() { this.flowing = false; }
	/** Foam or gas is coming out right now. */
	get spraying() { return (this.flowing || this.least > 0) && this.swap <= 0 && (this.held === 'foam' || this.held === 'spray'); }
	get reloading() { return this.loading > 0; }

	/** Pulls the trigger. False while it is being loaded. */
	shoot(): boolean {
		if (this.held !== 'gun' || this.swap > 0 || this.wait > 0 || this.loading > 0 || !this.shells) return false;
		this.shells--;
		this.wait = RECOIL;
		this.kick = 1;
		this.audio.boom();
		return true;
	}

	tip(out = V()) { const h = this.held === 'hammer' ? undefined : this.hands[this.held]; return h ? h.tip.getWorldPosition(out) : out; }

	update(dt: number, aim: THREE.Vector2, cam: THREE.PerspectiveCamera, show: boolean, calm: boolean) {
		this.t += dt;
		this.swap = Math.max(0, this.swap - dt);
		this.least = Math.max(0, this.least - dt);
		this.wait = Math.max(0, this.wait - dt);
		if (!this.shells && this.loading <= 0 && this.wait <= 0.1 && this.held === 'gun') { this.loading = RELOAD; this.audio.reload(); }
		if (this.loading > 0 && (this.loading -= dt) <= 0) this.shells = 2;
		this.kick = damp(this.kick, 0, 9, dt);
		for (const id of ['hammer', 'foam', 'spray'] as const) this.homes[id].g.visible = this.held !== id && this.held !== 'gun';

		const half = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
		for (const id of ['foam', 'spray', 'gun'] as const) {
			const h = this.hands[id], up = show && this.held === id;
			h.raise = damp(h.raise, up ? 1 : 0, 13, dt);
			h.g.visible = h.raise > 0.03;
			if (!h.g.visible) continue;
			const p = h.g.position.copy(h.rest), jet = this.spraying && id === this.held && !calm ? Math.sin(this.t * 60) * 0.0016 : 0;
			p.x += aim.x * 0.05;
			p.y += aim.y * 0.03 + Math.sin(this.t * 1.6) * 0.003 - (1 - h.raise) * 0.5 + jet;
			// Point at whatever is under the pointer, a few metres out.
			const d = V(aim.x * half * cam.aspect, aim.y * half, -1).multiplyScalar(id === 'gun' ? 5 : 3).sub(p);
			h.g.rotation.set(Math.atan2(d.y, Math.hypot(d.x, d.z)) * (id === 'spray' ? 0.6 : 1), Math.atan2(-d.x, -d.z), id === 'foam' ? 0.1 : 0, 'YXZ');
			if (id === 'gun') {
				p.z += this.kick * 0.085; p.y += this.kick * 0.02;
				h.g.rotation.x += this.kick * 0.2;
				const open = this.loading > 0 ? smooth(clamp((RELOAD - this.loading) / 0.16)) * smooth(clamp(this.loading / 0.15)) : 0;
				this.gun.barrels.rotation.x = -open * 0.62;
				p.y -= open * 0.03;
				h.g.rotation.x += open * 0.16;
				const done = RELOAD - this.loading;
				this.gun.shells.forEach((c, i) => { const k = this.loading > 0 ? clamp((done - 0.3 - i * 0.2) / 0.14) : 1; c.visible = k > 0; c.position.z = 0.004 + (1 - k) * 0.09; });
			}
		}

		const spin = this.arrow.parent!;
		this.arrow.visible = !!this.hint && show;
		if (this.hint) { spin.position.copy(this.hint); if (!calm) { spin.position.y += Math.abs(Math.sin(this.t * 4.2)) * 0.05; spin.rotation.y = this.t * 2.4; } }
	}

	reset() { this.take('hammer', true); this.flowing = false; this.least = this.swap = this.loading = this.wait = this.kick = 0; this.shells = 2; this.hint = undefined; }
}
