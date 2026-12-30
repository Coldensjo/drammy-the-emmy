// One colleague on a mission: come out, walk over, ask, get drämmad, go home with a headache.
import * as THREE from 'three';
import { Body } from './body.ts';
import type { Office, Spot } from './office.ts';
import type { Line, Person } from './people.ts';
import { clamp, damp, pick } from './util.ts';

export type State = 'enter' | 'walk' | 'desk' | 'stun' | 'leave' | 'launch' | 'gone';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const SLOTS = [-0.98, -0.32, 0.34, 1.0, 1.66];
const SLOT_Z = -1.86;
const SEEDS: Record<string, number> = { kenneth: 5, gunilla: 18, magnus: 31, jessica: 44, svenake: 57, ulf: 70, patrik: 83, birgitta: 96, goran: 109 };

export class Colleague {
	body: Body;
	state: State = 'enter';
	hp: number;
	/** Seconds since the player could first have seen them. This is the reaction clock. */
	seen = 0;
	visible = false;
	/** Seconds in the current state. */
	t = 0;
	/** Left the room hurt, as opposed to content. */
	hurt = false;
	dodges: number;
	line: Line;
	lineId: string;
	/** Friday 16:45. */
	finale = false;
	hits = 0;
	private route: THREE.Vector3[] = [];
	private shove = 0;
	private side = 0;
	private sideLeft = 0;
	private wobble = Math.random() * 6;
	private exiting = false;
	speedUp = 1;

	/** `face` 0 is the person from the staff list, higher numbers are their doubles. */
	constructor(public person: Person, public spot: Spot, public slot: number, scene: THREE.Object3D, public face = 0) {
		if (face) this.person = person = { ...person, look: { ...person.look, ...person.doubles![face - 1] } };
		this.body = new Body(person, (SEEDS[person.id] ?? 1) + face * 1000);
		this.hp = person.hp;
		this.dodges = person.dodge ?? 0;
		const i = Math.floor(Math.random() * person.ask.length);
		this.line = person.ask[i];
		this.lineId = `${person.id}.ask.${i}`;
		this.pos.copy(spot.path[0]);
		this.route = spot.path.slice(1).map(p => p.clone());
		const goal = V(SLOTS[slot], 0, SLOT_Z);
		if (spot.id === 'ceiling') this.route = [V(spot.path[0].x, 1.62 + 1.68 * person.look.height, spot.path[0].z)];
		else if (spot.id === 'desk') this.route = [V(goal.x, 0, SLOT_Z + 0.06)];
		else {
			const mid = this.aisle();
			if (mid) this.route.push(mid);
			this.route.push(goal);
		}
		if (spot.id === 'ceiling') { this.pos.y = 4.75; this.body.pose = 'dangle'; }
		if (spot.id === 'desk') this.pos.set(goal.x, -1.35, SLOT_Z + 0.06);
		this.body.root.rotation.y = spot.id === 'wc' ? Math.PI / 2 : spot.id === 'kitchen' ? -Math.PI / 2 : 0;
		if (spot.id === 'ceiling') this.body.root.rotation.set(0, 0, Math.PI);
		this.basePose();
		scene.add(this.body.root);
	}

	get pos() { return this.body.root.position; }
	get alive() { return this.state === 'enter' || this.state === 'walk' || this.state === 'desk'; }
	get hittable() { return this.visible && this.state !== 'gone' && this.state !== 'launch'; }
	get upsideDown() { return this.spot.id === 'ceiling'; }

	private aisle(): THREE.Vector3 | undefined {
		switch (this.spot.id) {
			case 'hall': return V(-1.2, 0, -5.5);
			case 'wc': return V(-1.25, 0, -5.3);
			case 'kitchen': return V(1.3, 0, -5.2);
			case 'lift': return V(1.3, 0, -5.5);
			default: return undefined;
		}
	}

	private basePose() {
		const id = this.person.id;
		this.body.pose = this.upsideDown ? 'dangle' : id === 'birgitta' && this.body.tray ? 'tray' : id === 'jessica' ? 'phone' : this.finale && this.hits > 0 ? 'rage' : 'walk';
	}

	private go(s: State) { this.state = s; this.t = 0; }

