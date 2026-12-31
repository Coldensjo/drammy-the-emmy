// The rules: who comes when, what a hit is worth, and how patience runs out.
import * as THREE from 'three';
import { yelp, type Audio } from './audio.ts';
import { Colleague, freeSlot } from './colleague.ts';
import { EMAILS, FOLLOW_UPS, REPLY_BAD, REPLY_GOOD, address, type Email } from './emails.ts';
import { Hammer } from './hammer.ts';
import type { Hud } from './hud.ts';
import type { Monitor } from './monitor.ts';
import { ROOM, type Office, type SpotId } from './office.ts';
import type { Look } from './looks.ts';
import { ACTS, BOSSES, BOSS_LINES, STAFF, bossVoice, moans, pains, type Act, type Person } from './people.ts';
import { retro, type View } from './render.ts';
import type { Grade } from './storage.ts';
import { painted } from './textures.ts';
import { starShape } from './geo.ts';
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
	news: Act[];
}

const DOORS: SpotId[] = ['shop', 'fika', 'wc'];
const BOXES: SpotId[] = ['counter', 'pallet'];
export const DAYS: Day[] = [
	{
		name: 'Monday', sv: 'Måndag', secs: 75, every: [4.2, 2.7], max: 3, acts: { walk: 9 }, brisk: 0, spots: DOORS, mailEvery: 13, quota: 4, drain: 3.4, phone: false,
		memo: 'Answer your email with 1, 2 and 3. Colleagues will come in from the shop with questions. Click them on the head.',
		news: ['walk'],
	},
	{
		name: 'Tuesday', sv: 'Tisdag', secs: 85, every: [3.5, 2.3], max: 4, acts: { walk: 9.8, desk: 2.2, buns: 1.6 }, brisk: 0.28, spots: [...DOORS, ...BOXES], mailEvery: 12, quota: 5, drain: 3.8, phone: true,
		memo: 'Big delivery today, so look behind the boxes. Someone has been baking. If the phone rings, you know what to do.',
		news: ['desk', 'buns'],
	},
	{
		name: 'Wednesday', sv: 'Onsdag', secs: 95, every: [3.1, 2.0], max: 4, acts: { walk: 7.7, desk: 1.3, box: 3, roof: 3, buns: 1.3 }, brisk: 0.22, spots: [...DOORS, ...BOXES, 'fridge'], mailEvery: 11.5, quota: 6, drain: 4.2, phone: true,
		memo: 'New cables are going in above the ceiling. Also, somebody has worked out what cardboard is good for.',
		news: ['box', 'roof'],
	},
	{
		name: 'Thursday', sv: 'Torsdag', secs: 100, every: [2.8, 1.8], max: 5, acts: { walk: 6.7, desk: 1.3, box: 2, roof: 2, run: 4, buns: 1.1, boss: 1.8 }, brisk: 0.24, spots: [...DOORS, ...BOXES, 'fridge', 'stock'], mailEvery: 11, quota: 6, drain: 4.6, phone: true,
		memo: 'Campaign day, so expect running. Nerko and Tuka are walking the floor. Do not hit them. Do not hit anyone while they are looking.',
		news: ['run', 'boss'],
	},
	{
		name: 'Friday', sv: 'Fredag', secs: 105, every: [2.7, 1.75], max: 5, acts: { walk: 5.6, desk: 1.4, box: 2, roof: 2, run: 3, duck: 3.4, buns: 1.1, boss: 1.2 }, brisk: 0.28, spots: [...DOORS, ...BOXES, 'fridge', 'stock'], mailEvery: 11, quota: 7, drain: 4.6, phone: true,
		memo: 'Almost weekend. Some of your colleagues have started training. Nerko and Tuka want a word at 16:45.',
		news: ['duck'],
	},
];

const OVERTIME: Day = {
	name: 'Overtime', sv: 'Övertid', secs: Infinity, every: [3.4, 0.95], max: 7, acts: {}, brisk: 0.3, spots: [...DOORS, ...BOXES, 'fridge', 'stock'], mailEvery: 11, quota: 0, drain: 4.4, phone: true, memo: '', news: [],
};

export interface Report {
	day: number; overtime: boolean; won: boolean; score: number; hits: number; swings: number; avg: number; best: number;
	maxCombo: number; mails: number; quota: number; complaints: number; patience: number; grade: Grade; missed: number; finale: boolean;
}

export interface OpenMail { mail: Email; answers: { text: string; good: boolean }[]; since: number }

interface Bit { m: THREE.Object3D; v: THREE.Vector3; spin: THREE.Vector3; left: number; bounce: boolean }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FINALE_HP = 6;

export class Game {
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
	stats = { hits: 0, timed: 0, swings: 0, reaction: 0, best: 99, maxCombo: 0, mails: 0, complaints: 0, missed: 0 };
	shake = 0;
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

	constructor(private view: View, private office: Office, private hammer: Hammer, private audio: Audio, private hud: Hud, private monitor: Monitor, private opt: { shake: boolean }, private lookOf: (id: string) => Look) { }

	/* ------------------------------------------------------------ lifecycle */

