// Friday, 16:59. Somebody very large would like a refund, and there is one drawer you have never opened.
import * as THREE from 'three';
import { Body, type Part } from './body.ts';
import { loft } from './geo.ts';
import type { Look } from './looks.ts';
import { ROOM } from './office.ts';
import { customer, type CUSTOMER_LINES } from './people.ts';
import { U, retro } from './render.ts';
import { T, sign } from './textures.ts';
import { shotgun, type Tools } from './tools.ts';
import type { Host } from './trouble.ts';
import { clamp, damp, pick, rand, smooth } from './util.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const pan = (p: THREE.Vector3) => clamp(p.x / 3.4, -1, 1);

export interface Arena extends Host {
	tools: Tools;
	throwBit(o: THREE.Object3D, v: THREE.Vector3, left?: number): void;
	/** Slow motion, in seconds. */
	savour(secs: number): void;
}

/** Nobody in particular. */
export const CUSTOMER: Look = {
	height: 1.5, headW: 1.08, headH: 0.97, jaw: 1.2, nose: 1.4, belly: 1, curvy: false, skin: '#e8a184', blush: 1, age: 0.75, hair: 'balding', hairColor: '#8a4a26', browColor: '#6e3517', brow: 1.5,
	eye: '#6f8a4a', stubble: 0.7, mustache: 1.2, beard: 0, shoes: '#8a5a34', voice: 4, guest: true,
};
export const CUSTOMER_NAME = 'The customer';

export const PARTS: Record<Part, { name: string; hp: number }> = {
	armL: { name: 'ARM', hp: 3 }, armR: { name: 'ARM', hp: 3 }, legL: { name: 'LEG', hp: 3 }, legR: { name: 'LEG', hp: 3 }, head: { name: 'HEAD', hp: 5 },
};
const ALL = Object.keys(PARTS) as Part[];
const FRONT = -2.6;

/** Free with something, in 1994. */
export function cap(): THREE.Group {
	const g = new THREE.Group(), blue = retro({ map: T.fabric('#2c55c0') });
	g.add(new THREE.Mesh(loft([{ y: 0.21, rx: 0.121, rz: 0.127, cz: -0.004 }, { y: 0.27, rx: 0.112, rz: 0.118, cz: -0.006 }, { y: 0.315, rx: 0.05, rz: 0.055, cz: -0.006 }], 14), blue));
	g.add(new THREE.Mesh(loft([{ y: 0.208, rx: 0.1, rz: 0.1, cz: 0.1 }, { y: 0.222, rx: 0.098, rz: 0.098, cz: 0.1 }], 12), blue));
	return g;
}

/* ------------------------------------------------------------ returned goods */