	/** Moves along a straight line. Returns true on arrival. */
	private step(to: THREE.Vector3, speed: number, dt: number, stagger = 0): boolean {
		const d = to.clone().sub(this.pos), flat = Math.hypot(d.x, d.z), len = d.length(), move = Math.min(len, speed * dt);
		if (len > 0.0001) this.pos.addScaledVector(d, move / len);
		if (flat > 0.03) {
			const yaw = Math.atan2(d.x, d.z) + Math.sin(this.wobble * 1.3) * stagger;
			this.turn(yaw, 9, dt);
			const legs = stagger ? 7.5 : lerpStride(speed);
			this.body.phase += move * legs;
			this.body.stride = damp(this.body.stride, stagger ? 0.42 : clamp(0.55 + speed * 0.22, 0.5, 1.25), 10, dt);
		}
		return len - move < 0.02;
	}

	private turn(yaw: number, rate: number, dt: number) {
		const r = this.body.root.rotation;
		if (this.upsideDown) return;
		const diff = Math.atan2(Math.sin(yaw - r.y), Math.cos(yaw - r.y));
		r.y += diff * (1 - Math.exp(-rate * dt));
	}

	/** Knocks them out. The caller keeps score. */
	knock(force: number) {
		this.hits++;
		this.hp--;
		this.body.bonk(force);
		this.body.talking = false;
		this.shove = (this.finale ? 5.5 : 1.5) * force;
		this.go('stun');
		this.body.mood = 'hurt';
		this.body.pose = this.upsideDown ? 'hold' : 'flail';
		this.hurt = true;
	}

	/** Helmet hit: surprised, still coming. */
	clank() {
		this.hp--;
		this.body.clank();
		this.shove = 1.1;
		this.go('stun');
		this.body.mood = 'hurt';
		this.body.pose = 'flail';
	}

	dodge() {
		this.dodges--;
		this.side = this.pos.x > 0.2 ? -1 : 1;
		this.sideLeft = 0.75;
	}

	launch(to: THREE.Vector3) { this.route = [to]; this.go('launch'); this.body.pose = 'flail'; this.body.mood = 'hurt'; }

	/** Heads for the exit, hurt or not. */
	leave() {
		if (this.state === 'leave' || this.state === 'gone') return;
		this.go('leave');
		this.exiting = false;
		const p = this.spot.path;
		if (this.spot.id === 'ceiling') this.route = [V(this.pos.x, 4.75, this.pos.z)];
		else if (this.spot.id === 'desk') this.route = [V(this.pos.x, -1.4, this.pos.z)];
		else {
			const back = p.slice().reverse().map(q => q.clone()), mid = this.aisle();
			if (mid) back.unshift(mid);
			// Skip points that are behind them already.
			while (back.length > 2 && back[0].z > this.pos.z - 0.05 && back[0].y >= 0) back.shift();
			this.route = back;
		}
		this.body.mood = this.hurt ? 'dizzy' : 'idle';
		if (this.hurt) this.body.pose = 'hold'; else this.basePose();
	}

