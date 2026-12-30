// The rules: who comes when, what a hit is worth, and how patience runs out.
import * as THREE from 'three';
import { yelp, type Audio } from './audio.ts';
import { Colleague, freeSlot } from './colleague.ts';
import { EMAILS, FOLLOW_UPS, REPLY_BAD, REPLY_GOOD, type Email } from './emails.ts';
import { Hammer } from './hammer.ts';
import type { Hud } from './hud.ts';
import type { Monitor } from './monitor.ts';
import { ROOM, type Office, type SpotId } from './office.ts';
import { FINALE_LINES, PEOPLE } from './people.ts';
import { retro, type View } from './render.ts';
import type { Grade } from './storage.ts';
import { painted } from './textures.ts';
import { starShape } from './geo.ts';
import { clamp, lerp, pick, rand, shuffle, weighted } from './util.ts';

type Who = keyof typeof PEOPLE;

export interface Day {
	name: string; sv: string; memo: string;
	secs: number;
	every: [number, number];
	max: number;
	who: Partial<Record<Who, number>>;
	spots: SpotId[];
	mailEvery: number;
	quota: number;
	drain: number;
	phone: boolean;
	news: { who: Who; tip: string }[];
}

const DOORS: SpotId[] = ['hall', 'kitchen', 'wc'];
export const DAYS: Day[] = [
	{
		name: 'Monday', sv: 'Måndag', secs: 75, every: [4.2, 2.7], max: 3, who: { kenneth: 5, gunilla: 4 }, spots: DOORS, mailEvery: 13, quota: 4, drain: 3.4, phone: false,
		memo: 'Answer your email with 1, 2 and 3. Colleagues will come with questions. Click them on the head.',
		news: [{ who: 'kenneth', tip: 'Drämma him.' }, { who: 'gunilla', tip: 'Drämma her.' }],
	},
	{
		name: 'Tuesday', sv: 'Tisdag', secs: 85, every: [3.5, 2.3], max: 4, who: { kenneth: 4, gunilla: 3, magnus: 5, birgitta: 1.6 }, spots: [...DOORS, 'cubicleL', 'cubicleR'], mailEvery: 12, quota: 5, drain: 3.8, phone: true,
		memo: 'The new intern starts today. Birgitta has been baking. If the phone rings, you know what to do.',
		news: [{ who: 'magnus', tip: 'Fast. Check under the desk.' }, { who: 'birgitta', tip: 'NOT her! She has buns.' }],
	},
	{
		name: 'Wednesday', sv: 'Onsdag', secs: 95, every: [3.1, 2.0], max: 4, who: { kenneth: 3, gunilla: 3, magnus: 3, svenake: 3, ulf: 3, birgitta: 1.3 }, spots: [...DOORS, 'cubicleL', 'cubicleR', 'storage'], mailEvery: 11.5, quota: 6, drain: 4.2, phone: true,
		memo: 'Maintenance is in the building. IT is in the ceiling. Nobody knows why.',
		news: [{ who: 'svenake', tip: 'Hard hat: needs two hits.' }, { who: 'ulf', tip: 'Drops from the ceiling.' }],
	},
	{
		name: 'Thursday', sv: 'Torsdag', secs: 100, every: [2.8, 1.8], max: 5, who: { kenneth: 3, gunilla: 2, magnus: 3, svenake: 2, ulf: 2, jessica: 4, birgitta: 1.1, goran: 1.8 }, spots: [...DOORS, 'cubicleL', 'cubicleR', 'storage', 'lift'], mailEvery: 11, quota: 6, drain: 4.6, phone: true,
		memo: 'Göran is walking the floor today. Do not hit Göran. Do not hit anyone while Göran is looking.',
		news: [{ who: 'jessica', tip: 'Runs. Be quick.' }, { who: 'goran', tip: 'The Boss. Look busy: answer mail!' }],
	},
	{
		name: 'Friday', sv: 'Fredag', secs: 105, every: [2.7, 1.75], max: 5, who: { kenneth: 2, gunilla: 2, magnus: 3, svenake: 2, ulf: 2, jessica: 3, patrik: 3.4, birgitta: 1.1, goran: 1.2 }, spots: [...DOORS, 'cubicleL', 'cubicleR', 'storage', 'lift'], mailEvery: 11, quota: 7, drain: 4.6, phone: true,
		memo: 'Almost weekend. We have hired a consultant to find out why everyone has a headache.',
		news: [{ who: 'patrik', tip: 'Dodges your first swing.' }, { who: 'goran', tip: 'Wants a word at 16:45...' }],
	},
];