const GOODS: (() => THREE.Object3D)[] = [
	() => { const g = new THREE.Group(), m = (w: number, h: number, d: number, c: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), c); o.position.set(x, y, z); g.add(o); }; const steel = retro({ map: T.metal('#c3c9cc') }), dark = retro({ color: '#1b1c20' }), toast = retro({ map: T.bun() }); m(0.34, 0.22, 0.2, steel, 0, 0, 0); for (const z of [-0.045, 0.045]) { m(0.24, 0.01, 0.03, dark, 0, 0.111, z); m(0.18, 0.09, 0.02, toast, 0, 0.14, z); } m(0.02, 0.05, 0.05, dark, 0.18, 0.02, 0); return g; },
	() => { const g = new THREE.Group(), white = retro({ map: T.plastic('#f0efea') }), blue = retro({ map: T.plastic('#3f7fd0') }); g.add(new THREE.Mesh(loft([{ y: -0.14, rx: 0.12, rz: 0.12 }, { y: 0.05, rx: 0.1, rz: 0.1 }, { y: 0.12, rx: 0.05, rz: 0.05 }], 12), white)); const h = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.016, 5, 12), blue); h.position.x = 0.1; g.add(h); const s = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 7), blue); s.position.set(-0.13, 0.02, 0); s.rotation.z = 0.9; g.add(s); return g; },
	() => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.31, 0.04), retro({ map: T.plastic('#1b1c20') }))); const s = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.27), retro({ unlit: true, map: sign(92, 54, (x, w, h) => { const a = ['#e8e8e8', '#e8d23a', '#3ac8d8', '#3ab84a', '#c83ab8', '#d8402a', '#2a40c8']; a.forEach((c, i) => { x.fillStyle = c; x.fillRect(i * w / 7, 0, w / 7 + 1, h); }); x.fillStyle = '#111'; x.fillRect(0, h * 0.62, w, 14); x.fillStyle = '#fff'; x.font = '13px Jersey'; x.textAlign = 'center'; x.fillText('BROKEN', w / 2, h * 0.62 + 11); }) })); s.position.z = 0.021; g.add(s); return g; },
	() => { const g = new THREE.Group(), red = retro({ map: T.plastic('#c22f2a') }), dark = retro({ color: '#1b1c20' }); g.add(new THREE.Mesh(loft([{ y: -0.05, rx: 0.14, rz: 0.14 }, { y: 0, rx: 0.15, rz: 0.15 }, { y: 0.05, rx: 0.13, rz: 0.13 }], 14), red)); const h = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.16), dark); h.position.z = 0.2; g.add(h); return g; },
];

const made: THREE.Object3D[] = [];
/** Built once each. What flies is a copy. */
const goods = () => { const i = Math.floor(rand(GOODS.length)); return (made[i] ??= GOODS[i]()).clone(); };

/** What is left of the shop door. */
let door: { leaf: THREE.Mesh; wood: THREE.Material; stick: THREE.BufferGeometry } | undefined;
const wreckage = () => door ??= { leaf: new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.06, 0.05), retro({ map: T.door('BUTIK', '#cba878', true) })), wood: retro({ map: T.wood('#cba878', 3) }), stick: new THREE.BoxGeometry(0.09, 1, 0.09) };

interface Flying { o: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t: number; time: number; spin: THREE.Vector3 }

type Phase = 'off' | 'quiet' | 'burst' | 'drawer' | 'fight' | 'fall' | 'over';

export class Showdown {
	phase: Phase = 'off';
	hp = {} as Record<Part, number>;
	/** How far the camera leans over the drawer, from 0 to 1, and how far it looks up. */
	lean = 0;
	rise = 0;
	body?: Body;
	private t = 0;
	private step = 0;
	private items: Flying[] = [];
	private arm = 2.6;
	private wind = 0;
	private blocked = 0;
	private talk = 4;
	private slam = 1;
	private unscrew = -1;
	private stride = 0;
	private flash = 0;
	private rain = 0;
	private hurt = 0;
	private done = false;

	constructor(private h: Arena) {
		const gun = shotgun().g;
		gun.rotation.set(0, Math.PI / 2, Math.PI / 2);
		gun.scale.setScalar(0.95);
		gun.position.x = 0.17;
		h.office.drawer.gun.add(gun);
	}

	get active() { return this.phase !== 'off'; }
	/** The drawer has to be dealt with before anything else can be. */
	get reaching() { return this.phase === 'drawer'; }
	get limbs() { return ALL.filter(p => p !== 'head' && this.hp[p] > 0).length; }
	private arms() { return (['armL', 'armR'] as const).filter(p => this.hp[p] > 0); }
	private legs() { return (['legL', 'legR'] as const).filter(p => this.hp[p] > 0); }

	reset() {
		this.body?.dispose();
		this.body = undefined;
		for (const i of this.items) i.o.removeFromParent();
		this.items = [];
		this.phase = 'off';
		this.lean = this.rise = 0;
		const o = this.h.office;
		o.breach(false);
		o.drawer.want = 0;
		o.drawer.gun.visible = true;
		U.uLight.value[9].y = -100;
	}

