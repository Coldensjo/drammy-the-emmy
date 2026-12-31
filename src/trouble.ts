// Everything that goes wrong without being a colleague: fire, rats and boards that come off.
import * as THREE from 'three';
import type { Audio } from './audio.ts';
import { shadowMat } from './body.ts';
import type { Cloud } from './cloud.ts';
import { loft } from './geo.ts';
import type { Hud } from './hud.ts';
import type { Monitor } from './monitor.ts';
import { ROOM, type Board, type Hearth, type Office } from './office.ts';
import { U, retro, type View } from './render.ts';
import { T } from './textures.ts';
import type { ToolId } from './tools.ts';
import { clamp, damp, lerp, pick, rand } from './util.ts';

/** Seconds between incidents: at the start of the day, and at the end. */
type Span = [number, number];
export interface Plan { rats?: Span; planks?: Span; fire?: Span }
export type Mishap = 'rat' | 'plank' | 'fire';

/** How the game explains them. */
export const MISHAPS: Record<Mishap, { name: string; tip: string; tool: Exclude<ToolId, 'gun'>; use: string }> = {
	rat: { name: 'Rats', tip: 'Grab the rat spray. They eat cables.', tool: 'spray', use: 'Too quick for a hammer. Hold the button and spray them before they reach your desk.' },
	plank: { name: 'Loose planks', tip: 'Grab the hammer and nail them back.', tool: 'hammer', use: 'Hit it until it sits. If it falls, it leaves a hole that rats come out of.' },
	fire: { name: 'Fire', tip: 'Grab the extinguisher. It spreads!', tool: 'foam', use: 'Hold the button and aim low. If the whole room burns, the day is over.' },
};

/** What trouble needs from the game. */
export interface Host {
	view: View; office: Office; audio: Audio; hud: Hud; monitor: Monitor; cloud: Cloud;
	/** Points, combo and coffee for solving something. */
	earn(points: number, word: string, note: string, at: THREE.Vector3): void;
	worry(patience: number): void;
	jolt(force: number): void;
	stars(at: THREE.Vector3, n: number): void;
	spill(coffee: number): void;
	/** Drops the combo, if there is one worth dropping. */
	fumble(): void;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const pan = (p: THREE.Vector3) => clamp(p.x / 3.4, -1, 1);

/* ------------------------------------------------------------------ fire */

class Fire {
	size = 0.12;
	age = 0;
	spread = 7;
	private smoke = 0;
	private crack = 0;
	private seed = rand(100);
	constructor(public hearth: Hearth) { }

	get foot() { return this.hearth.foot(); }
	get top() { const f = this.foot; return f.setY(f.y + this.hearth.h * (0.3 + this.size * 0.5)); }