const OVERTIME: Day = {
	name: 'Overtime', sv: 'Övertid', secs: Infinity, every: [3.4, 0.95], max: 7, who: {}, spots: [...DOORS, 'cubicleL', 'cubicleR', 'storage', 'lift'], mailEvery: 11, quota: 0, drain: 4.4, phone: true, memo: '', news: [],
};

export interface Report {
	day: number; overtime: boolean; won: boolean; score: number; hits: number; swings: number; avg: number; best: number;
	maxCombo: number; mails: number; quota: number; complaints: number; patience: number; grade: Grade; missed: number; finale: boolean;
}

export interface OpenMail { mail: Email; answers: { text: string; good: boolean }[]; since: number }

interface Bit { m: THREE.Object3D; v: THREE.Vector3; spin: THREE.Vector3; left: number; bounce: boolean }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FINALE_HP = 12;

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
	watched = false;
	finale: Colleague | null = null;
	stats = { hits: 0, timed: 0, swings: 0, reaction: 0, best: 99, maxCombo: 0, mails: 0, complaints: 0, missed: 0 };
	shake = 0;
	private freeze = 0;
	private slowmo = 0;
	private nextSpawn = 2;
	private nextMail = 3;
	private mailPool: Email[] = [];
	private followUps: Email[] = [];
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

	constructor(private view: View, private office: Office, private hammer: Hammer, private audio: Audio, private hud: Hud, private monitor: Monitor, private opt: { shake: boolean }) { }

	/* ------------------------------------------------------------ lifecycle */

	reset() {
		for (const p of this.people) { this.hud.unbubble(p); p.dispose(); }
		this.people = [];
		for (const b of this.bits) b.m.removeFromParent();
		this.bits = [];
		for (const d of this.dents) d.removeFromParent();
		this.dents = [];
		this.inbox = [];
		this.finale = null;
		this.office.phoneRinging = false;
		this.running = false;
		this.over = false;
		this.watched = false;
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
		this.lastSpecial = { birgitta: -8, goran: -14 };
		this.feedback.left = 0;
		this.endT = 0; this.spawned = 0; this.freeze = 0; this.slowmo = 0; this.lastTick = 0;
		this.hud.clear();
		this.hud.resetScore();
		this.running = true;
	}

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

	private roster(): Partial<Record<Who, number>> {
		if (!this.overtime) return this.day.who;
		const t = this.time, w: Partial<Record<Who, number>> = { kenneth: 4, gunilla: 3 };
		if (t > 15) w.magnus = 4;
		if (t > 25) w.birgitta = 1.3;
		if (t > 35) w.svenake = 2.5;
		if (t > 48) w.ulf = 2.5;
		if (t > 62) w.jessica = 3.5;
		if (t > 75) w.goran = 1.3;
		if (t > 90) w.patrik = 3;
		return w;
	}

	private spawn() {
		const roster = { ...this.roster() }, on = (id: string) => this.people.some(p => p.person.id === id && p.state !== 'gone');
		if (on('birgitta') || this.time - (this.lastSpecial.birgitta ?? 0) < 17) delete roster.birgitta;
		if (on('goran') || this.time - (this.lastSpecial.goran ?? 0) < 24 || this.progress > 0.88 && !this.overtime) delete roster.goran;
		if (this.people.some(p => p.spot.id === 'ceiling')) delete roster.ulf;
		if (!Object.keys(roster).length) return false;
		const id = weighted(roster) as Who;
		const busy = (s: SpotId) => this.people.some(p => p.spot.id === s && (p.state === 'enter' || s === 'desk' || s === 'ceiling'));
		let options: SpotId[] = this.day.spots.filter(s => !busy(s));
		if (id === 'ulf') options = busy('ceiling') ? [] : ['ceiling'];
		else if (id === 'goran') options = busy('lift') ? ['hall'] : ['lift'];
		else if (id === 'birgitta') options = ['kitchen'];
		else if (id === 'magnus' && Math.random() < 0.45 && !busy('desk')) options = ['desk'];
		if (this.spawned === 0 && !this.overtime) options = ['hall'];
		if (!options.length) return false;
		const spot = this.office.spots[pick(options)];
		const taken = new Set(this.people.filter(p => p.alive || p.state === 'stun').map(p => p.slot));
		const slot = freeSlot(taken, spot, PEOPLE[id].look.height < 0.9), face = this.freeFace(id);
		if (slot < 0 || face < 0) return false;
		const c = new Colleague(PEOPLE[id], spot, slot, this.view.scene, face);
		c.speedUp = lerp(1, 1.3, this.progress) * (this.overtime ? 1.05 : 1);
		this.people.push(c);
		this.lastSpecial[id] = this.time;
		this.spawned++;
		const pan = this.pan(c.pos);
		if (spot.sound === 'door') this.audio.door(pan, true);
		else if (spot.sound === 'lift') this.audio.lift(pan);
		else if (spot.sound === 'locker') this.audio.locker(pan);
		else if (spot.sound === 'tile') this.audio.tile(pan);
		else this.audio.popup(pan);
		return true;
	}

	/** Nobody meets themselves in the corridor. */
	private freeFace(id: Who): number {
		const out = [0, ...(PEOPLE[id].doubles ?? []).map((_, i) => i + 1)].filter(f => !this.people.some(p => p.person.id === id && p.face === f));
		return out.length ? out[0] === 0 && Math.random() < 0.6 ? 0 : pick(out) : -1;
	}

	private startFinale() {
		for (const p of this.people) if (p.alive) { p.leave(); this.hud.unbubble(p); }
		const c = new Colleague({ ...PEOPLE.goran, hp: FINALE_HP, friendly: false, speed: 1.05 }, this.office.spots.lift, 2, this.view.scene);
		c.finale = true;
		this.people.push(c);
		this.finale = c;
		this.watched = false;
		// Second wind: nobody should reach the last fight with nothing left.
		this.patience = Math.min(100, this.patience + 25);
		this.audio.lift(0.5);
		this.audio.music.start(168, 2);
		this.hud.banner('16:45. Göran wants your weekend. HIT HIM!', 4, 'boss');
		this.nextSpawn = 6;
		setTimeout(() => this.finale === c && c.state !== 'gone' && this.finaleLine(0), 1300);
	}

	private finaleLine(i: number) {
		const c = this.finale;
		if (!c) return;
		this.audio.say(`goran.finale.${i}`, { channel: 'ask', vol: 1.1, pan: this.pan(c.pos) });
		this.talk(c, FINALE_LINES[i].text, 2.6, 'boss');
	}

	/* --------------------------------------------------------------- email */

	private deliver() {
		const follow = this.followUps.length && Math.random() < 0.6 ? this.followUps.shift() : undefined;
		if (!this.mailPool.length) this.mailPool = shuffle([...EMAILS]);
		const mail = follow ?? this.mailPool.pop()!;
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
			this.feedback = { text: `${pick(REPLY_BAD)}  -50`, good, left: 1.2 };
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
			const score = dist + (who.alive ? 0 : 50) + (who.person.friendly && !who.finale ? 0.4 : 0) + (head ? 0 : 0.5);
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
				this.hammer.swing(cam.worldToLocal(aim), () => { this.audio.thunk(pan); this.hud.pop('DODGED!', 'Hit him again', who.body.headTop(), cam, 'meh'); });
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
		const cam = this.view.camera, p = c.person, top = c.body.headTop(), pan = this.pan(c.pos), dist = top.distanceTo(cam.position);
		if (c.state === 'gone' || c.state === 'launch') return;

		if (!c.alive) {
			// Already on the way out. It still makes a noise.
			this.audio.bonk(this.hammer.kind.sound, pan, 0, dist);
			c.body.bonk(0.5);
			this.hud.pop('ALREADY DRÄMMAD', 'Let them suffer in peace', top, cam, 'meh');
			this.audio.say(`${p.id}.pain.0`, { pan, bend: yelp(), channel: 'pain' });
			return;
		}

		if (p.look.hardhat && c.hp > 1) {
			c.clank();
			this.hud.unbubble(c);
			this.audio.clang(pan);
			this.kick(0.4);
			if (c.body.hat) { this.throwBit(c.body.hat, V(rand(-1.4, 1.4), 3.4, -0.6)); c.body.hat = undefined; }
			this.score += 50;
			this.bumpCombo();
			this.hud.pop('KLONK!', 'Helmet gone. Again!', top, cam, 'meh');
			return;
		}

		const far = clamp(1.05 - dist * 0.02, 0.8, 1);
		this.audio.bonk(this.hammer.kind.sound, pan, this.combo, dist);
		this.freeze = c.finale ? 0.07 : 0.05;
		this.kick(c.finale ? 0.9 : 0.55);
		this.puff(top, 7, this.starMat, 0.05);

		if (c.finale) return this.landFinale(c, pan);

		const seenBy = this.watched && p.id !== 'goran';
		c.knock(1);
		this.dropAll(c);
		this.hud.unbubble(c);
		this.audio.hush(`ask${c.slot}`);
		const pi = Math.floor(Math.random() * p.pain.length);
		this.audio.say(`${p.id}.pain.${pi}`, { pan, bend: yelp(), vol: 1.15 * far, channel: `pain${c.slot}` });
		if (c.body.glasses && Math.random() < 0.75) { this.throwBit(c.body.glasses, V(rand(-1.2, 1.2), rand(2, 3), rand(0.2, 1))); c.body.glasses = undefined; }
		const follow = FOLLOW_UPS.filter(f => f.who === p.id && !this.followUps.includes(f));
		if (follow.length && c.face === 0 && Math.random() < 0.45) this.followUps.push(pick(follow));

		if (p.friendly) {
			this.stats.complaints++;
			this.combo = 0;
			const boss = p.id === 'goran';
			this.score = Math.max(0, this.score - (boss ? 400 : 250));
			this.patience -= boss ? 16 : 12;
			this.watched = false;
			this.audio.seen();
			this.hud.react(1, 1.2);
			this.hud.pop(boss ? 'NOT THE BOSS!' : 'NOT BIRGITTA!', boss ? '-400' : '-250', top, cam, 'bad');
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
		this.hud.pop(word, `+${pts}  ${note}`, top, cam, head ? '' : 'meh');

		if (seenBy) {
			this.stats.complaints++;
			this.score = Math.max(0, this.score - pts - 150);
			this.patience -= 8;
			this.combo = 0;
			this.audio.seen();
			this.hud.react(1, 1);
			this.hud.banner('Göran SAW that! -150', 1.8, 'boss');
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
		this.audio.say(`goran.pain.${c.hits % 4}`, { pan, bend: 1.25, vol: 1.2, channel: 'pain' });
		if (c.hp <= 0) {
			this.slowmo = 1.1;
			this.kick(1.4);
			this.score += 2500;
			this.hud.pop('DRÄMM!!!', '+2500  WEEKEND SAVED', aside, cam);
			for (let i = 0; i < 3; i++) this.puff(top.clone().add(V(rand(-0.3, 0.3), rand(-0.2, 0.3), 0)), 9, this.starMat, 0.07);
			this.audio.hush('ask');
			this.finaleLine(4);
			c.launch(V(this.office.spots.lift.path[0].x, 0, this.office.spots.lift.path[0].z));
			this.audio.fanfare();
			return;
		}
		this.hud.pop(pick(['DRÄMM!', 'BONK!', 'PANG!', 'DUNS!']), `${c.hp} to go`, aside, cam);
		if (c.hits % 4 === 0) this.finaleLine(Math.min(3, c.hits / 4));
		// He learns: faster every time, and he ducks now and then.
		c.speedUp = 1.7 + c.hits * 0.2;
		if (c.hits % 3 === 0) c.dodges = 1;
	}

	private talk(c: Colleague, text: string, secs: number, kind = '') {
		this.hud.bubble(c, text, () => c.body.headTop(), secs, c.upsideDown ? `${kind} below` : kind);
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
			if (!saw && c.visible && c.person.id === 'jessica') { this.audio.say(c.lineId, { pan: this.pan(c.pos), vol: 0.55, channel: 'far' }); this.talk(c, c.line.text, 1.4); }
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
		this.watched = this.people.some(p => p.person.id === 'goran' && !p.finale && p.state === 'desk');

		// New arrivals.
		this.nextSpawn -= them;
		if (this.nextSpawn <= 0) {
			const alive = this.people.filter(p => p.alive).length;
			if (this.finale) {
				if (alive < 3 && this.finale.alive) this.spawnHelper();
				this.nextSpawn = rand(2.6, 4.2);
			} else {
				const every = lerp(this.day.every[0], this.day.every[1], this.progress);
				const max = this.overtime ? Math.min(this.day.max, 3 + Math.floor(this.time / 28)) : this.day.max;
				if (alive < max && this.spawn()) this.nextSpawn = every * rand(0.7, 1.3);
				else this.nextSpawn = 0.4;
			}
		}

		// Post.
		this.nextMail -= dt;
		if (this.nextMail <= 0 && !this.finale) { this.deliver(); this.nextMail = this.day.mailEvery * rand(0.7, 1.25) * (this.overtime ? lerp(1.1, 0.7, this.progress) : 1); }
		if (this.inbox.length > 5) {
			this.patience -= 2.2 * dt;
			this.fullWarn -= dt;
			if (this.fullWarn <= 0) { this.hud.banner('INBOX FULL! Answer with 1, 2, 3', 2, 'boss'); this.fullWarn = 9; }
		}

		// Phone.
		if (this.day.phone && !this.finale) {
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
		if (!this.overtime && !this.finale) {
			const left = this.day.secs - this.time;
			if (left < 6 && Math.ceil(left) !== this.lastTick) { this.lastTick = Math.ceil(left); this.audio.clockTick(); }
			if (left <= 0) {
				if (this.dayIndex === 4) this.startFinale();
				else this.finish('17:00! Time to go home');
			}
		}
	}

	private spawnHelper() {
		const spot = this.office.spots[pick(['hall', 'kitchen', 'wc'] as SpotId[])];
		const taken = new Set(this.people.filter(p => p.alive || p.state === 'stun').map(p => p.slot));
		const id = pick(['kenneth', 'magnus', 'gunilla']), slot = freeSlot(taken, spot, id === 'magnus'), face = this.freeFace(id);
		if (slot < 0 || face < 0) return;
		this.people.push(new Colleague(PEOPLE[id], spot, slot, this.view.scene, face));
		this.audio.door(this.pan(spot.path[0]), true);
	}

	private finish(text: string) {
		this.endT = 2.6;
		this.watched = false;
		this.office.phoneRinging = false;
		for (const p of this.people) if (p.alive) { p.leave(); this.hud.unbubble(p); }
		this.hud.banner(text, 2.4, 'good');
		this.audio.lift(0);
	}

	private arrive(c: Colleague) {
		if (!this.running || this.endT > 0) return;
		const pan = this.pan(c.pos);
		if (c.finale) { this.finaleLine(Math.min(3, Math.floor(c.hits / 4))); return; }
		const len = this.audio.say(c.lineId, { pan, channel: `ask${c.slot}` }) || 1.4;
		this.talk(c, c.line.text, Math.max(2.2, len + 0.8), c.person.id === 'goran' ? 'boss' : c.person.friendly ? 'good' : '');
		c.body.talking = true;
		if (c.person.id === 'goran') { this.hud.banner('The boss is watching. No hammering, answer email!', 3, 'boss'); this.audio.tone(220, 208, 0.4, 0.14, 'triangle'); }
		else if (!c.person.friendly && !this.watched) { this.patience -= 2.5; this.stats.missed++; }
	}

	/** Per-person rules while the day is running. */
	private live(c: Colleague, them: number) {
		if (c.finale) {
			if (c.state === 'stun' && c.t > 0.34) c.resume();
			if (c.state === 'desk' && this.endT <= 0) this.patience -= 11 * them;
			c.body.talking = this.finaleTalk(c);
			if (c.state === 'gone') { this.finale = null; this.finish('GÖRAN HAS LEFT THE BUILDING'); }
			return;
		}
		if (c.state === 'stun' && c.t > (c.hurt ? 0.75 : 0.4)) {
			if (c.hurt) {
				c.leave();
				if (Math.random() < 0.72) {
					const i = Math.floor(Math.random() * c.person.moan.length);
					this.audio.say(`${c.person.id}.moan.${i}`, { pan: this.pan(c.pos), vol: 0.72, rate: 0.95, channel: 'moan', delay: 0.15 });
					this.talk(c, c.person.moan[i].text, 2.3, 'moan');
				}
			} else c.recover();
			return;
		}
		if (c.state !== 'desk' || this.endT > 0) return;
		const id = c.person.id;
		if (id === 'birgitta') {
			if (c.t > 0.7 && !c.hurt && c.lineId) {
				c.lineId = '';
				this.patience = Math.min(100, this.patience + 26);
				this.addCoffee(0.35);
				this.score += 100;
				this.audio.fika();
				this.hud.react(2, 1.4);
				this.hud.pop('FIKA!', 'Patience +26', c.body.headTop(), this.view.camera, 'good');
			}
			if (c.t > 1.9) { c.body.talking = false; c.leave(); }
		} else if (id === 'goran') {
			if (c.t > 1.9) c.body.talking = false;
			if (c.t > 5.2) { c.leave(); this.hud.banner('Göran is leaving. Carry on.', 1.4, 'good'); }
		} else {
			if (!this.watched) this.patience -= this.day.drain * them * (this.overtime ? lerp(0.85, 1.25, this.progress) : 1);
			// Nag again if ignored.
			c.body.talking = (c.t % 4.2) < 2.1;
			if (c.t > 4.2 && Math.floor(c.t / 4.2) !== Math.floor((c.t - them) / 4.2)) {
				const i = Math.floor(Math.random() * c.person.ask.length);
				this.audio.say(`${id}.ask.${i}`, { pan: this.pan(c.pos), channel: `ask${c.slot}` });
				this.talk(c, c.person.ask[i].text, 2.4);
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