	update(dt: number, cam: THREE.PerspectiveCamera, office: Office, calmDesk: boolean) {
		this.t += dt;
		this.wobble += dt;
		const b = this.body, spot = this.spot;
		if (this.visible && this.alive) this.seen += dt;
		if (this.sideLeft > 0) { const m = Math.min(this.sideLeft, dt * 4.2); this.pos.x = clamp(this.pos.x + this.side * m, -3.6, 3.6); this.sideLeft -= m; b.sway = -this.side * 0.45; }
		else b.sway = this.state === 'leave' && this.hurt ? Math.sin(this.wobble * 2.1) * 0.1 : 0;
		const isDoor = spot.sound !== 'none';
		b.lean = 0;

		switch (this.state) {
			case 'enter':
				if (isDoor) spot.want = 1;
				if (!this.visible) this.visible = isDoor ? spot.open > 0.4 : this.pos.y > -0.62;
				if (isDoor && spot.open < 0.7 && spot.id !== 'ceiling') { b.stride = damp(b.stride, 0, 8, dt); break; }
				if (this.step(this.route[0], spot.id === 'ceiling' ? 2.3 : this.route[0].y !== this.pos.y ? 2.6 : this.person.speed * this.speedUp, dt)) {
					this.route.shift();
					if (!this.route.length) this.arrive(); else this.go('walk');
				}
				break;
			case 'walk':
				if (this.t < 0.5 && isDoor) spot.want = 1;
				b.lean = clamp((this.person.speed * this.speedUp - 1.2) * 0.13, 0, 0.26);
				if (this.step(this.route[0], this.person.speed * this.speedUp, dt)) {
					this.route.shift();
					if (!this.route.length) this.arrive();
				}
				break;
			case 'desk': {
				b.stride = damp(b.stride, 0, 12, dt);
				if (spot.id === 'ceiling') { spot.want = 1; b.root.rotation.z = Math.PI + Math.sin(this.wobble * 1.4) * 0.07; }
				this.turn(Math.atan2(cam.position.x - this.pos.x, cam.position.z - this.pos.z), 8, dt);
				if (!this.upsideDown) {
					b.lean = calmDesk ? 0 : 0.17;
					if (b.pose === 'walk' || b.pose === 'talk') b.pose = b.talking ? 'talk' : 'walk';
				}
				break;
			}
			case 'stun':
				b.stride = damp(b.stride, 0, 12, dt);
				if (this.upsideDown) spot.want = 1;
				else if (spot.id !== 'desk') this.pos.z = Math.max(-8.2, this.pos.z - this.shove * dt);
				this.shove = damp(this.shove, 0, 7, dt);
				b.lean = this.upsideDown ? 0 : -0.26 * clamp(1 - this.t * 2);
				if (this.t > 0.32 && this.hurt && b.pose === 'flail' && !this.finale) b.pose = 'hold';
				break;
			case 'leave': {
				const last = this.route.length === 1, target = this.route[0];
				const vertical = spot.id === 'ceiling' || spot.id === 'desk' || target.y !== this.pos.y;
				if (isDoor && (spot.id === 'ceiling' || this.route.length <= 2 && this.pos.distanceTo(target) < 1.5 || last)) {
					spot.want = 1;
					if (last && spot.open < 0.65 && spot.id !== 'ceiling' && !this.exiting) { b.stride = damp(b.stride, 0, 8, dt); break; }
					if (last) this.exiting = true;
				}
				const speed = this.hurt ? (vertical ? 0.62 : 0.82) : Math.max(1.1, this.person.speed);
				if (this.step(target, speed * (this.hurt ? 1 : this.speedUp), dt, this.hurt ? 0.4 : 0)) {
					this.route.shift();
					if (!this.route.length) { this.go('gone'); this.visible = false; }
				}
				break;
			}
			case 'launch':
				spot.want = 1;
				b.root.rotation.y += dt * 15;
				this.pos.y = Math.abs(Math.sin(this.t * 7)) * 0.35 * clamp(1 - this.t * 0.6);
				{
					const to = this.route[0].clone(); to.y = this.pos.y;
					const d = to.sub(this.pos), l = d.length();
					this.pos.addScaledVector(d, Math.min(1, dt * 6.5 / Math.max(l, 0.01)));
					if (l < 0.08) { this.pos.y = 0; this.go('gone'); }
				}
				break;
		}

		// Eyes on the player whenever there is something to ask.
		if (this.alive && !this.upsideDown) {
			const want = Math.atan2(cam.position.x - this.pos.x, cam.position.z - this.pos.z) - b.root.rotation.y;
			b.lookYaw = clamp(Math.atan2(Math.sin(want), Math.cos(want)), -0.9, 0.9);
			const dist = Math.hypot(cam.position.x - this.pos.x, cam.position.z - this.pos.z);
			b.lookPitch = clamp(Math.atan2(1.62 * this.person.look.height - cam.position.y, dist), -0.4, 0.4);
		} else { b.lookYaw = 0; b.lookPitch = this.upsideDown ? 0.1 : 0; }
		b.update(dt, cam);
	}

	private arrive() { this.go('desk'); this.basePose(); }

	/** Finale only: shake it off and keep coming. */
	resume() { this.go('walk'); this.hurt = false; this.route = [V(SLOTS[this.slot], 0, SLOT_Z)]; this.body.mood = 'idle'; this.basePose(); }

	/** After losing the helmet: pick up where they left off. */
	recover() { this.go(this.route.length ? 'walk' : 'desk'); this.body.mood = 'idle'; this.basePose(); }

	dispose() { this.body.dispose(); }
}

const lerpStride = (speed: number) => Math.PI / clamp(0.52 + speed * 0.14, 0.6, 1.05);

export function freeSlot(taken: Set<number>, spot: Spot, short = false): number {
	if (spot.id === 'desk') return taken.has(3) ? taken.has(4) ? -1 : 4 : 3;
	if (spot.id === 'ceiling') return 9;
	const x = spot.path[spot.path.length - 1].x * 0.35;
	// Short people would vanish behind the monitor on the left.
	const open = SLOTS.map((_, i) => i).filter(i => !taken.has(i) && !(short && i < 2));
	if (!open.length) return -1;
	open.sort((a, b) => Math.abs(SLOTS[a] - x) - Math.abs(SLOTS[b] - x));
	return pick(open.slice(0, 2));
}