	update(dt: number, h: Host) {
		this.age += dt;
		const f = this.foot, { w, h: tall } = this.hearth, s = this.size, t = this.age + this.seed;
		// A few flames of different sizes, one behind the other.
		for (let i = 0; i < 5; i++) {
			const k = [1, 0.72, 0.8, 0.5, 0.58][i], x = [0, -0.3, 0.28, -0.12, 0.14][i], grown = clamp(s * 1.5 - i * 0.16);
			if (grown <= 0.05) continue;
			h.cloud.flame(f.clone().add(V(x * w * (0.4 + s * 0.6), 0, [0, 0.06, 0.05, 0.12, 0.13][i])), w * k * (0.35 + grown * 0.65), tall * k * (0.25 + grown * 0.85), t + i * 0.37, i % 2 === 1);
		}
		this.smoke -= dt * (0.6 + s);
		if (this.smoke <= 0) {
			this.smoke = 0.13;
			h.cloud.puff({ pic: 'smoke', p: f.clone().add(V(rand(-0.25, 0.25) * w, tall * (0.3 + s * 0.6), 0)), v: V(rand(-0.12, 0.12), rand(0.5, 0.9), 0.1), left: 2.2, size: 0.22 + s * 0.22, grow: 0.32, color: '#5a544f', alpha: 0.34 + s * 0.3, drag: 0.35 });
			if (Math.random() < 0.6) h.cloud.puff({ pic: 'spark', p: f.clone().add(V(rand(-0.3, 0.3) * w, tall * 0.4 * s, 0.1)), v: V(rand(-0.3, 0.3), rand(0.8, 1.7), rand(0, 0.3)), left: rand(0.5, 1.1), size: 0.022, color: '#ffb03a', fall: -0.3 });
		}
		this.crack -= dt;
		if (this.crack <= 0) { this.crack = rand(0.05, 0.35) / (0.4 + s); h.audio.crackle(pan(f), 0.12 + s * 0.22); }
	}
}

/* ------------------------------------------------------------------ rats */

let fur: THREE.Texture | undefined, bare: THREE.Texture | undefined;

/** Faces +z. About the size of a loaf, because the store sells good crisps. */
export function buildRat() {
	const g = new THREE.Group(), coat = retro({ map: fur ??= T.fabric('#85776b') }), pink = retro({ map: bare ??= T.plastic('#d79a90') }), ink = retro({ color: '#0d0b0c' }), tooth = retro({ color: '#f4eecb' });
	const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); p.add(o); return o; };
	add(loft([{ y: -0.12, rx: 0.012, rz: 0.012 }, { y: -0.1, rx: 0.045, rz: 0.042 }, { y: -0.04, rx: 0.062, rz: 0.058 }, { y: 0.03, rx: 0.052, rz: 0.05 }, { y: 0.085, rx: 0.034, rz: 0.034 }], 10).rotateX(Math.PI / 2), coat, 0, 0.062, 0);
	const head = new THREE.Group();
	head.position.set(0, 0.078, 0.085);
	g.add(head);
	add(loft([{ y: -0.02, rx: 0.028, rz: 0.028 }, { y: 0.015, rx: 0.037, rz: 0.035 }, { y: 0.05, rx: 0.025, rz: 0.024 }, { y: 0.085, rx: 0.01, rz: 0.01 }], 9).rotateX(Math.PI / 2), coat, 0, 0, 0, head);
	add(new THREE.SphereGeometry(0.0105, 6, 5), pink, 0, 0.002, 0.088, head);
	for (const s of [-1, 1]) {
		add(new THREE.SphereGeometry(0.024, 8, 6), pink, s * 0.031, 0.036, -0.004, head).scale.set(1, 1, 0.35);
		add(new THREE.SphereGeometry(0.0085, 6, 5), ink, s * 0.024, 0.014, 0.038, head);
		add(new THREE.BoxGeometry(0.0035, 0.0035, 0.003), retro({ color: '#ffffff', unlit: true }), s * 0.027, 0.018, 0.045, head);
		add(new THREE.BoxGeometry(0.055, 0.0012, 0.0012), tooth, s * 0.03, -0.002, 0.07, head).rotation.y = s * 0.4;
	}
	const teeth = add(new THREE.BoxGeometry(0.011, 0.014, 0.003), tooth, 0, -0.014, 0.076, head);
	const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => { const p = new THREE.Group(); p.position.set(x * 0.036, 0.045, z * 0.055); add(new THREE.BoxGeometry(0.016, 0.046, 0.02), coat, 0, -0.02, 0, p); add(new THREE.BoxGeometry(0.018, 0.008, 0.034), pink, 0, -0.041, 0.008, p); g.add(p); return p; });
	const tail: THREE.Group[] = [];
	let at: THREE.Object3D = g;
	for (let i = 0; i < 6; i++) { const p = new THREE.Group(); p.position.set(0, i ? 0 : 0.05, i ? -0.042 : -0.115); add(new THREE.CylinderGeometry(0.0085 - i * 0.0012, 0.0075 - i * 0.0012, 0.046, 5).rotateX(-Math.PI / 2), pink, 0, 0, -0.021, p); at.add(p); tail.push(p); at = p; }
	const shade = add(new THREE.PlaneGeometry(0.26, 0.4), shadowMat(), 0, 0.006, 0);
	shade.rotation.x = -Math.PI / 2;
	g.scale.setScalar(1.28);
	return { g, coat, head, legs, tail, teeth, shade };
}

/** Where a rat settles down to eat, and how it gets there from the top of the divider. */
const SEATS: { path: THREE.Vector3[]; yaw: number; food: 'cable' | 'coffee' | 'nerves' }[] = [
	{ path: [V(-0.16, 0.945, -1.52), V(-0.34, 1.335, -1.01)], yaw: 0.75, food: 'cable' },
	{ path: [V(0.3, 0.945, -1.52), V(0.31, 0.745, -1.2)], yaw: 0.5, food: 'coffee' },
	{ path: [V(0.52, 0.945, -1.52)], yaw: 1.3, food: 'nerves' },
	{ path: [V(0.86, 0.945, -1.52), V(0.84, 0.745, -1.14)], yaw: -0.7, food: 'nerves' },
];