	reset() {
		for (const p of this.people) { this.hud.unbubble(p); p.dispose(); }
		this.people = [];
		for (const b of this.bits) b.m.removeFromParent();
		this.bits = [];
		for (const d of this.dents) d.removeFromParent();
		this.dents = [];
		this.inbox = [];
		this.bosses = [];
		this.second = undefined;
		this.inFinale = false;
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
		this.stats = { hits: 0, timed: 0, swings: 0, reaction: 0, best: 99, maxCombo: 0, mails: 0, complaints: 0, missed: 0 };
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
	get mult() { return Math.min(4, 1 + Math.floor(this.combo / 4) * 0.5); }
	get hour() {
		if (this.overtime) return 17 + this.time / 40;
		const end = this.dayIndex === 4 ? 16.75 : 17;
		return 8 + this.progress * (end - 8);
	}
	get clock() {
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
		c.speedUp = lerp(1, 1.3, this.progress) * (this.overtime ? 1.05 : 1);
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

	swing(ndc: THREE.Vector2) {
		if (!this.running || !this.hammer.ready) return;
		const cam = this.view.camera, t = this.targetAt(ndc);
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
					this.score += 150; this.stats.hits++; this.bumpCombo();
					this.hud.pop('CALL ENDED', '+150', ph, cam, 'good');
					this.addCoffee(0.1);
				}
			});
			return;
		}
		this.audio.whoosh(ndc.x);
		this.ray.setFromCamera(ndc, cam);
		const hit = this.ray.intersectObject(this.office.group, true).find(h => h.object.visible);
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

	private throwBit(o: THREE.Object3D, v: THREE.Vector3) {
		const m = o.getWorldPosition(V()), q = o.getWorldQuaternion(new THREE.Quaternion()), s = o.getWorldScale(V());
		this.view.scene.add(o);
		o.position.copy(m); o.quaternion.copy(q); o.scale.copy(s);
		this.bits.push({ m: o, v, spin: V(rand(-9, 9), rand(-9, 9), rand(-9, 9)), left: 5, bounce: true });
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
		const m = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), this.dentMat);
		m.position.copy(at).addScaledVector(n, 0.006);
		m.lookAt(at.clone().add(n));
		m.rotateZ(rand(6.28));
		this.view.scene.add(m);
		this.dents.push(m);
		if (this.dents.length > 26) this.dents.shift()!.removeFromParent();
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
			if (b.left <= 0) b.m.removeFromParent();
		}
		this.bits = this.bits.filter(b => b.left > 0);
	}

	/* ------------------------------------------------------------ main step */

	update(real: number) {
		this.shake = Math.max(0, this.shake - real * 4.5);
		this.coffeeLeft = Math.max(0, this.coffeeLeft - (this.running ? real : 0));
		this.slowmo = Math.max(0, this.slowmo - real);
		let dt = real;
		if (this.freeze > 0) { this.freeze -= real; dt *= 0.04; }
		else if (this.slowmo > 0) dt *= 0.3;
		const them = this.coffeeLeft > 0 ? dt * 0.42 : dt;

		const cam = this.view.camera;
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
		if (!this.running || this.endT > 0) return;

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
		if (this.nextMail <= 0 && !this.inFinale) { this.deliver(); this.nextMail = this.day.mailEvery * rand(0.7, 1.25) * (this.overtime ? lerp(1.1, 0.7, this.progress) : 1); }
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
		if (this.patience <= 0) {
			this.patience = 0;
			this.running = false; this.over = true;
			this.office.phoneRinging = false;
			this.audio.burnout();
			this.onEnd(this.report(false));
			return;
		}

		// The end of the day.
		if (!this.overtime && !this.inFinale) {
			const left = this.day.secs - this.time;
			if (left < 6 && Math.ceil(left) !== this.lastTick) { this.lastTick = Math.ceil(left); this.audio.clockTick(); }
			if (left <= 0) {
				if (this.dayIndex === 4) this.startFinale();
				else this.finish('17:00! Time to go home');
			}
		}
	}

	private spawnHelper() {
		const at = pick(DOORS), slot = freeSlot(this.taken(), this.office.spots[at]), person = this.nextPerson();
		if (slot >= 0 && person) this.enter(person, 'walk', at, slot);
	}

	private finish(text: string) {
		this.endT = 2.6;
		this.watcher = undefined;
		this.office.phoneRinging = false;
		for (const p of this.people) if (p.alive) { p.leave(); this.hud.unbubble(p); }
		this.hud.banner(text, 2.4, 'good');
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
			if (c.state === 'desk' && this.endT <= 0) this.patience -= 8 * them;
			c.body.talking = this.finaleTalk(c);
			if (c.state === 'gone') {
				this.bosses = this.bosses.filter(b => b !== c);
				if (!this.bosses.length && !this.second) this.finish('THE BOSSES HAVE LEFT THE BUILDING');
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

	private report(won: boolean): Report {
		const s = this.stats, avg = s.timed ? s.reaction / s.timed : 99;
		const acc = s.swings ? clamp(s.hits / s.swings) : 0, mail = this.day.quota ? clamp(s.mails / this.day.quota) : 1;
		const pts = 38 * clamp((2.7 + this.dayIndex * 0.12 - avg) / 1.6) + 27 * mail + 17 * acc + 18 * (this.patience / 100) - 9 * s.complaints;
		const grade: Grade = !won ? 'IG' : pts >= 85 ? 'MVG' : pts >= 62 ? 'VG' : 'G';
		return {
			day: this.dayIndex, overtime: this.overtime, won, score: Math.round(this.score), hits: s.hits, swings: s.swings, avg, best: s.best, maxCombo: s.maxCombo,
			mails: s.mails, quota: this.day.quota, complaints: s.complaints, patience: this.patience, grade, missed: s.missed, finale: this.dayIndex === 4 && won && !this.overtime,
		};
	}
}
