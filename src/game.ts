// The rules: who comes when, what a hit is worth, and how patience runs out.
import * as THREE from 'three';
import { yelp, type Audio } from './audio.ts';
import { Colleague, freeSlot } from './colleague.ts';
import { EMAILS, FOLLOW_UPS, REPLY_BAD, REPLY_GOOD, address, type Email } from './emails.ts';
import type { Cloud } from './cloud.ts';
import { Hammer } from './hammer.ts';
import type { Hud } from './hud.ts';
import type { Monitor } from './monitor.ts';
import { ROOM, type Office, type SpotId } from './office.ts';
import type { Look } from './looks.ts';
import { ACTS, BOSSES, BOSS_LINES, STAFF, bossVoice, moans, pains, scenes, type Act, type Person } from './people.ts';
import { retro, type View } from './render.ts';
import { Showdown, type Arena } from './showdown.ts';
import type { Grade } from './storage.ts';
import { painted } from './textures.ts';
import { starShape } from './geo.ts';
import type { Tools } from './tools.ts';
import { Trouble, type Mishap, type Plan } from './trouble.ts';
import { clamp, lerp, pick, rand, shuffle, weighted } from './util.ts';

export interface Day {
	name: string; sv: string; memo: string;
	secs: number;
	every: [number, number];
	max: number;
	/** What people get up to, and how often. */
	acts: Partial<Record<Act, number>>;
	/** Chance that someone with a question is in a hurry. */
	brisk: number;
	spots: SpotId[];
	mailEvery: number;
	quota: number;
	drain: number;
	phone: boolean;
	/** What else goes wrong, and how often. */
	plan: Plan;
	news: (Act | Mishap)[];
}

const DOORS: SpotId[] = ['shop', 'fika', 'wc'];
const BOXES: SpotId[] = ['counter', 'pallet'];
export const DAYS: Day[] = [
	{
		name: 'Monday', sv: 'Måndag', secs: 75, every: [4.2, 2.5], max: 3, acts: { walk: 9 }, brisk: 0, spots: DOORS, mailEvery: 13, quota: 4, drain: 3.4, phone: false, plan: {},
		memo: 'Answer your email with 1, 2 and 3. Colleagues will come in from the shop with questions. Click them on the head.',
		news: ['walk'],
	},
	{
		name: 'Tuesday', sv: 'Tisdag', secs: 85, every: [3.6, 2.3], max: 4, acts: { walk: 9.8, desk: 2.2, buns: 1.6 }, brisk: 0.28, spots: [...DOORS, ...BOXES], mailEvery: 12.5, quota: 5, drain: 3.8, phone: true, plan: { rats: [19, 10] },
		memo: 'Big delivery today, and something came with it. Pest control left a can on your desk. Look behind the boxes.',
		news: ['rat', 'desk', 'buns'],
	},
	{
		name: 'Wednesday', sv: 'Onsdag', secs: 95, every: [4, 2.7], max: 4, acts: { walk: 7.7, desk: 1.3, box: 3, roof: 3, buns: 1.5 }, brisk: 0.24, spots: [...DOORS, ...BOXES, 'fridge'], mailEvery: 12.5, quota: 6, drain: 3.5, phone: true, plan: { rats: [32, 20], planks: [21, 12] },
		memo: 'The builders used two nails per plank. You have a hammer. Also, somebody has worked out what cardboard is good for.',
		news: ['plank', 'box', 'roof'],
	},
	{
		name: 'Thursday', sv: 'Torsdag', secs: 100, every: [4.1, 2.8], max: 4, acts: { walk: 6.7, desk: 1.3, box: 2, roof: 2, run: 4, buns: 1.4, boss: 1.6 }, brisk: 0.26, spots: [...DOORS, ...BOXES, 'fridge', 'stock'], mailEvery: 12.5, quota: 6, drain: 3.2, phone: true, plan: { rats: [39, 28], planks: [37, 26], fire: [28, 16] },
		memo: 'Campaign day. The returned toasters smell of smoke. Nerko and Tuka are walking the floor: do not hit anyone while they look.',
		news: ['fire', 'run', 'boss'],
	},
	{
		name: 'Friday', sv: 'Fredag', secs: 105, every: [4.6, 3.1], max: 4, acts: { walk: 5.6, desk: 1.4, box: 2, roof: 2, run: 3, duck: 3.4, buns: 1.4, boss: 1.2 }, brisk: 0.3, spots: [...DOORS, ...BOXES, 'fridge', 'stock'], mailEvery: 12.5, quota: 6, drain: 3.05, phone: true, plan: { rats: [36, 24], planks: [35, 24], fire: [35, 23] },
		memo: 'Almost weekend. Everything that can go wrong will. Nerko and Tuka want a word at 16:45. And whatever happens, do not open the drawer.',
		news: ['duck'],
	},
];

const OVERTIME: Day = {
	name: 'Overtime', sv: 'Övertid', secs: Infinity, every: [3.5, 1.15], max: 7, acts: {}, brisk: 0.3, spots: [...DOORS, ...BOXES, 'fridge', 'stock'], mailEvery: 12, quota: 0, drain: 4, phone: true, plan: {}, memo: '', news: [],
};
/** Overtime: the first very big customer, and how long until the next. */
const VISIT = 120, AGAIN = 150;

export interface Report {
	day: number; overtime: boolean; won: boolean; score: number; hits: number; swings: number; avg: number; best: number;
	maxCombo: number; mails: number; quota: number; complaints: number; patience: number; grade: Grade; missed: number; finale: boolean;
	rats: number; planks: number; fires: number; customers: number;
	/** What ended it, when it was not the clock. */
	cause: 'nerves' | 'fire' | 'customer';
}

export interface OpenMail { mail: Email; answers: { text: string; good: boolean }[]; since: number }

interface Bit { m: THREE.Object3D; v: THREE.Vector3; spin: THREE.Vector3; left: number; bounce: boolean }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const shown = (o: THREE.Object3D | null): boolean => !o || o.visible && shown(o.parent);
const FINALE_HP = 6;