type RatState = 'run' | 'gnaw' | 'gassed' | 'flee' | 'gone';

class Rat {
	m = buildRat();
	state: RatState = 'run';
	t = 0;
	seen = 0;
	dose = 0;
	private from: THREE.Vector3;
	private k = 0;
	private rest = 0;
	private route: THREE.Vector3[];
	private home: THREE.Vector3[];
	private beat = 0;
	private speed = rand(2.1, 2.7);
	private bored = 0;

	constructor(burrow: THREE.Vector3[], public seat: number, scene: THREE.Object3D, haste: number) {
		this.speed *= haste;
		this.home = burrow;
		const end = burrow[burrow.length - 1], x = SEATS[seat].path[0].x, zig: THREE.Vector3[] = [];
		// Rats do not do straight lines.
		for (let z = Math.min(-4.6, end.z + 1.1); z < -4.4 + 0.01 && zig.length < 3; z += 1.15) zig.push(V(rand(-1.9, 1.9), 0, z));
		this.route = [...burrow.slice(1), ...zig, V(x + rand(-0.4, 0.4), 0, -1.85), ...SEATS[seat].path].map(p => p.clone());
		this.from = burrow[0].clone();
		this.m.g.position.copy(this.from);
		scene.add(this.m.g);
	}

	get pos() { return this.m.g.position; }
	get middle() { return this.pos.clone().add(V(0, 0.09, 0)); }
	/** Still a problem. */
	get alive() { return this.state === 'run' || this.state === 'gnaw'; }

	private advance(dt: number, speed: number): boolean {
		const to = this.route[0];
		if (!to) return true;
		const len = Math.max(0.05, this.from.distanceTo(to)), hop = Math.abs(to.y - this.from.y) > 0.12;
		this.k = Math.min(1, this.k + speed * dt / len);
		this.pos.lerpVectors(this.from, to, this.k);
		if (hop) this.pos.y += Math.sin(this.k * Math.PI) * (to.y > this.from.y ? 0.3 : 0.12);
		const yaw = Math.atan2(to.x - this.from.x, to.z - this.from.z) + (this.state === 'flee' ? Math.sin(this.t * 9) * 0.5 : 0), r = this.m.g.rotation;
		r.y += Math.atan2(Math.sin(yaw - r.y), Math.cos(yaw - r.y)) * (1 - Math.exp(-14 * dt));
		r.x = hop ? (to.y > this.from.y ? -0.8 : 0.7) * Math.cos(this.k * Math.PI) : 0;
		this.beat += dt * speed * 13;
		if (this.k < 1) return false;
		this.from = to; this.route.shift(); this.k = 0;
		r.x = 0;
		// Stop and sniff now and then. This is your chance.
		if (this.state === 'run' && to.y < 0.05 && this.route.length > 2 && Math.random() < 0.5) this.rest = rand(0.2, 0.6);
		return !this.route.length;
	}

	gas(dt: number, h: Host): boolean {
		this.dose += dt;
		if (this.dose < 0.14 || !this.alive) return false;
		this.state = 'gassed'; this.t = 0;
		(this.m.coat.uniforms.uColor.value as THREE.Color).set('#a8d86a');
		h.audio.cough(pan(this.pos));
		return true;
	}

	/** The hammer never gets them. They move over instead. */
	dodge(free: number[]) {
		if (this.state === 'gnaw' && free.length) { this.seat = pick(free); this.go(SEATS[this.seat].path); this.state = 'run'; }
		else if (this.route.length) this.go([this.pos.clone().add(V(rand() < 0.5 ? -0.5 : 0.5, 0, 0.2)).setY(this.route[0].y), ...this.route]);
	}
	private go(route: THREE.Vector3[]) { this.from = this.pos.clone(); this.route = route.map(p => p.clone()); this.k = 0; this.rest = 0; }

	flee() {
		if (this.state === 'flee' || this.state === 'gone') return;
		const out = [...this.home].reverse();
		if (this.pos.y > 0.3 && this.pos.z > -2) out.unshift(V(this.pos.x, 0.945, -1.52), V(this.pos.x, 0, -2.2));
		this.state = 'flee'; this.t = 0;
		this.go(out);
	}