	start() {
		this.reset();
		this.phase = 'quiet';
		this.t = this.step = 0;
		this.done = false;
		for (const p of ALL) this.hp[p] = PARTS[p].hp;
		this.arm = 2.2; this.wind = 0; this.blocked = 0; this.talk = 3.5; this.unscrew = -1; this.slam = 0.6; this.rain = 0; this.hurt = 0;
		this.h.audio.music.stop();
	}

	private go(p: Phase) { this.phase = p; this.t = 0; }

	private say(when: keyof typeof CUSTOMER_LINES, i?: number) {
		const all = customer(when), l = all[(i ?? Math.floor(Math.random() * all.length)) % all.length], b = this.body;
		if (!b) return;
		const len = this.h.audio.say(l.id, { rate: 0.8, vol: 1.3, pan: pan(b.root.position), channel: 'customer' });
		this.h.hud.bubble(this, CUSTOMER_NAME, l.line.text, () => b.headTop(), Math.max(1.8, len + 0.6), 'boss');
	}

	private receipts(at: THREE.Vector3, n: number, speed = 2) { this.h.cloud.burst(n, { pic: 'paper', p: at, speed, lift: 3, size: 0.13, left: 3, fall: 2.6, drag: 1.4, spin: rand(3, 7), floor: 0.02 }); }

	/* -------------------------------------------------------------- the door */

	private burst() {
		const { h } = this, { leaf, wood, stick } = wreckage(), door = V(-2.65, 1.2, ROOM.back + 0.25);
		h.office.breach(true);
		h.audio.crash(-0.6); h.audio.boom(); h.audio.smash(-0.5);
		h.jolt(1.7);
		h.cloud.burst(34, { pic: 'smoke', p: door, speed: 2.6, lift: 1.4, size: 0.7, grow: 0.8, left: 2.6, color: '#c2b8a6', alpha: 0.9, drag: 1.3 });
		h.cloud.burst(26, { pic: 'chip', p: door, speed: 4, lift: 4, size: 0.07, left: 1.6, color: '#d0ae80', fall: 9, spin: 8, floor: 0.02 });
		leaf.position.copy(door); leaf.rotation.set(0, 0, 0);
		h.view.scene.add(leaf);
		h.throwBit(leaf, V(0.9, 3.2, 5.2), 6);
		for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(stick, wood); m.scale.y = rand(0.4, 1.1); m.position.copy(door).add(V(rand(-0.6, 0.6), rand(-0.6, 0.9), 0)); h.view.scene.add(m); h.throwBit(m, V(rand(-2, 3), rand(1.5, 4), rand(1.5, 4.5)), 5); }