export class Game implements Arena {
	people: Colleague[] = [];
	running = false;
	over = false;
	day: Day = DAYS[0];
	dayIndex = 0;
	overtime = false;
	score = 0;
	combo = 0;
	patience = 100;
	coffee = 0;
	coffeeLeft = 0;
	inbox: OpenMail[] = [];
	feedback = { text: '', good: true, left: 0 };
	time = 0;
	/** The boss who is looking right now, if any. */
	watcher?: Colleague;
	/** Friday 16:45: both bosses, until they give up. */
	bosses: Colleague[] = [];
	inFinale = false;
	stats = { hits: 0, timed: 0, swings: 0, reaction: 0, best: 99, maxCombo: 0, mails: 0, complaints: 0, missed: 0, landed: 0, rats: 0, planks: 0, fires: 0, customers: 0 };
	shake = 0;
	trouble: Trouble;
	showdown: Showdown;
	private visit = VISIT;
	private wrongTool = 0;
	private freeze = 0;
	private slowmo = 0;
	private nextSpawn = 2;
	private nextMail = 3;
	private mailPool: Email[] = [];
	private followUps: Email[] = [];
	/** Everyone gets a turn before anyone gets two. */
	private queue: Person[] = [];
	private second?: { person: Person; left: number };
	private lastSpecial: Record<string, number> = {};
	private phoneAt = 20;
	private phoneLeft = 0;
	private ringT = 0;
	private bits: Bit[] = [];
	private dents: THREE.Mesh[] = [];
	private endT = 0;
	private spawned = 0;
	private lowWarn = 0;
	private fullWarn = 0;
	private lastTick = 0;
	private starGeo = starShape();
	private starMat = retro({ color: '#ffe23a', unlit: true, side: THREE.DoubleSide });
	private puffMat = retro({ color: '#e8e2d0', unlit: true, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
	private dentGeo = new THREE.PlaneGeometry(0.17, 0.17);
	private dentMat = retro({
		map: painted(32, 32, x => {
			const g = x.createRadialGradient(16, 16, 2, 16, 16, 14);
			g.addColorStop(0, 'rgba(30,24,18,.85)'); g.addColorStop(0.6, 'rgba(60,50,38,.6)'); g.addColorStop(0.85, 'rgba(255,250,230,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
			x.fillStyle = g; x.fillRect(0, 0, 32, 32);
			x.strokeStyle = 'rgba(30,24,18,.7)'; x.beginPath(); x.moveTo(16, 16); x.lineTo(3, 6); x.moveTo(16, 16); x.lineTo(29, 9); x.moveTo(16, 16); x.lineTo(20, 31); x.stroke();
		}), transparent: true,
	});
	private ray = new THREE.Raycaster();
	onEnd: (r: Report) => void = () => { };

	constructor(readonly view: View, readonly office: Office, private hammer: Hammer, readonly audio: Audio, readonly hud: Hud, readonly monitor: Monitor, readonly cloud: Cloud, readonly tools: Tools, private opt: { shake: boolean }, private lookOf: (id: string) => Look) {
		this.trouble = new Trouble(this);
		this.showdown = new Showdown(this);
	}

	/* ------------------------------------------------------------ lifecycle */

	reset() {
		for (const p of this.people) { this.hud.unbubble(p); p.dispose(); }
		this.people = [];
		for (const b of this.bits) this.sweep(b);
		this.bits = [];
		for (const d of this.dents) d.removeFromParent();
		this.dents = [];
		this.inbox = [];
		this.bosses = [];
		this.second = undefined;
		this.inFinale = false;
		this.trouble.reset();
		this.showdown.reset();
		this.tools.reset();
		this.cloud.clear();
		this.office.phoneRinging = false;
		this.running = false;
		this.over = false;
		this.watcher = undefined;
	}

	start(dayIndex: number, overtime = false) {
		this.reset();
		this.overtime = overtime;
		this.dayIndex = dayIndex;
		this.day = overtime ? OVERTIME : DAYS[dayIndex];
		this.score = 0; this.combo = 0; this.patience = 100; this.coffee = 0; this.coffeeLeft = 0; this.time = 0;
		this.stats = { hits: 0, timed: 0, swings: 0, reaction: 0, best: 99, maxCombo: 0, mails: 0, complaints: 0, missed: 0, landed: 0, rats: 0, planks: 0, fires: 0, customers: 0 };
		this.visit = VISIT;
		this.trouble.start(this.day.plan);
		this.nextSpawn = 1.6; this.nextMail = 4; this.phoneAt = rand(18, 30); this.phoneLeft = 0;
		this.mailPool = shuffle([...EMAILS]);
		this.followUps = [];
		this.lastSpecial = { buns: -8, boss: -14 };
		this.queue = [];
		this.feedback.left = 0;
		this.endT = 0; this.spawned = 0; this.freeze = 0; this.slowmo = 0; this.lastTick = 0;
		this.hud.clear();
		this.hud.resetScore();
		this.running = true;
	}

	get watched() { return !!this.watcher; }
	get progress() { return this.overtime ? clamp(this.time / 210) : clamp(this.time / this.day.secs); }
	/** Overtime never stops getting worse. */
	private get late() { return this.overtime ? 1 + Math.max(0, this.time - 210) / 260 : 1; }
	get mult() { return Math.min(4, 1 + Math.floor(this.combo / 4) * 0.5); }
	get hour() {
		if (this.overtime) return 17 + this.time / 40;
		const end = this.dayIndex === 4 ? 16.75 : 17;
		return 8 + this.progress * (end - 8);
	}
	get clock() {
		if (this.showdown.active && !this.overtime) return this.showdown.phase === 'over' ? '17:00' : '16:59';
		const m = Math.floor((this.hour % 24) * 60);
		return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
	}

	private pan(p: THREE.Vector3) { return clamp(p.x / 3.4, -1, 1); }

	/* -------------------------------------------------------------- spawning */

	private roster(): Partial<Record<Act, number>> {
		if (!this.overtime) return this.day.acts;
		const t = this.time, w: Partial<Record<Act, number>> = { walk: 8 };
		if (t > 15) w.desk = 1.8;
		if (t > 25) w.buns = 1.3;
		if (t > 35) w.box = 2.5;
		if (t > 48) w.roof = 2.5;
		if (t > 62) w.run = 3.5;
		if (t > 75) w.boss = 1.3;
		if (t > 90) w.duck = 3;
		return w;
	}

	/** Nobody meets themselves in the back room. */
	private present(p: Person) { return this.people.some(c => c.person === p && c.state !== 'gone'); }
	private nextPerson(): Person | undefined {
		if (!this.queue.some(p => !this.present(p))) this.queue.push(...shuffle(STAFF.filter(p => !this.queue.includes(p))));
		const i = this.queue.findIndex(p => !this.present(p));
		return i < 0 ? undefined : this.queue.splice(i, 1)[0];
	}

	private enter(person: Person, act: Act, at: SpotId, slot: number, finale = false): Colleague {
		const spot = this.office.spots[at], c = new Colleague(person, this.lookOf(person.id), act, spot, slot, this.view.scene, finale), pan = this.pan(c.pos);
		this.people.push(c);
		if (spot.sound === 'door') this.audio.door(pan, true);
		else if (spot.sound === 'lift') this.audio.lift(pan);
		else if (spot.sound === 'locker') this.audio.locker(pan);
		else if (spot.sound === 'tile') this.audio.tile(pan);
		else this.audio.popup(pan);
		return c;
	}

	private taken() { return new Set(this.people.filter(p => p.alive || p.state === 'stun').map(p => p.slot)); }

	private spawn() {
		const roster = { ...this.roster() }, on = (act: Act) => this.people.some(p => p.act === act && p.state !== 'gone');
		if (on('buns') || this.time - (this.lastSpecial.buns ?? 0) < 17) delete roster.buns;
		if (on('boss') || this.time - (this.lastSpecial.boss ?? 0) < 24 || this.progress > 0.88 && !this.overtime) delete roster.boss;
		const busy = (s: SpotId) => this.people.some(p => p.spot.id === s && (p.state === 'enter' || s === 'desk' || s === 'ceiling'));
		if (busy('ceiling')) delete roster.roof;
		if (busy('desk')) delete roster.desk;
		if (!Object.keys(roster).length) return false;
		const act = weighted(roster) as Act;
		let options: SpotId[] = this.day.spots.filter(s => !busy(s));
		if (act === 'roof') options = ['ceiling'];
		else if (act === 'desk') options = ['desk'];
		else if (act === 'boss') options = [busy('stock') ? 'shop' : 'stock'];
		else if (act === 'buns') options = ['fika'];
		if (this.spawned === 0 && !this.overtime) options = ['shop'];
		if (!options.length) return false;
		const at = pick(options), slot = freeSlot(this.taken(), this.office.spots[at]);
		if (slot < 0) return false;
		const person = act === 'boss' ? pick(BOSSES) : this.nextPerson();
		if (!person) return false;
		const c = this.enter(person, act, at, slot);
		if (act === 'walk' && Math.random() < this.day.brisk) c.speed *= 1.7;
		c.speedUp = lerp(1, 1.36, this.progress) * Math.min(1.35, this.late);
		// They do notice, sometimes.
		if (act === 'walk') { const sight = this.trouble.fires.length ? 'fire' : this.trouble.rats.some(r => r.alive) ? 'rat' : undefined; if (sight && Math.random() < 0.4) c.line = pick(scenes(sight, c.look.voice)); }
		this.lastSpecial[act] = this.time;
		this.spawned++;
		return true;
	}

	private startFinale() {
		for (const p of this.people) if (p.alive) { p.leave(); this.hud.unbubble(p); }
		// If one of them happens to be here already, they are on their way out.
		for (const p of this.people.filter(p => p.act === 'boss')) { this.hud.unbubble(p); p.dispose(); }
		this.people = this.people.filter(p => p.act !== 'boss');
		const [first, second] = shuffle([...BOSSES]);
		this.inFinale = true;
		this.watcher = undefined;
		// Nothing new breaks from here on. What is broken already stays broken.
		this.trouble.replan({});
		this.enterBoss(first, 'stock', 3);
		this.second = { person: second, left: 2.6 };
		// Second wind: nobody should reach the last fight with nothing left.
		this.patience = Math.min(100, this.patience + 25);
		this.audio.music.start(168, 2);
		this.hud.banner(`16:45. ${BOSSES.map(b => b.name).join(' and ')} want your weekend. HIT THEM!`, 4, 'boss');
		this.nextSpawn = 7;
	}

	private enterBoss(p: Person, at: SpotId, slot: number) {
		const c = this.enter(p, 'boss', at, slot, true);
		c.hp = FINALE_HP;
		c.speed = 1.05;
		this.bosses.push(c);
		this.bossLines.set(c, this.bosses.length - 1);
		setTimeout(() => this.bosses.includes(c) && c.alive && this.finaleLine(c, 0), 1300);
	}
	private bossLines = new WeakMap<Colleague, number>();

	/** `i` counts 0, 1, 2 for each boss. */
	private finaleLine(c: Colleague, i: number) {
		const n = Math.min(2, i) * 2 + (this.bossLines.get(c) ?? 0);
		this.audio.say(`b${bossVoice(c.look.voice)}.finale.${n}`, { channel: `ask${c.slot}`, vol: 1.1, pan: this.pan(c.pos) });
		this.talk(c, BOSS_LINES.finale[n].text, 2.6, 'boss');
	}

	/* --------------------------------------------------------------- email */

	private deliver() {
		const follow = this.followUps.length && Math.random() < 0.6 ? this.followUps.shift() : undefined;
		if (!this.mailPool.length) this.mailPool = shuffle([...EMAILS]);
		const mail = follow ?? address(this.mailPool.pop()!);
		const answers = shuffle([{ text: mail.good, good: true }, ...mail.bad.map(text => ({ text, good: false }))]);
		this.inbox.push({ mail, answers, since: this.inbox.length ? -1 : this.time });
		this.audio.mail();
		if (this.stats.mails === 0 && this.inbox.length === 1 && Math.random() < 0.7) this.audio.say('sys.mail', { vol: 0.55, delay: 0.35, channel: 'sys' });
	}

	reply(i: number) {
		const m = this.inbox[0];
		if (!this.running || !m || this.feedback.left > 0 || !m.answers[i]) return;
		this.inbox.shift();
		if (this.inbox[0]) this.inbox[0].since = this.time + 0.9;
		this.audio.key();
		const good = m.answers[i].good, quick = this.time - m.since < 5;
		if (good) {
			const pts = (150 + (quick ? 75 : 0)) * (this.watched ? 2 : 1);
			this.score += pts;
			this.stats.mails++;
			this.patience = Math.min(100, this.patience + 6);
			this.addCoffee(0.12);
			this.feedback = { text: `${pick(REPLY_GOOD)}  +${pts}`, good, left: 0.9 };
			this.audio.good();
			this.hud.react(2, 0.7);
		} else {
			this.score = Math.max(0, this.score - 50);
			this.patience -= 5;
			this.feedback = { text: `${pick(REPLY_BAD).replace('{boss}', pick(BOSSES).name)}  -50`, good, left: 1.2 };
			this.audio.bad();
			this.hud.react(1, 0.7);
		}
	}

	/* --------------------------------------------------------------- coffee */

	private addCoffee(k: number) {
		const was = this.coffee;
		this.coffee = clamp(this.coffee + k);
		if (was < 1 && this.coffee >= 1) { this.audio.tone(988, 1319, 0.18, 0.12, 'triangle'); this.hud.banner('Coffee is ready: press SPACE', 1.8, 'coffee'); }
	}

	drinkCoffee() {
		if (!this.running || this.coffee < 1 || this.coffeeLeft > 0) return;
		this.coffee = 0;
		this.coffeeLeft = 6;
		this.patience = Math.min(100, this.patience + 12);
		this.audio.sip();
		this.audio.say('sys.coffee', { vol: 0.8, channel: 'sys' });
		this.hud.banner('KAFFE! Everyone else slows down', 1.6, 'coffee');
	}

	/* --------------------------------------------------------------- hammer */

	private rayPoint(p: THREE.Vector3) { return this.ray.ray.distanceToPoint(p); }

	/** Whom would a swing at this spot hit? */
	targetAt(ndc: THREE.Vector2): { who: Colleague; head: boolean } | undefined {
		this.ray.setFromCamera(ndc, this.view.camera);
		let best: { who: Colleague; head: boolean; score: number } | undefined;
		const o = this.ray.ray.origin;
		for (const who of this.people) {
			if (!who.hittable) continue;
			const h = who.body.headCenter(), dist = h.distanceTo(o), slack = 0.045 + dist * 0.02;
			const dh = this.rayPoint(h), head = dh < who.body.headRadius + slack;
			const c = who.body.chest(), low = who.body.chest().lerp(h, -0.7);
			const body = this.rayPoint(c) < 0.27 + slack * 0.6 || this.rayPoint(low) < 0.24 + slack * 0.5;
			if (!head && !body) continue;
			// Live ones first, then nearest.
			const score = dist + (who.alive ? 0 : 50) + (who.friendly ? 0.4 : 0) + (head ? 0 : 0.5);
			if (!best || score < best.score) best = { who, head, score };
		}
		return best;
	}

	/** Click or touch in the room: pick something up, open something, or use what you are holding. */
	press(ndc: THREE.Vector2) {
		if (!this.running) return;
		this.ray.setFromCamera(ndc, this.view.camera);
		const ray = this.ray.ray, s = this.showdown;
		if (s.active) { if (s.reaching) { if (!s.reach(ray)) this.audio.thunk(ndc.x); } else if (this.tools.held === 'gun') s.fire(ray); return; }
		const id = this.tools.at(ray);
		if (id && !this.inTheWay(ndc, ray)) { this.tools.take(id); return; }
		if (this.tools.held === 'hammer') this.swing(ndc); else this.tools.press();
	}

	/** A head to hit, or a rat to spray, right where a tool is. That comes first. Fires are bigger than the tools in front of them, so they wait. */
	private inTheWay(ndc: THREE.Vector2, ray: THREE.Ray) {
		if (this.tools.held !== 'hammer') return this.tools.held === 'spray' && this.trouble.over(ray, 'spray');
		const t = this.targetAt(ndc);
		return !!t && t.head && t.who.alive && !t.who.friendly && !(this.watched && !this.inFinale);
	}

	/** What the pointer is over, for the cursor. */
	under(ndc: THREE.Vector2): 'tool' | 'hot' | 'no' | 'aim' {
		this.ray.setFromCamera(ndc, this.view.camera);
		const ray = this.ray.ray, s = this.showdown, held = this.tools.held;
		if (s.active) return s.reaching ? 'tool' : held === 'gun' && s.over(ray) ? 'hot' : 'aim';
		if (this.tools.at(ray) && !this.inTheWay(ndc, ray)) return 'tool';
		if (held !== 'hammer') return this.trouble.over(ray, held) ? 'hot' : 'aim';
		const t = this.targetAt(ndc);
		if (t?.who.alive) return t.who.friendly || this.watched && !this.inFinale ? 'no' : 'hot';
		return this.trouble.over(ray, held) ? 'hot' : 'aim';
	}

	/** Foam or gas, for as long as the button is down. */
	private pour(dt: number, ndc: THREE.Vector2) {
		const on = this.tools.spraying && this.running, foam = this.tools.held === 'foam';
		this.audio.loop('foam', on && foam ? 0.34 : 0);
		this.audio.loop('gas', on && !foam ? 0.3 : 0);
		if (!on) return;
		this.ray.setFromCamera(ndc, this.view.camera);
		const ray = this.ray.ray, kind = foam ? 'foam' as const : 'spray' as const, reach = this.trouble.pour(kind, ray, dt), tip = this.tools.tip(), to = ray.at(reach, V()), dir = to.clone().sub(tip), far = dir.length();
		dir.normalize();
		for (let i = 0, n = Math.ceil(dt * (foam ? 95 : 70)); i < n; i++) {
			const v = foam ? 11 : 9, s = foam ? 0.5 : 0.75;
			this.cloud.puff({ pic: foam ? 'foam' : 'mist', p: tip.clone().addScaledVector(dir, rand(0, v * dt)), v: dir.clone().multiplyScalar(v * rand(0.85, 1.1)).add(V(rand(-s, s), rand(-s, s), rand(-s, s))), left: Math.min(1.1, far / v) * rand(0.9, 1.1), size: foam ? 0.03 : 0.035, grow: foam ? 0.34 : 0.55, color: foam ? undefined : '#c9ee7a', alpha: foam ? 1 : 0.75, drag: 0.15 });
		}
		// Colleagues do not mind either of them.
		this.wrongTool -= dt;
		const t = this.targetAt(ndc);
		if (t?.who.alive && this.wrongTool <= 0) { this.wrongTool = 1.8; this.hud.pop(foam ? 'NOT ON FIRE' : 'NOT A RAT', 'Get the hammer', t.who.body.headTop(), this.view.camera, 'meh'); }
	}

	swing(ndc: THREE.Vector2) {
		if (!this.running || !this.hammer.ready) return;
		const cam = this.view.camera, t = this.targetAt(ndc), job = t?.who.alive ? undefined : this.trouble.strike(this.ray.ray);
		if (job) {
			// A plank gets nailed, a rat gets missed. Neither counts against you.
			this.audio.whoosh(this.pan(job.at));
			this.hammer.swing(cam.worldToLocal(job.at.clone().add(V(0, 0.03, 0.05))), job.land);
			return;
		}
		this.stats.swings++;
		if (t) {
			const { who, head } = t, top = who.body.headTop(), dist = top.distanceTo(cam.position), pan = this.pan(who.pos);
			this.audio.whoosh(pan);
			const flip = who.upsideDown ? -1 : 1;
			const aim = who.upsideDown ? who.body.headCenter().add(V(0, 0, who.body.headRadius)) : top.add(V(0, Hammer.clearance(dist) * flip * 0.8, 0.02));
			if (who.alive && who.dodges > 0) {
				who.dodge();
				this.audio.dodge(pan);
				this.stats.swings--;
				this.hammer.swing(cam.worldToLocal(aim), () => { this.audio.thunk(pan); this.hud.pop('DODGED!', 'Hit them again', who.body.headTop(), cam, 'meh'); });
				return;
			}
			this.hammer.swing(cam.worldToLocal(aim), () => this.land(who, head));
			return;
		}
		// The phone counts as a colleague.
		const ph = this.office.phone.position.clone().add(V(0, 0.07, 0));
		if (this.rayPoint(ph) < 0.15) {
			const ringing = this.office.phoneRinging;
			this.audio.whoosh(0.4);
			this.hammer.swing(cam.worldToLocal(ph.clone().add(V(0, 0.06, 0))), () => {
				this.audio.thunk(0.4); this.audio.clang(0.4); this.kick(0.35);
				if (ringing && this.office.phoneRinging) {
					this.office.phoneRinging = false;
					this.score += 150; this.stats.hits++; this.stats.landed++; this.bumpCombo();
					this.hud.pop('CALL ENDED', '+150', ph, cam, 'good');
					this.addCoffee(0.1);
				}
			});
			return;
		}
		this.audio.whoosh(ndc.x);
		this.ray.setFromCamera(ndc, cam);
		const hit = this.ray.intersectObject(this.office.group, true).find(h => shown(h.object));
		const at = hit?.point ?? this.ray.ray.at(6, V());
		const n = hit?.face?.normal.clone().transformDirection(hit.object.matrixWorld) ?? V(0, 0, 1);
		this.hammer.swing(cam.worldToLocal(at.clone().addScaledVector(n, 0.05)), () => {
			this.audio.thunk(ndc.x);
			this.puff(at, 4, this.puffMat, 0.02);
			this.dent(at, n);
			this.kick(0.15);
			if (this.combo >= 4) this.hud.pop('MISS', 'Combo lost', at, cam, 'meh');
			this.combo = 0;
		});
	}

	/* -------------------------------------------- what trouble may ask for */

	earn(points: number, word: string, note: string, at: THREE.Vector3) {
		this.bumpCombo();
		// The bosses like to see somebody put out a fire.
		const pts = Math.round(points * this.mult * (this.watched ? 2 : 1) / 5) * 5;
		this.score += pts;
		this.patience = Math.min(100, this.patience + (this.showdown.active ? 1 : 3));
		this.addCoffee(0.06);
		this.audio.coin(this.combo);
		this.hud.react(2, 0.5);
		if (word === 'PUT OUT!') this.stats.fires++; else if (word === 'NAILED IT!') this.stats.planks++; else if (note === 'Rat') this.stats.rats++;
		this.hud.pop(word, `${note}  +${pts}`, at, this.view.camera, this.showdown.active ? '' : 'good');
	}
	worry(n: number) { this.patience -= n; }
	jolt(n: number) { this.kick(n); }
	stars(at: THREE.Vector3, n: number) { this.puff(at, n, this.starMat, 0.045); }
	spill(k: number) { if (this.coffeeLeft <= 0) this.coffee = clamp(this.coffee - k); }
	fumble() { this.combo = 0; }
	savour(secs: number) { this.slowmo = Math.max(this.slowmo, secs); }

	private bumpCombo() {
		this.combo++;
		this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
		if (this.combo % 4 === 0 && this.mult > 1 && this.combo <= 24) this.hud.banner(`Combo ${this.combo}! Points x${this.mult}`, 1.1, 'good');
	}

	private land(c: Colleague, head: boolean) {
		const cam = this.view.camera, p = ACTS[c.act], top = c.body.headTop(), pan = this.pan(c.pos), dist = top.distanceTo(cam.position);
		if (c.state === 'gone' || c.state === 'launch') return;

		if (!c.alive) {
			// Already on the way out. It still makes a noise.
			this.audio.bonk(this.hammer.kind.sound, pan, 0, dist);
			c.body.bonk(0.5);
			this.hud.pop('ALREADY DRÄMMAD', 'Let them suffer in peace', top, cam, 'meh');
			this.audio.say(pains(!!c.person.boss, c.look.voice)[0].id, { pan, bend: yelp(), channel: 'pain' });
			return;
		}

		if (c.act === 'box' && c.hp > 1) {
			c.clank();
			this.hud.unbubble(c);
			this.audio.thunk(pan);
			this.kick(0.4);
			if (c.body.hat) { this.throwBit(c.body.hat, V(rand(-1.4, 1.4), 3.4, -0.6)); c.body.hat = undefined; }
			this.score += 50;
			this.bumpCombo();
			this.hud.pop('DUNK!', 'Box gone. Again!', top, cam, 'meh');
			return;
		}

		const far = clamp(1.05 - dist * 0.02, 0.8, 1);
		this.audio.bonk(this.hammer.kind.sound, pan, this.combo, dist);
		this.freeze = c.finale ? 0.07 : 0.05;
		this.kick(c.finale ? 0.9 : 0.55);
		this.puff(top, 7, this.starMat, 0.05);

		if (c.finale) return this.landFinale(c, pan);

		const seenBy = c.act !== 'boss' ? this.watcher : undefined;
		c.knock(1);
		this.dropAll(c);
		this.hud.unbubble(c);
		this.audio.hush(`ask${c.slot}`);
		this.audio.say(pick(pains(!!c.person.boss, c.look.voice)).id, { pan, bend: yelp(), rate: c.voiceRate, vol: 1.15 * far, channel: `pain${c.slot}` });
		if (c.body.glasses && Math.random() < 0.75) { this.throwBit(c.body.glasses, V(rand(-1.2, 1.2), rand(2, 3), rand(0.2, 1))); c.body.glasses = undefined; }
		if (this.followUps.length < 3 && Math.random() < 0.4) {
			const own = FOLLOW_UPS.filter(f => f.act === c.act), mail = pick(own.length && Math.random() < 0.7 ? own : FOLLOW_UPS.filter(f => !f.act));
			if (!this.followUps.some(f => f.subj === mail.subj)) this.followUps.push(address(mail, c.person.name));
		}

		if (p.friendly) {
			this.stats.complaints++;
			this.combo = 0;
			const boss = c.act === 'boss';
			this.score = Math.max(0, this.score - (boss ? 400 : 250));
			this.patience -= boss ? 16 : 12;
			this.watcher = undefined;
			this.audio.seen();
			this.hud.react(1, 1.2);
			this.hud.pop(boss ? 'NOT THE BOSS!' : 'NOT THE BUNS!', boss ? '-400' : '-250', top, cam, 'bad');
			if (c.body.tray) {
				for (const b of [...c.body.tray.children]) this.throwBit(b, V(rand(-2, 2), rand(1.5, 3.4), rand(-0.6, 1.6)));
				c.body.tray.removeFromParent();
				c.body.tray = undefined;
			}
			return;
		}

		this.stats.hits++;
		this.stats.landed++;
		this.stats.timed++;
		this.stats.reaction += c.seen;
		this.stats.best = Math.min(this.stats.best, c.seen);
		this.bumpCombo();
		const quick = clamp(1 - (c.seen - 0.5) / 3.4);
		const speed = Math.round(quick * 20) * 10;
		const pts = Math.round((p.points + speed) * (head ? 1 : 0.5) * this.mult / 5) * 5;
		this.score += pts;
		this.patience = Math.min(100, this.patience + 2);
		this.addCoffee(0.055 + quick * 0.055);
		this.audio.coin(this.combo);
		this.hud.react(2, 0.45);
		const word = !head ? 'SLARVIGT' : c.seen < 1.1 ? 'BLIXTSNABBT!' : c.seen < 1.9 ? 'SNABBT!' : c.seen < 3.4 ? 'DRÄMM!' : pick(['DUNS!', 'BONK!']);
		const note = !head ? 'Aim for the head' : `${c.seen.toFixed(1)} s`;
		this.hud.pop(word, `${c.person.name}  +${pts}  ${note}`, top, cam, head ? '' : 'meh');

		if (seenBy) {
			this.stats.complaints++;
			this.score = Math.max(0, this.score - pts - 150);
			this.patience -= 8;
			this.combo = 0;
			this.audio.seen();
			this.hud.react(1, 1);
			this.hud.banner(`${seenBy.person.name} SAW that! -150`, 1.8, 'boss');
		}
	}

	private landFinale(c: Colleague, pan: number) {
		const cam = this.view.camera, top = c.body.headTop(), aside = top.clone().add(V(c.pos.x > 0.6 ? -0.85 : 0.85, 0, 0));
		c.knock(1.15);
		this.dropAll(c);
		this.stats.hits++;
		this.stats.landed++;
		this.bumpCombo();
		const pts = Math.round(150 * this.mult);
		this.score += pts;
		this.audio.say(pains(true, c.look.voice)[c.hits % 4].id, { pan, bend: 1.25, vol: 1.2, channel: 'pain' });
		if (c.hp <= 0) {
			const last = !this.second && this.bosses.every(b => b === c || !b.alive && b.state !== 'stun');
			this.kick(1.4);
			this.score += 1250;
			this.hud.pop(last ? 'DRÄMM!!!' : 'ONE DOWN!', last ? '+1250  WEEKEND SAVED' : `+1250  ${c.person.name} gives up`, aside, cam);
			for (let i = 0; i < 3; i++) this.puff(top.clone().add(V(rand(-0.3, 0.3), rand(-0.2, 0.3), 0)), 9, this.starMat, 0.07);
			this.audio.hush(`ask${c.slot}`);
			this.finaleLine(c, 2);
			c.launch(c.spot.path[0].clone().setY(0));
			if (last) { this.slowmo = 1.1; this.audio.fanfare(); }
			return;
		}
		this.hud.pop(pick(['DRÄMM!', 'BONK!', 'PANG!', 'DUNS!']), `${c.person.name}: ${c.hp} to go`, aside, cam);
		if (c.hits === 3) this.finaleLine(c, 1);
		// They learn: faster every time, and they duck now and then.
		c.speedUp = 1.6 + c.hits * 0.25;
		if (c.hits % 3 === 0) c.dodges = 1;
	}

	private talk(c: Colleague, text: string, secs: number, kind = '') {
		this.hud.bubble(c, c.person.name, text, () => c.body.headTop(), secs, c.upsideDown ? `${kind} below` : kind);
	}

	/* -------------------------------------------------------------- effects */

	private kick(n: number) { if (this.opt.shake) this.shake = Math.max(this.shake, n); }

	throwBit(o: THREE.Object3D, v: THREE.Vector3, left = 5) {
		const m = o.getWorldPosition(V()), q = o.getWorldQuaternion(new THREE.Quaternion()), s = o.getWorldScale(V());
		this.view.scene.add(o);
		o.position.copy(m); o.quaternion.copy(q); o.scale.copy(s);
		this.bits.push({ m: o, v, spin: V(rand(-9, 9), rand(-9, 9), rand(-9, 9)), left, bounce: true });
	}

	private dropAll(c: Colleague) {
		for (const o of c.body.carried.splice(0)) this.throwBit(o, V(rand(-1.6, 1.6), rand(1.8, 3.2), rand(-0.4, 0.8)));
	}

	private puff(at: THREE.Vector3, n: number, mat: THREE.Material, size: number) {
		for (let i = 0; i < n; i++) {
			const m = new THREE.Mesh(this.starGeo, mat);
			m.position.copy(at);
			m.scale.setScalar(size * rand(0.7, 1.5));
			m.quaternion.copy(this.view.camera.quaternion);
			this.view.scene.add(m);
			const a = rand(6.28);
			this.bits.push({ m, v: V(Math.cos(a) * rand(0.8, 2.4), rand(0.4, 2.8), Math.sin(a) * rand(0.4, 1.6)), spin: V(0, 0, rand(-9, 9)), left: rand(0.35, 0.6), bounce: false });
		}
	}

	private dent(at: THREE.Vector3, n: THREE.Vector3) {
		const m = new THREE.Mesh(this.dentGeo, this.dentMat);
		m.position.copy(at).addScaledVector(n, 0.006);
		m.lookAt(at.clone().add(n));
		m.rotateZ(rand(6.28));
		this.view.scene.add(m);
		this.dents.push(m);
		if (this.dents.length > 26) this.dents.shift()!.removeFromParent();
	}

	private sweep(b: Bit) {
		b.m.removeFromParent();
		if (b.bounce) b.m.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
	}

	private updateBits(dt: number) {
		for (const b of this.bits) {
			b.left -= dt;
			b.v.y -= 9.8 * dt;
			b.m.position.addScaledVector(b.v, dt);
			b.m.rotation.x += b.spin.x * dt; b.m.rotation.y += b.spin.y * dt; b.m.rotation.z += b.spin.z * dt;
			if (b.bounce && b.m.position.y < 0.04 && b.v.y < 0) {
				b.m.position.y = 0.04;
				if (b.v.y < -1.2) this.audio.tone(rand(500, 900), 300, 0.05, 0.06, 'triangle', 0, this.pan(b.m.position));
				b.v.multiplyScalar(0.45); b.v.y *= -1; b.spin.multiplyScalar(0.4);
			}
			if (b.m.position.z < ROOM.back + 0.1) { b.m.position.z = ROOM.back + 0.1; b.v.z *= -0.4; }
			if (b.left <= 0) this.sweep(b);
		}
		this.bits = this.bits.filter(b => b.left > 0);
	}

	/* ------------------------------------------------------------ main step */

	/** `aim` is where the pointer is. The spray follows it. */
	update(real: number, aim: THREE.Vector2) {
		this.shake = Math.max(0, this.shake - real * 4.5);
		this.coffeeLeft = Math.max(0, this.coffeeLeft - (this.running ? real : 0));
		this.slowmo = Math.max(0, this.slowmo - real);
		let dt = real;
		if (this.freeze > 0) { this.freeze -= real; dt *= 0.04; }
		else if (this.slowmo > 0) dt *= 0.3;
		const them = this.coffeeLeft > 0 ? dt * 0.42 : dt;

		const cam = this.view.camera, working = this.running && this.endT <= 0;
		this.cloud.begin(cam);
		this.pour(real, aim);
		this.trouble.update(dt, them, this.progress, working && !this.showdown.active);
		const over = this.showdown.update(dt, them, real);
		this.cloud.end(dt);
		this.audio.music.rush = this.inFinale || this.showdown.active ? 0 : this.progress;
		for (const c of this.people) {
			const was = c.state, saw = c.visible;
			c.update(c.alive ? them : dt, cam, this.office, this.watched);
			if (!saw && c.visible && c.act === 'run') { this.audio.say(c.line.id, { pan: this.pan(c.pos), rate: c.voiceRate, vol: 0.55, channel: 'far' }); this.talk(c, c.line.line.text, 1.4); }
			if (was !== 'desk' && c.state === 'desk') this.arrive(c);
			if (this.running || this.endT > 0) this.live(c, them);
			if (c.state === 'gone') {
				this.hud.unbubble(c);
				if (c.spot.sound === 'door' || c.spot.sound === 'locker') this.audio.door(this.pan(c.pos), false);
				c.dispose();
			}
		}
		this.people = this.people.filter(p => p.state !== 'gone');
		this.updateBits(dt);
		this.feedback.left = Math.max(0, this.feedback.left - real);
		if (this.endT > 0) { this.endT -= real; if (this.endT <= 0) { this.running = false; this.over = true; this.onEnd(this.report(true)); } }
		if (!this.running || this.endT > 0) { this.tools.hint = undefined; return; }
		this.point();

		if (over) this.sentHome();
		if (this.showdown.active) { if (this.patience <= 0) this.lose('customer'); return; }

		this.time += dt;
		this.watcher = this.people.find(p => p.watching);
		if (this.second && (this.second.left -= dt) <= 0) { const p = this.second.person; this.second = undefined; this.enterBoss(p, 'shop', 1); }

		// New arrivals.
		this.nextSpawn -= them;
		if (this.nextSpawn <= 0) {
			const alive = this.people.filter(p => p.alive).length;
			if (this.inFinale) {
				if (alive < 4 && this.bosses.some(b => b.alive)) this.spawnHelper();
				this.nextSpawn = rand(3.4, 5.2);
			} else {
				const every = lerp(this.day.every[0], this.day.every[1], this.progress);
				const max = this.overtime ? Math.min(this.day.max, 3 + Math.floor(this.time / 28)) : this.day.max;
				if (alive < max && this.spawn()) this.nextSpawn = every * rand(0.7, 1.3);
				else this.nextSpawn = 0.4;
			}
		}

		// Post.
		this.nextMail -= dt;
		if (this.nextMail <= 0 && !this.inFinale) { this.deliver(); this.nextMail = this.day.mailEvery * rand(0.7, 1.25) * (this.overtime ? lerp(1.1, 0.75, this.progress) : 1); }
		if (this.inbox.length > 5) {
			this.patience -= 2.2 * dt;
			this.fullWarn -= dt;
			if (this.fullWarn <= 0) { this.hud.banner('INBOX FULL! Answer with 1, 2, 3', 2, 'boss'); this.fullWarn = 9; }
		}

		// Phone.
		if (this.day.phone && !this.inFinale) {
			if (!this.office.phoneRinging && this.time > this.phoneAt) { this.office.phoneRinging = true; this.phoneLeft = 7.5; this.ringT = 0; this.phoneAt = this.time + rand(26, 42); }
			if (this.office.phoneRinging) {
				this.phoneLeft -= dt; this.ringT -= dt;
				if (this.ringT <= 0) { this.audio.ring(); this.ringT = 1.6; }
				if (this.phoneLeft <= 0) { this.office.phoneRinging = false; this.patience -= 8; this.hud.react(1, 0.8); this.hud.pop('MISSED CALL', 'It was important', this.office.phone.position, cam, 'bad'); }
			}
		} else this.office.phoneRinging = false;

		// Nerves.
		this.lowWarn -= dt;
		if (this.patience < 26 && this.lowWarn <= 0) { this.hud.banner('Patience running out!', 1.4, 'boss'); this.lowWarn = 8; }
		if (this.trouble.burned) { this.lose('fire'); return; }
		if (this.patience <= 0) { this.lose('nerves'); return; }

		if (this.overtime) {
			// One more thing every so often, then all of it, faster and faster.
			const t = this.time, w = this.late;
			this.trouble.replan({ rats: t > 20 ? [24 / w, 11 / w] : undefined, planks: t > 45 ? [26 / w, 13 / w] : undefined, fire: t > 75 ? [27 / w, 14 / w] : undefined });
			if (t > this.visit) { this.visit = t + AGAIN; this.closing(); return; }
		}

		// The end of the day.
		if (!this.overtime && !this.inFinale) {
			const left = this.day.secs - this.time;
			if (left < 6 && Math.ceil(left) !== this.lastTick) { this.lastTick = Math.ceil(left); this.audio.clockTick(); }
			if (left <= 0) {
				if (this.dayIndex === 4) this.startFinale();
				else this.finish();
			}
		}
	}

	private lose(cause: Report['cause']) {
		this.patience = Math.max(0, this.patience);
		this.running = false; this.over = true;
		this.office.phoneRinging = false;
		this.tools.release();
		this.audio.burnout();
		if (cause === 'fire') this.audio.say('sys.ash', { delay: 1.2, channel: 'sys' });
		this.onEnd(this.report(false, cause));
	}

	/** An arrow over whatever you should be holding instead. */
	private point() {
		const t = this.tools, s = this.showdown;
		if (s.active) { t.hint = s.reaching ? s.prompt : undefined; return; }
		const needs = this.trouble.needs, near = this.people.some(c => c.alive && c.visible && !c.friendly && c.pos.z > -4.5);
		let want = needs.includes(t.held) ? undefined : needs[0];
		if (!want && t.held !== 'hammer' && !needs.includes(t.held) && near) want = 'hammer';
		// A room on fire beats a rat.
		if (needs[0] === 'foam' && t.held !== 'foam' && this.trouble.heat > 0.3) want = 'foam';
		t.hint = want && want !== 'gun' && want !== t.held ? t.above(want) : undefined;
	}

	/* ------------------------------------------------------------- 16:59 */

	private closing() {
		for (const p of this.people) { if (p.alive && !p.finale) p.leave(); this.hud.unbubble(p); }
		this.watcher = undefined;
		this.office.phoneRinging = false;
		this.inbox = [];
		this.trouble.hush();
		this.tools.take('hammer', true);
		this.coffeeLeft = 0;
		// Third wind.
		this.patience = Math.min(100, this.patience + 30);
		this.showdown.start();
	}

	private sentHome() {
		this.stats.customers++;
		this.hud.unbubble(this.showdown);
		this.tools.take('hammer', true);
		if (!this.overtime) { this.audio.say('sys.closed', { channel: 'sys' }); this.finish(1.5); return; }
		// The builders were quick this time.
		this.showdown.reset();
		this.trouble.start({});
		this.patience = Math.min(100, this.patience + 25);
		this.nextSpawn = 2; this.nextMail = 3;
		this.phoneAt = this.time + rand(12, 24);
		this.hud.banner('New door, new day. Back to work!', 2.4, 'good');
		this.audio.music.start(138, 1);
	}

	private spawnHelper() {
		const at = pick(DOORS), slot = freeSlot(this.taken(), this.office.spots[at]), person = this.nextPerson();
		if (slot >= 0 && person) this.enter(person, 'walk', at, slot);
	}

	/** 17:00. Hem, Emmy: Hemmy. */
	private finish(wait = 0.25) {
		this.endT = 2.6;
		this.watcher = undefined;
		this.office.phoneRinging = false;
		for (const p of this.people) if (p.alive) { p.leave(); this.hud.unbubble(p); }
		this.hud.shout('HEMMY!', this.dayIndex === 4 ? 'The store is closed. Weekend!' : `17:00. ${this.day.name} is done.`);
		this.audio.say('sys.hemmy', { vol: 1.1, delay: wait, channel: 'hemmy' });
		this.audio.lift(0);
	}

	private arrive(c: Colleague) {
		if (!this.running || this.endT > 0) return;
		const pan = this.pan(c.pos);
		if (c.finale) { this.finaleLine(c, c.hits < 3 ? 0 : 1); return; }
		const boss = c.act === 'boss', len = this.audio.say(c.line.id, { pan, rate: c.voiceRate, channel: `ask${c.slot}` }) || 1.4;
		this.talk(c, c.line.line.text, Math.max(2.2, len + 0.8), boss ? 'boss' : c.friendly ? 'good' : '');
		c.body.talking = true;
		if (boss) { this.hud.banner(`${c.person.name} is watching. No hammering, answer email!`, 3, 'boss'); this.audio.tone(220, 208, 0.4, 0.14, 'triangle'); }
		else if (!c.friendly && !this.watched) { this.patience -= 2.5; this.stats.missed++; }
	}

	/** Per-person rules while the day is running. */
	private live(c: Colleague, them: number) {
		if (c.finale) {
			if (c.state === 'stun' && c.t > 0.34) c.resume();
			if (c.state === 'desk' && this.endT <= 0) this.patience -= 7 * them;
			c.body.talking = this.finaleTalk(c);
			if (c.state === 'gone') {
				this.bosses = this.bosses.filter(b => b !== c);
				if (!this.bosses.length && !this.second) { this.inFinale = false; this.hud.banner('The bosses have left the building', 1.6, 'good'); this.closing(); }
			}
			return;
		}
		if (c.state === 'stun' && c.t > (c.hurt ? 0.75 : 0.4)) {
			if (c.hurt) {
				c.leave();
				if (Math.random() < 0.72) {
					const m = pick(moans(!!c.person.boss, c.look.voice));
					this.audio.say(m.id, { pan: this.pan(c.pos), vol: 0.72, rate: 0.95 * c.voiceRate, channel: 'moan', delay: 0.15 });
					this.talk(c, m.line.text, 2.3, 'moan');
				}
			} else c.recover();
			return;
		}
		if (c.state !== 'desk' || this.endT > 0) return;
		if (c.act === 'buns') {
			if (c.t > 0.7 && !c.hurt && !c.served) {
				c.served = true;
				this.patience = Math.min(100, this.patience + 26);
				this.addCoffee(0.35);
				this.score += 100;
				this.audio.fika();
				this.hud.react(2, 1.4);
				this.hud.pop('FIKA!', 'Patience +26', c.body.headTop(), this.view.camera, 'good');
			}
			if (c.t > 1.9) { c.body.talking = false; c.leave(); }
		} else if (c.act === 'boss') {
			if (c.t > 1.9) c.body.talking = false;
			if (c.t > 5.2) { c.leave(); this.hud.banner(`${c.person.name} is leaving. Carry on.`, 1.4, 'good'); }
		} else {
			if (!this.watched) this.patience -= this.day.drain * them * (this.overtime ? lerp(0.85, 1.25, this.progress) : 1);
			// Nag again if ignored.
			c.body.talking = (c.t % 4.2) < 2.1;
			if (c.t > 4.2 && Math.floor(c.t / 4.2) !== Math.floor((c.t - them) / 4.2)) {
				const n = c.nag();
				this.audio.say(n.id, { pan: this.pan(c.pos), rate: c.voiceRate, channel: `ask${c.slot}` });
				this.talk(c, n.line.text, 2.4);
			}
		}
	}

	private finaleTalk(c: Colleague) { return c.alive && (c.t % 2) < 1.2; }

	private report(won: boolean, cause: Report['cause'] = 'nerves'): Report {
		const s = this.stats, avg = s.timed ? s.reaction / s.timed : 99;
		const acc = s.swings ? clamp(s.landed / s.swings) : 0, mail = this.day.quota ? clamp(s.mails / this.day.quota) : 1;
		const pts = 38 * clamp((2.7 + this.dayIndex * 0.2 - avg) / 1.6) + 27 * mail + 17 * acc + 18 * (this.patience / 100) - 9 * s.complaints;
		const grade: Grade = !won ? 'IG' : pts >= 85 ? 'MVG' : pts >= 62 ? 'VG' : 'G';
		return {
			day: this.dayIndex, overtime: this.overtime, won, score: Math.round(this.score), hits: s.hits, swings: s.swings, avg, best: s.best, maxCombo: s.maxCombo,
			mails: s.mails, quota: this.day.quota, complaints: s.complaints, patience: this.patience, grade, missed: s.missed, finale: this.dayIndex === 4 && won && !this.overtime,
			rats: s.rats, planks: s.planks, fires: s.fires, customers: s.customers, cause,
		};
	}
}