	update(dt: number, h: Host) {
		this.t += dt;
		this.seen += dt;
		const m = this.m, still = this.state === 'gnaw' || this.rest > 0;
		switch (this.state) {
			case 'run':
				if (this.rest > 0) { this.rest -= dt; m.head.rotation.y = Math.sin(this.t * 11) * 0.4; break; }
				if (this.advance(dt, this.speed)) { this.state = 'gnaw'; this.t = 0; this.bored = 0.3; h.audio.squeak(pan(this.pos), 0.2); }
				break;
			case 'gnaw': {
				const r = m.g.rotation, food = SEATS[this.seat].food;
				r.y += (SEATS[this.seat].yaw - r.y) * (1 - Math.exp(-8 * dt));
				m.head.rotation.x = 0.35 + Math.sin(this.t * 17) * 0.12;
				if (food === 'coffee') h.spill(0.05 * dt);
				if ((this.bored -= dt) <= 0) {
					this.bored = rand(1.5, 2.3);
					h.audio.gnaw(pan(this.pos));
					if (food === 'cable') { h.monitor.smack(); h.audio.static(); }
				}
				break;
			}
			case 'gassed':
				m.g.rotation.y += dt * 11 * Math.exp(-this.t * 1.5);
				m.g.rotation.z = Math.sin(this.t * 13) * 0.3;
				if (this.t > 0.95) { m.g.rotation.z = 0; this.flee(); }
				break;
			case 'flee':
				if (this.advance(dt, 3.1)) this.state = 'gone';
				break;
		}
		if (!still) m.head.rotation.set(0, 0, 0);
		m.legs.forEach((l, i) => { l.rotation.x = still || this.state === 'gassed' ? 0 : Math.sin(this.beat + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.75; });
		m.tail.forEach((s, i) => { s.rotation.y = Math.sin(this.t * (still ? 3 : 9) - i * 0.8) * 0.26; s.rotation.x = i ? 0.04 : -0.05; });
		m.shade.visible = this.pos.y < 0.05 || still;
	}

	dispose() {
		this.m.g.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); } });
		this.m.g.removeFromParent();
	}
}

/* ---------------------------------------------------------------- planks */

class Plank {
	state: 'firm' | 'loose' | 'falling' | 'down' = 'firm';
	hits = 0;
	t = 0;
	life = 9;
	private k = 0;
	private side = 1;
	private v = 0;
	constructor(public board: Board) { }

	get root() { return this.board.pivot.getWorldPosition(V()); }
	get tip() { return this.board.pivot.localToWorld(this.board.tip.clone()); }
	/** Where the nail goes. */
	get mark() { return this.root.lerp(this.tip, 0.86); }

	loosen(life: number, hits: number) { this.state = 'loose'; this.t = 0; this.life = life; this.hits = hits; this.side = rand() < 0.5 ? -1 : 1; this.board.crack.visible = true; }

	/** True when it sits. */
	knock() { this.hits--; this.t = Math.max(0, this.t - this.life * 0.3); this.k *= 0.35; if (this.hits <= 0) { this.state = 'firm'; this.board.crack.visible = false; } return this.hits <= 0; }

	reset() { this.state = 'firm'; this.k = this.v = 0; this.board.pivot.rotation.set(0, 0, 0); this.board.pivot.position.y = 0; this.board.crack.visible = false; }