		const b = this.body = new Body(CUSTOMER, CUSTOMER_NAME);
		b.root.scale.set(1.72, 1.5, 1.72);
		b.root.position.set(-2.65, 0, ROOM.back - 0.6);
		b.head.add(cap());
		h.view.scene.add(b.root);
	}

	/* ------------------------------------------------------------ your turn */

	/** Click while leaning over the drawer. Aiming anywhere near it is good enough. */
	reach(ray: THREE.Ray): boolean {
		const d = this.h.office.drawer, spot = d.g.position.clone().add(V(0, 0, d.want ? -0.04 : 0.2)), near = Math.sqrt(ray.distanceSqToSegment(spot.clone().add(V(-0.34, 0, 0)), spot.clone().add(V(0.34, 0, 0))));
		if (near > 0.17) return false;
		if (!d.want) { d.want = 1; this.h.audio.drawer(true); }
		else if (d.open > 0.6) {
			d.gun.visible = false;
			this.h.tools.take('gun');
			this.h.audio.reload();
			this.go('fight');
			this.h.audio.music.start(176, 2);
			this.h.hud.banner('Arms, legs, head. In that order!', 2.6, 'boss');
			this.arm = 1.4;
		}
		return true;
	}
	/** Where to point the arrow. */
	get prompt(): THREE.Vector3 { const d = this.h.office.drawer; return d.g.position.clone().add(V(0, 0.16, d.want ? -0.02 : 0.24)); }

	private aim(ray: THREE.Ray): { item?: Flying; part?: Part; torso?: boolean; at?: THREE.Vector3 } {
		const b = this.body;
		if (!b) return {};
		for (const i of this.items) if (ray.distanceToPoint(i.o.position) < 0.3) return { item: i };
		let best: { part: Part; d: number; at: THREE.Vector3 } | undefined;
		for (const p of ALL) {
			if (this.hp[p] <= 0 || !b.has(p)) continue;
			const j = b.joints(p), r = p === 'head' ? b.headRadius * 1.05 : p.startsWith('arm') ? 0.11 : 0.15;
			for (let k = 0; k < Math.max(1, j.length - 1); k++) {
				const on = V(), d = (j[1] ? Math.sqrt(ray.distanceSqToSegment(j[k], j[k + 1], undefined, on)) : ray.distanceToPoint(on.copy(j[0]))) / r;
				if (d < 1.25 && (!best || d < best.d)) best = { part: p, d, at: on };
			}
		}
		if (best) return best;
		const c = b.chest();
		return ray.distanceToPoint(c) < 0.5 ? { torso: true, at: c } : {};
	}
	over(ray: THREE.Ray) { const a = this.aim(ray); return !!(a.item || a.part); }

	fire(ray: THREE.Ray) {
		const { h } = this, cam = h.view.camera;
		if (!h.tools.shoot()) return;
		h.jolt(0.75);
		const tip = h.tools.tip();
		h.cloud.puff({ pic: 'flash', p: tip.clone().addScaledVector(ray.direction, 0.12), v: V(), left: 0.07, size: 0.42, spin: 0 });
		h.cloud.burst(6, { pic: 'smoke', p: tip, speed: 0.5, lift: 0.6, size: 0.1, grow: 0.4, left: 0.8, color: '#cfcac0', alpha: 0.6 });
		this.flash = 1;
		U.uLight.value[9].set(tip.x, tip.y, tip.z - 0.3, 5);
		const a = this.aim(ray);
		if (a.item) {
			const p = a.item.o.position.clone();
			this.items = this.items.filter(i => i !== a.item);
			h.audio.smash(pan(p));
			this.shatter(a.item.o, p);
			h.earn(80, 'RETURNED!', 'Nice shot', p);
			return;
		}
		const b = this.body;
		if (!b || !a.at) {
			const far = ray.at(7, V());
			h.cloud.burst(5, { pic: 'smoke', p: far, speed: 0.6, size: 0.2, grow: 0.4, left: 0.7, color: '#cfc8b8', alpha: 0.7 });
			h.fumble();
			return;
		}
		h.cloud.burst(7, { pic: 'chip', p: a.at, speed: 2.4, lift: 2, size: 0.035, left: 0.6, color: '#ffe9b0', fall: 7 });
		if (a.torso) { this.receipts(a.at, 4, 1.4); h.audio.thunk(pan(a.at)); h.hud.pop('BOING!', 'Aim for arms, legs or head', a.at, cam, 'meh'); return; }
		let part = a.part!;
		// Two big hands in front of a big face.
		const arms = this.arms();
		if (part === 'head' && arms.length && this.wind <= 0 && this.unscrew < 0) part = pick(arms);
		else if (part === 'head' && this.unscrew >= 0) return;
		this.hp[part]--;
		this.hurt = 0.3;
		b.root.position.z = Math.max(ROOM.back + 0.6, b.root.position.z - 0.12);
		h.audio.clang(pan(a.at)); h.audio.bonk('wood', pan(a.at), 0, 3);
		h.stars(a.at, 5);
		if (part === 'head') b.bonk(0.7);
		if (this.hp[part] > 0) { h.earn(60, pick(['PANG!', 'PLOPP!', 'KLONK!']), `${PARTS[part].name} ${this.hp[part]} more`, a.at); return; }
		if (part !== 'head') return this.pop(part, a.at);
		if (arms.length) {
			// The head comes off. The hands put it back.
			this.unscrew = 0;
			h.audio.pop(0);
			h.hud.pop('IT CAME BACK!', 'Take the arms off first', b.headTop(), cam, 'bad');
			return;
		}
		this.finish();
	}

	private pop(p: Exclude<Part, 'head'>, at: THREE.Vector3) {
		const { h } = this, b = this.body!, o = b.detach(p), s = p.endsWith('L') ? -1 : 1;
		h.audio.pop(pan(at)); h.savour(0.32); h.jolt(0.9);
		this.receipts(at, 16);
		h.throwBit(o, V(s * rand(1.6, 2.6), rand(3, 4.4), rand(0.4, 1.4)), 7);
		h.earn(400, p.startsWith('arm') ? 'ARM OFF!' : 'LEG OFF!', this.limbs ? `${this.limbs} to go` : 'Now the head!', at);
		this.say(p.startsWith('arm') ? 'arm' : 'leg');
		this.talk = 5;
		if (!this.arms().length) this.wind = 0;
	}

	private finish() {
		const { h } = this, b = this.body!, top = b.headTop();
		this.say('head', 0);
		h.hud.unbubble(this);
		const head = b.detach('head');
		h.audio.pop(0); h.audio.fanfare(); h.savour(1.3); h.jolt(1.6);
		this.receipts(top, 40, 3);
		h.stars(top, 16);
		h.throwBit(head, V(-0.5, 4.6, 2.1), 9);
		h.earn(3000, 'HEADS UP!', 'Case closed', top);
		for (const i of this.items) i.o.removeFromParent();
		this.items = [];
		this.rain = 4;
		this.go('fall');
	}

	private shatter(o: THREE.Object3D, p: THREE.Vector3) {
		const { h } = this;
		h.cloud.burst(14, { pic: 'chip', p, speed: 3, lift: 2.4, size: 0.05, left: 0.8, color: '#c3c9cc', fall: 8, spin: 9 });
		h.stars(p, 4);
		for (const c of [...o.children]) h.throwBit(c, V(rand(-2.4, 2.4), rand(0.5, 3), rand(-3, -0.5)), 2.5);
		o.removeFromParent();
	}

	/* ---------------------------------------------------------- every frame */

	/** `them` runs slower while you have coffee. Returns true once, when it is all over. */
	update(dt: number, them: number, real: number): boolean {
		this.flash = Math.max(0, this.flash - real * 9);
		U.uLightCol.value[9].set(1.4, 1.05, 0.6).multiplyScalar(this.flash);
		if (this.phase === 'off') return false;
		const { h } = this;
		this.t += dt;
		this.lean = damp(this.lean, this.phase === 'drawer' ? 1 : 0, 7, real);
		// The closer, the further up you have to look. Unless somebody shot the legs off.
		const close = this.body && this.legs().length ? smooth(clamp((this.body.root.position.z + 5) / 2.2)) : 0;
		this.rise = damp(this.rise, this.phase === 'burst' || this.phase === 'fight' || this.phase === 'fall' ? 1 + close * 0.7 : 0, 4, real);

		if (this.phase === 'quiet') {
			// Something is coming. The mug can feel it.
			const beats = [0.9, 1.65, 2.3, 2.85, 3.3];
			if (this.step < beats.length && this.t > beats[this.step]) { this.step++; h.audio.stomp(0.35 + this.step * 0.13); h.jolt(0.25 + this.step * 0.12); if (this.step === 2) h.hud.banner('16:59. Did you hear that?', 2, 'boss'); }
			if (this.t > 3.8) { this.burst(); this.go('burst'); }
			return false;
		}
		const b = this.body!;
		this.move(them, b);
		if (this.phase === 'burst') {
			if (this.step < 6 && this.t > 0.9) { this.step = 6; this.say('enter', 0); h.hud.banner('A CUSTOMER. A very, very big one.', 2.4, 'boss'); }
			if (this.t > 2.7) { this.go('drawer'); h.hud.banner('OPEN THE DRAWER!', 6, 'boss'); h.audio.say('sys.drawer', { vol: 1, channel: 'sys' }); }
		} else if (this.phase === 'fall') {
			const legs = this.legs().length;
			b.root.rotation.x = -smooth(clamp((this.t - 0.75) / 0.6)) * (legs ? 1.5 : 1.35);
			b.root.rotation.z = this.t < 0.75 ? Math.sin(this.t * 13) * 0.06 : 0;
			if (this.t > 1.35 && !this.done) { this.done = true; h.audio.crash(0); h.jolt(1.5); h.cloud.burst(22, { pic: 'smoke', p: b.root.position.clone().add(V(0, 0.2, -1.2)), speed: 2, lift: 0.8, size: 0.5, grow: 0.8, left: 1.8, color: '#c2b8a6', alpha: 0.8, drag: 1.5 }); }
			if ((this.rain -= dt) > 0 && Math.random() < dt * 26) h.cloud.puff({ pic: 'paper', p: V(rand(-2.4, 2.4), ROOM.h, rand(-5.5, -1.6)), v: V(rand(-0.3, 0.3), -0.5, 0), left: 4, size: 0.13, fall: 0.7, drag: 0.8, spin: rand(2, 6), floor: 0.02 });
			if (this.t > 3) { this.phase = 'over'; return true; }
		}
		if (this.phase !== 'fall' && this.phase !== 'over') this.rage(them, b);
		b.update(dt, h.view.camera);
		return false;
	}

	private move(dt: number, b: Body) {
		const { h } = this, p = b.root.position, legs = this.legs().length, arms = this.arms().length;
		if (this.phase === 'fall' || this.phase === 'over') { b.pose = 'flail'; b.stride = damp(b.stride, 0, 8, dt); return; }
		const at = p.z >= FRONT - 0.02, slow = this.phase === 'drawer' ? 0.55 : 1, speed = (legs === 2 ? 0.5 : legs ? 0.34 : arms ? 0.25 : 0.17) * slow * (p.z < -7.2 ? 2.6 : 1);
		const goal = V(p.z < -6.2 ? -1.6 : 0.12, 0, p.z < -6.2 ? -6.1 : FRONT), d = goal.sub(p).setY(0), len = d.length();
		if (!at && this.hurt <= 0 && this.unscrew < 0) { p.addScaledVector(d, Math.min(1, speed * dt / Math.max(0.01, len))); this.stride += dt * (legs === 2 ? 3.1 : legs ? 4.2 : 3); }
		this.hurt = Math.max(0, this.hurt - dt);
		const yaw = at ? 0 : Math.atan2(d.x, d.z) * 0.8, r = b.root.rotation;
		r.y = damp(r.y, yaw, 4, dt);
		const beat = Math.floor(this.stride / Math.PI), moved = this.stride % Math.PI;
		if (beat !== this.step && !at) { this.step = beat; h.audio.stomp(legs ? 0.75 : 0.4); h.jolt(legs ? 0.32 : 0.15); if (legs) h.cloud.burst(4, { pic: 'smoke', p: p.clone(), speed: 1, lift: 0.2, size: 0.2, grow: 0.4, left: 0.7, color: '#b9b0a0', alpha: 0.5 }); }
		b.phase = this.stride;
		b.stride = damp(b.stride, at || legs < 2 ? 0 : 0.85, 8, dt);
		// Fewer legs, less height.
		const low = legs ? 0 : -1.17, hop = legs === 1 && !at ? Math.sin(moved) * 0.2 : 0;
		p.y = damp(p.y, low + hop, legs ? 22 : 9, dt);
		r.z = damp(r.z, legs === 1 ? (this.hp.legL > 0 ? 0.07 : -0.07) : legs ? 0 : Math.sin(this.stride) * 0.08, 8, dt);
		b.lean = at ? 0.2 : legs ? 0.08 : 0.26;
	}

	private rage(dt: number, b: Body) {
		const { h } = this, p = b.root.position, arms = this.arms(), at = p.z >= FRONT - 0.02, fight = this.phase === 'fight' || this.phase === 'drawer' && this.t > 4;
		b.lookYaw = 0; b.lookPitch = 0.12;
		b.mood = this.hurt > 0 ? 'hurt' : 'idle';
		if ((this.talk -= dt) <= 0 && this.phase === 'fight') { this.talk = rand(5, 7.5); this.say('nag'); }
		b.talking = this.talk > 3.4 && this.hurt <= 0;

		if (this.unscrew >= 0) {
			// Off, round, and back on.
			this.unscrew += dt;
			const k = clamp(this.unscrew / 1.5);
			b.pose = 'hold';
			b.headLift = Math.sin(k * Math.PI) * 0.26;
			b.lookYaw = k * Math.PI * 4;
			if (k >= 1) { this.unscrew = -1; b.headLift = 0; b.lookYaw = 0; b.head.rotation.y = 0; this.hp.head = PARTS.head.hp - 1; h.audio.clang(0); this.say('back', 0); this.talk = 5; }
			return;
		}

		if (arms.length && fight) {
			this.arm -= dt;
			if (this.arm <= 0) { this.wind = 0.85; this.arm = (arms.length === 2 ? 2.3 : 3.4) * rand(0.85, 1.2); this.blocked = 0; h.audio.whoosh(pan(p)); }
		}
		if (this.wind > 0) {
			this.wind -= dt;
			b.pose = 'throw';
			if (this.wind <= 0.12 && !this.blocked) { this.blocked = 1; this.hurl(b, pick(arms)); }
		} else b.pose = !arms.length ? 'walk' : this.phase === 'burst' ? 'rage' : at ? 'rage' : !this.legs().length ? 'crawl' : 'guard';

		if (at) {
			this.slam -= dt;
			if (this.slam <= 0) {
				this.slam = 1.05;
				h.worry(this.limbs ? 8 : 5); h.jolt(0.95); h.audio.stomp(1); h.audio.thunk(0); h.hud.react(1, 0.5);
				h.hud.pop(pick(['DUNK!', 'BRAK!', 'RAMS!']), arms.length ? 'The customer is at your desk!' : 'Headbutt!', V(rand(-0.2, 0.6), 1.1, -1.5), h.view.camera, 'bad');
			}
		}

		for (const i of [...this.items]) {
			i.t += dt / i.time;
			i.o.position.lerpVectors(i.from, i.to, i.t);
			i.o.position.y += Math.sin(i.t * Math.PI) * 0.4;
			i.o.rotation.x += i.spin.x * dt; i.o.rotation.y += i.spin.y * dt; i.o.rotation.z += i.spin.z * dt;
			if (i.t < 1) continue;
			this.items = this.items.filter(k => k !== i);
			h.audio.smash(pan(i.to)); h.jolt(1.2); h.worry(13); h.fumble(); h.hud.react(1, 1);
			h.hud.pop('KRASCH!', 'Shoot them out of the air', i.o.position.clone().add(V(0, 0, -0.5)), h.view.camera, 'bad');
			this.shatter(i.o, i.o.position.clone());
		}
	}

	private hurl(b: Body, from: Part) {
		const o = goods(), hand = b.joints(from)[2];
		o.scale.setScalar(1.15);
		o.position.copy(hand);
		this.h.view.scene.add(o);
		const cam = this.h.view.camera.position;
		this.items.push({ o, from: hand, to: V(cam.x + rand(-0.2, 0.35), cam.y - rand(0, 0.12), cam.z - 0.35), t: 0, time: 1.05 + hand.distanceTo(cam) * 0.075, spin: V(rand(2, 5), rand(2, 5), rand(-3, 3)) });
		this.h.audio.whoosh(pan(hand));
	}
}