	update(dt: number): 'crash' | undefined {
		const p = this.board.pivot, post = this.board.kind === 'post';
		if (this.state === 'firm') {
			if (this.k > 0 || p.rotation.x || p.rotation.z) { this.k = 0; for (const a of ['x', 'z'] as const) p.rotation[a] = Math.abs(p.rotation[a]) < 0.004 ? 0 : damp(p.rotation[a], 0, 24, dt); }
		} else if (this.state === 'loose') {
			this.t += dt;
			this.k = damp(this.k, 0.3 + 0.7 * (this.t / this.life), 7, dt);
			if (post) { p.rotation.x = damp(p.rotation.x, 0.34 * this.k, 12, dt); p.rotation.z = damp(p.rotation.z, this.side * 0.13 * this.k + Math.sin(this.t * 3.1) * 0.07 * this.k, 12, dt); }
			else p.rotation.z = damp(p.rotation.z, -(0.3 + this.k * 0.95) + Math.sin(this.t * 3.4) * 0.1, 9, dt);
			if (this.t >= this.life) { this.state = 'falling'; this.v = 0; }
		} else if (this.state === 'falling') {
			if (post) {
				this.v += Math.max(0.6, Math.sin(p.rotation.x)) * 7.5 * dt;
				p.rotation.x += this.v * dt;
				if (p.rotation.x >= Math.PI / 2 - 0.02) { p.rotation.x = Math.PI / 2 - 0.02; this.state = 'down'; return 'crash'; }
			} else {
				this.v += 9.8 * dt;
				p.position.y -= this.v * dt;
				p.rotation.z = damp(p.rotation.z, 0, 5, dt);
				if (p.position.y <= -ROOM.h + 0.05) { p.position.y = -ROOM.h + 0.05; p.rotation.z = 0; this.state = 'down'; return 'crash'; }
			}
		}
		return undefined;
	}
}

/* ------------------------------------------------------------ all of it */

export class Trouble {
	fires: Fire[] = [];
	rats: Rat[] = [];
	planks: Plank[];
	/** The whole room is alight. */
	burned = false;
	private plan: Plan = {};
	private next: Record<Mishap, number> = { rat: 0, plank: 0, fire: 0 };
	private met = new Set<Mishap>();
	private beep = 0;
	private ray = new THREE.Ray();
	private near = V();
	private nag = 0;

	constructor(private h: Host) { this.planks = h.office.boards.map(b => new Plank(b)); }

	reset() {
		for (const r of this.rats) r.dispose();
		this.rats = []; this.fires = []; this.burned = false;
		for (const p of this.planks) p.reset();
		this.quiet();
	}
	private quiet() { for (const k of ['fire', 'foam', 'gas'] as const) this.h.audio.loop(k, 0); U.uLight.value[8].y = -100; }

	start(plan: Plan) {
		this.reset();
		this.plan = plan;
		this.met.clear();
		this.next = { rat: rand(8, 12), plank: rand(9, 14), fire: rand(13, 18) };
	}

	/** Changes how often things happen, without starting over. Whatever is new starts soon. */
	replan(plan: Plan) { for (const k of ['rats', 'planks', 'fire'] as const) if (plan[k] && !this.plan[k]) this.next[({ rats: 'rat', planks: 'plank', fire: 'fire' } as const)[k]] = rand(1, 9); this.plan = plan; }

	/** Everything makes way for a very big customer. */
	hush() {
		this.plan = {};
		for (const r of this.rats) if (r.alive) r.flee();
		for (const p of this.planks) if (p.state === 'loose') { p.knock(); p.state = 'firm'; p.board.crack.visible = false; }
		for (const f of this.fires) this.steam(f, 5);
		this.fires = [];
	}

	get heat() { return clamp(this.fires.reduce((s, f) => s + f.size, 0) / 4.5); }
	get full() { return clamp(this.fires.length / this.h.office.hearths.length); }

	/** What is most urgent, and what would help. */
	get needs(): ToolId[] {
		const out: ToolId[] = [];
		if (this.fires.length) out.push('foam');
		if (this.rats.some(r => r.alive)) out.push('spray');
		if (this.planks.some(p => p.state === 'loose')) out.push('hammer');
		if (this.fires.every(f => f.size < 0.3) && this.rats.some(r => r.state === 'gnaw')) out.sort((a, b) => +(b === 'spray') - +(a === 'spray'));
		return out;
	}

	private announce(m: Mishap, text: string) {
		const first = !this.met.has(m);
		this.met.add(m);
		if (first) { this.h.hud.banner(text, 2.8, 'boss'); this.h.audio.say(`sys.${m}`, { vol: 0.95, channel: 'sys' }); }
		return first;
	}

	/* ----------------------------------------------------------- starting */

	ignite(near?: Fire) {
		const free = this.h.office.hearths.filter(k => !this.fires.some(f => f.hearth === k));
		if (!free.length) return;
		const at = near?.foot, hearth = at ? free.sort((a, b) => a.foot().distanceTo(at) - b.foot().distanceTo(at))[0] : pick(free), f = new Fire(hearth);
		this.fires.push(f);
		this.h.audio.whoof(pan(f.foot));
		if (!this.announce('fire', 'FIRE! Grab the extinguisher')) this.h.hud.pop(near ? 'IT SPREADS!' : 'FIRE!', near ? `${this.fires.length} of ${this.h.office.hearths.length} on fire` : 'Extinguisher!', f.top, this.h.view.camera, 'bad');
		return f;
	}

	release(haste = 1) {
		const seats = this.freeSeats();
		if (!seats.length) return;
		const holes = this.planks.filter(p => p.state === 'down').map(p => { const r = p.root, x = clamp(r.x, -3.9, 3.9); return p.board.kind === 'post' ? [V(x, 0.02, Math.max(r.z, ROOM.back + 0.1)), V(x * 0.86, 0, r.z + 0.7)] : [V(p.mark.x, ROOM.h, r.z), V(p.mark.x, 0, r.z + 0.05)]; });
		const rat = new Rat(pick([...this.h.office.burrows, ...holes, ...holes]), pick(seats), this.h.view.scene, haste);
		this.rats.push(rat);
		this.h.audio.squeak(pan(rat.pos), 0.3);
		this.announce('rat', 'RAT! Grab the rat spray');
		return rat;
	}
	private freeSeats() { const taken = this.rats.filter(r => r.alive).map(r => r.seat); return SEATS.map((_, i) => i).filter(i => !taken.includes(i)); }

	loosen(life = 9, hits = 2) {
		const p = pick(this.planks.filter(k => k.state === 'firm'));
		if (!p) return;
		p.loosen(life, hits);
		this.h.audio.creak(pan(p.root));
		this.h.cloud.burst(5, { pic: 'smoke', p: p.mark, speed: 0.4, size: 0.2, grow: 0.3, left: 0.9, color: '#c9c2b2', alpha: 0.6 });
		if (!this.announce('plank', 'LOOSE PLANK! Hammer it back')) this.h.hud.pop('KNAAK!', 'Loose plank', p.mark, this.h.view.camera, 'meh');
		return p;
	}

	/* --------------------------------------------------------------- tools */

	private miss(p: THREE.Vector3) { return this.ray.distanceToPoint(p); }

	/** A hammer swing. Says where it lands, and what to do when it does. */
	strike(ray: THREE.Ray): { at: THREE.Vector3; land: () => void } | undefined {
		this.ray.copy(ray);
		const { h } = this, cam = h.view.camera;
		let best: { p: Plank; at: THREE.Vector3; d: number } | undefined;
		for (const p of this.planks) {
			if (p.state !== 'loose') continue;
			const on = V(), d = Math.sqrt(ray.distanceSqToSegment(p.root, p.tip, undefined, on)) - on.distanceTo(ray.origin) * 0.022;
			if (d < 0.16 && (!best || d < best.d)) best = { p, at: on, d };
		}
		const rat = this.rats.find(r => r.alive && this.miss(r.middle) < 0.16 + r.pos.distanceTo(ray.origin) * 0.022);
		if (rat && (!best || rat.pos.z > best.at.z)) return {
			at: rat.middle, land: () => {
				h.audio.thunk(pan(rat.pos)); h.audio.squeak(pan(rat.pos), 0.25);
				h.hud.pop('TOO QUICK!', 'Use the rat spray', rat.middle, cam, 'meh');
				rat.dodge(this.freeSeats());
			},
		};
		if (!best) {
			const f = this.fires.find(k => Math.sqrt(ray.distanceSqToSegment(k.foot, k.top)) < 0.2 + k.size * 0.16 + k.foot.distanceTo(ray.origin) * 0.02);
			return f && { at: f.top, land: () => {
				f.size = Math.min(1, f.size + 0.06);
				h.audio.whoof(pan(f.foot)); h.cloud.burst(9, { pic: 'spark', p: f.top, speed: 1.6, lift: 2, size: 0.03, left: 0.7, color: '#ffb03a', fall: 3 });
				h.hud.pop('FOOF!', 'Use the extinguisher', f.top, cam, 'meh');
			} };
		}
		const { p, at } = best;
		return {
			at, land: () => {
				if (p.state !== 'loose') return;
				const left = p.hits - 1, late = p.t / p.life, done = p.knock();
				h.audio.nail(pan(at), done ? 3 : 2 - Math.min(2, left)); h.jolt(0.3); h.stars(at, 3);
				h.cloud.burst(6, { pic: 'chip', p: at, speed: 1.4, lift: 1.6, size: 0.03, left: 0.6, color: '#d0ae80', fall: 6 });
				if (done) h.earn(110 + Math.round((1 - late) * 9) * 10, 'NAILED IT!', 'Plank', at); else h.hud.pop('BANG!', left > 1 ? `${left} more` : 'Once more!', at, cam, 'meh');
			},
		};
	}

	/** Foam or gas for one frame. Returns how far it got, so the jet stops there. */
	pour(kind: 'foam' | 'spray', ray: THREE.Ray, dt: number): number {
		this.ray.copy(ray);
		const { h } = this, cam = h.view.camera;
		let reach = kind === 'foam' ? 9 : 7.5;
		this.nag -= dt;
		// Whatever this tool is for goes first, when a rat sits in front of a fire.
		const rats = this.rats.filter(r => r.alive && this.miss(r.middle) <= 0.2 + r.pos.distanceTo(ray.origin) * 0.05);
		let foamed = false;
		for (const f of kind === 'spray' && rats.length ? [] : this.fires) {
			const foot = f.foot, on = V(), d = Math.sqrt(ray.distanceSqToSegment(foot, f.top, undefined, on)), dist = on.distanceTo(ray.origin);
			if (d > 0.24 + f.size * 0.2 + dist * 0.03) continue;
			reach = Math.min(reach, dist);
			if (kind === 'spray') {
				// Aerosol. Read the label.
				f.size = Math.min(1.15, f.size + 0.8 * dt);
				if (Math.random() < dt * 24) h.cloud.puff({ pic: 'spark', p: on, v: V(rand(-1, 1), rand(0.6, 2), rand(0, 1)), left: 0.6, size: 0.05, color: '#ffb03a' });
				if (this.nag <= 0) { this.nag = 1.6; h.audio.whoof(pan(foot)); h.hud.pop('WHOOF!', 'The spray is flammable!', f.top, cam, 'bad'); }
				continue;
			}
			foamed = true;
			f.size -= 1.15 * dt;
			f.spread = Math.max(f.spread, 4);
			if (Math.random() < dt * 30) h.cloud.puff({ pic: 'smoke', p: on.add(V(rand(-0.2, 0.2), rand(0, 0.3), 0.1)), v: V(rand(-0.2, 0.2), rand(0.6, 1.2), 0), left: 0.9, size: 0.2, grow: 0.5, color: '#f2f5f7', alpha: 0.7 });
			if (f.size <= 0) {
				this.fires = this.fires.filter(k => k !== f);
				this.steam(f, 16);
				h.earn(140 + Math.round(clamp(1 - f.age / 14) * 12) * 10, 'PUT OUT!', this.fires.length ? `${this.fires.length} to go` : 'Fire', f.top);
			}
		}
		for (const r of foamed ? [] : rats) {
			reach = Math.min(reach, r.pos.distanceTo(ray.origin));
			if (kind === 'foam') { if (this.nag <= 0) { this.nag = 1.6; h.hud.pop('A CLEAN RAT', 'Use the rat spray', r.middle, cam, 'meh'); } continue; }
			const quick = r.seen;
			if (r.gas(dt, h)) h.earn(120 + Math.round(clamp(1 - quick / 7) * 10) * 10, pick(['PSSST!', 'BLÄÄ!', 'HOST HOST!']), 'Rat', r.middle);
		}
		return reach;
	}

	private steam(f: Fire, n: number) {
		const p = f.foot;
		this.h.audio.hiss(3200, 700, 0.7, 0.6, 0.4, 'bandpass', 0, pan(p));
		for (let i = 0; i < n; i++) {
			this.h.cloud.puff({ pic: 'foam', p: p.clone().add(V(rand(-0.45, 0.45) * f.hearth.w, rand(0, 0.16), rand(0.02, 0.16))), v: V(), left: rand(2.4, 4.6), size: rand(0.14, 0.3) });
			if (i % 2) this.h.cloud.puff({ pic: 'smoke', p: p.clone().add(V(rand(-0.3, 0.3), 0.2, 0.1)), v: V(rand(-0.2, 0.2), rand(0.5, 1.1), 0), left: 1.6, size: 0.3, grow: 0.5, color: '#eceff0', alpha: 0.6 });
		}
	}

	/** Under the pointer, for the cursor. */
	over(ray: THREE.Ray, held: ToolId): boolean {
		this.ray.copy(ray);
		if (held === 'foam') return this.fires.some(f => Math.sqrt(ray.distanceSqToSegment(f.foot, f.top)) < 0.24 + f.size * 0.2 + f.foot.distanceTo(ray.origin) * 0.03);
		if (held === 'spray') return this.rats.some(r => r.alive && this.miss(r.middle) < 0.2 + r.pos.distanceTo(ray.origin) * 0.05);
		return this.planks.some(p => p.state === 'loose' && Math.sqrt(ray.distanceSqToSegment(p.root, p.tip)) < 0.16 + p.root.distanceTo(ray.origin) * 0.022);
	}

	/* ---------------------------------------------------------- every frame */

	/** `them` runs slower while you have coffee. `k` is how far the day has come, `on` is false once it is over. */
	update(dt: number, them: number, k: number, on: boolean) {
		const { h, plan } = this;
		if (on) {
			for (const [key, m] of [['rats', 'rat'], ['planks', 'plank'], ['fire', 'fire']] as const) {
				const every = plan[key];
				if (!every || (this.next[m] -= them) > 0) continue;
				this.next[m] = lerp(every[0], every[1], k) * rand(0.75, 1.25);
				if (m === 'rat') { if (this.rats.filter(r => r.alive).length < 2 + Math.floor(k * 2.5)) { this.release(1 + k * 0.25); if (k > 0.55 && Math.random() < 0.4) this.release(1.1 + k * 0.2); } }
				else if (m === 'plank') { if (this.planks.filter(p => p.state === 'loose').length < 2) this.loosen(lerp(9.5, 7, k), k > 0.6 ? 3 : 2); }
				else if (this.fires.length < 3) this.ignite();
			}
			let drain = 0;
			for (const f of [...this.fires]) {
				f.size = f.size > 1 ? Math.max(1, f.size - 0.12 * them) : Math.min(1, f.size + 0.075 * them);
				if (f.size > 0.8 && (f.spread -= them) <= 0) { f.spread = 7; this.ignite(f); }
				drain += f.size * 1.05;
			}
			for (const r of this.rats) if (r.state === 'gnaw') drain += 2.3;
			if (drain) h.worry(drain * them);
			this.burned = this.fires.length >= h.office.hearths.length && this.fires.every(f => f.size > 0.35);
		}
		if (this.fires.length && (this.beep -= dt) <= 0) { this.beep = 2.6; h.audio.alarm(); }

		for (const f of this.fires) f.update(dt, h);
		h.audio.loop('fire', this.fires.length ? 0.1 + this.heat * 0.5 : 0);
		// The two biggest fires share one light. It breathes slowly: no strobing.
		const big = [...this.fires].sort((a, b) => b.size - a.size)[0], l = U.uLight.value[8];
		if (big) { const p = big.top; l.set(p.x, p.y + 0.2, p.z + 0.5, 3.4 + this.heat * 3); const g = (0.35 + big.size * 0.75) * (0.88 + Math.sin(big.age * 5.1) * 0.07 + Math.sin(big.age * 3.3) * 0.05); U.uLightCol.value[8].set(1.15, 0.52, 0.16).multiplyScalar(g); } else l.y = -100;

		for (const r of this.rats) { r.update(r.alive ? them : dt, h); if (r.state === 'gone') r.dispose(); }
		this.rats = this.rats.filter(r => r.state !== 'gone');

		for (const p of this.planks) {
			if (p.update(p.state === 'loose' ? (on ? them : 0) : dt) !== 'crash') continue;
			const at = p.root.lerp(p.tip, 0.7);
			h.audio.crash(pan(at)); h.jolt(1);
			h.cloud.burst(18, { pic: 'smoke', p: at, speed: 1.6, lift: 0.7, size: 0.35, grow: 0.7, left: 1.5, color: '#b9b0a0', alpha: 0.7, drag: 1.5 });
			if (!on) continue;
			h.worry(9); h.fumble();
			h.hud.react(1, 1);
			h.hud.pop('TIMBER!', 'Now there is a hole', p.root.lerp(p.tip, 0.5).setY(1.2), h.view.camera, 'bad');
		}
	}
}
