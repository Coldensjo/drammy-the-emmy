// Start-up, input, camera and the switch between screens.
import * as THREE from 'three';
import { Audio } from './audio.ts';
import { forget } from './body.ts';
import { Booth, type Shot } from './booth.ts';
import { Cloud } from './cloud.ts';
import { DAYS, Game, type Report } from './game.ts';
import { HAMMERS, Hammer, hammerHead } from './hammer.ts';
import { Hud } from './hud.ts';
import { buildLook, complete, decode, encode, randomStyle, step, type Look, type Style } from './looks.ts';
import { Monitor } from './monitor.ts';
import { Office } from './office.ts';
import { ACTS, BOSSES, EMMY, EVERYONE, asks, type Act, type Person } from './people.ts';
import { View, retro, type Quality } from './render.ts';
import { drawScreen, type Screen } from './screens.ts';
import { CUSTOMER, CUSTOMER_NAME, cap } from './showdown.ts';
import { load, store } from './storage.ts';
import { T, canvas } from './textures.ts';
import { Tools, can, extinguisher } from './tools.ts';
import { buildRat } from './trouble.ts';
import { clamp, damp, rand, smooth } from './util.ts';

const $ = (id: string) => document.getElementById(id)!;
/** Where share links point, also when the game runs from a file. */
const HOME = 'https://coldensjo.github.io/drammy-the-emmy/';
const person = (id: string) => EVERYONE.find(p => p.id === id)!;
/** Who poses for which trick on the help pages. */
const MODELS: Record<Act, string> = { walk: 'john', desk: 'filip', buns: 'linnea', box: 'jocke', roof: 'amin', run: 'amanda', duck: 'ilyas', boss: 'nerko' };

export class App {
	save = load();
	view = new View($('view') as HTMLCanvasElement);
	audio = new Audio();
	office!: Office;
	hammer = new Hammer();
	cloud = new Cloud();
	tools!: Tools;
	monitor!: Monitor;
	hud!: Hud;
	game!: Game;
	screen: Screen = 'menu';
	day = 0;
	report?: Report;
	newBest = false;
	rank = -1;
	typed = '';
	howPage = 0;
	/** Everyone's current photo settings. */
	styles: Record<string, Style> = {};
	/** The photos came with a link and are not saved yet. */
	linked = false;
	/** Whose photo is being edited. */
	person: Person = EMMY;
	livePhoto?: HTMLCanvasElement;
	note?: { text: string; good: boolean; left: number };
	private booth!: Booth;
	private posing?: Look;
	private touched = new Set<string>();
	private queue: string[] = [];
	private lastNote = '';
	private retype = false;
	private portraits = new Map<string, HTMLCanvasElement>();
	private aim = new THREE.Vector2(0, 0);
	private sway = new THREE.Vector2(0, 0);
	private zoom = 1;
	private last = 0;
	private time = 0;
	private drawT = 0;
	private paused = false;
	private touch = false;
	private booted = false;
	private cursors: Record<string, string> = {};
	private cursor = '';

	async init() {
		await Promise.all([document.fonts.load('24px Jersey', 'ÅÄÖ'), document.fonts.load('24px VT', 'ÅÄÖ')]);
		this.office = new Office();
		this.view.scene.add(this.office.group);
		this.monitor = new Monitor(this.view);
		this.view.scene.add(this.monitor.group);
		this.view.camera.add(this.hammer.group);
		this.view.scene.add(this.view.camera, this.cloud.mesh);
		this.tools = new Tools(this.view.scene, this.view.camera, this.hammer, this.audio);
		this.hud = new Hud(() => this.game.drinkCoffee(), () => this.pause());
		this.game = new Game(this.view, this.office, this.hammer, this.audio, this.hud, this.monitor, this.cloud, this.tools, this.save, id => this.look(id));
		this.game.onEnd = r => this.end(r);
		this.view.quality = this.save.quality;
		this.setHammer(this.save.hammer, true);
		this.booth = new Booth(this.view.renderer);
		this.loadStyles();
		this.photograph(EVERYONE.map(p => p.id));
		this.queue.push(...['rat', 'plank', 'fire', 'hammer', 'foam', 'spray', 'customer'].map(k => `thing-${k}`));
		this.makeCursors();
		this.view.resize();
		this.input();
		this.boot();
		requestAnimationFrame(t => { this.last = t; this.frame(t); });
	}

	/* --------------------------------------------------------------- start */

	private boot() {
		const b = $('boot');
		b.textContent = '';
		const h = document.createElement('h1'), p = document.createElement('p'), go = document.createElement('button');
		h.innerHTML = 'DRÄMMY<br>THE EMMY';
		p.textContent = 'Inbox: 1. Colleagues: many. Hammers: 1.';
		go.type = 'button'; go.textContent = 'Turn on the computer';
		b.append(h, p, go);
		go.focus();
		b.addEventListener('click', () => {
			if (this.booted) return;
			this.booted = true;
			this.audio.onVoices = () => this.audio.say('sys.title', { delay: 0.75, vol: 1 });
			this.audio.setVolumes(this.save.sound, this.save.music);
			void this.audio.start();
			this.audio.power();
			this.monitor.smack();
			this.audio.music.start(112, 0);
			b.remove();
			$('view').focus();
		});
	}

	/* --------------------------------------------------------- staff photos */

	/** Saved photos, unless the address carries someone else's. Those stay on loan until they are kept. */
	private loadStyles() {
		const code = /^#looks=([0-9a-z]+)$/.exec(location.hash)?.[1], shared = code ? decode(code, EVERYONE.length) : undefined;
		this.linked = !!shared;
		EVERYONE.forEach((p, i) => { this.styles[p.id] = shared ? shared[i] : complete(this.save.styles[p.id], p.style); });
	}

	look(id: string): Look { return buildLook(this.styles[id], { boss: person(id).boss }); }

	/** Poses, by portrait key. */
	private shoot(key: string) {
		if (key.startsWith('thing-')) { this.portraits.set(key, this.snapshot(key.slice(6))); return; }
		const [id, pose] = key.split('-'), act = id === 'act' ? pose as Act : undefined, who = act ? MODELS[act] : id === 'you' ? EMMY.id : id;
		const mood = (n: string): Shot => ({
			bg: '#3a4a52', pose: b => {
				b.lookYaw = [0, -0.5, 0.5][+n] ?? 0.22;
				if (n === '3') b.mood = 'hurt';
				if (n === '4') { b.talking = true; b.lookPitch = -0.12; }
				if (n === '5') b.mood = 'dizzy';
			},
		});
		const shot: Shot = act ? { act, zoom: act === 'boss' ? 1 : 1.5, bg: ACTS[act].friendly ? '#a8574a' : '#4a7078' }
			: id === 'you' ? mood(pose) : pose === 'hurt' ? { bg: '#8a6a4a', pose: b => { b.mood = 'hurt'; b.bonk(); } }
				: { bg: person(id).boss ? '#a8574a' : id === EMMY.id ? '#4a86a8' : '#4a7078' };
		this.portraits.set(key, this.booth.shoot(this.look(who), person(who).name, shot));
	}

	/** Tools and trouble. */
	private snapshot(what: string): HTMLCanvasElement {
		const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), upright = (o: THREE.Object3D, h: number, bg: string, turn: number) => { const g = new THREE.Group(); o.rotation.y = turn; g.add(o); return this.booth.still(g, V(0, h / 2, 0), V(0, h * 0.35, h * 2.6), bg); };
		switch (what) {
			case 'rat': { const g = new THREE.Group(), r = buildRat(); r.g.rotation.y = 0.75; r.shade.visible = false; g.add(r.g); return this.booth.still(g, V(0.01, 0.1, 0.02), V(0, 0.22, 0.95), '#8a6a4a'); }
			case 'foam': return upright(extinguisher(), 0.4, '#4a7078', 0.7);
			case 'spray': return upright(can(), 0.19, '#4a7078', 0.3);
			case 'hammer': { const g = new THREE.Group(), stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.013, 0.34, 7), retro({ map: T.wood('#b8864e', 31) })), head = hammerHead(HAMMERS[0]); stick.position.y = -0.17; head.rotation.y = 1.2; g.add(stick, head); g.rotation.z = -0.7; return this.booth.still(g, V(0.04, -0.09, 0), V(0, 0.05, 0.95), '#4a7078'); }
			case 'customer': return this.booth.shoot(CUSTOMER, CUSTOMER_NAME, { bg: '#a8574a', pose: b => { b.mood = 'dizzy'; b.head.add(cap()); } });
		}
		const [c, x] = canvas(96, 96);
		x.fillStyle = what === 'fire' ? '#3a2a26' : '#6d7d78'; x.fillRect(0, 0, 96, 96);
		if (what === 'fire') { this.cloud.sketch(x, 6, -4, 14, 60, 80); this.cloud.sketch(x, 11, 42, 22, 56, 72); this.cloud.sketch(x, 2, 14, -4, 70, 100); return c; }
		const wood = T.wood('#d0ae80', 23).image as HTMLCanvasElement;
		x.fillStyle = '#0c0a09'; x.beginPath(); [[40, 0], [58, 0], [54, 22], [61, 45], [53, 70], [57, 96], [42, 96], [46, 72], [38, 48], [44, 20]].forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.fill();
		x.translate(46, 100); x.rotate(0.3); x.drawImage(wood, 0, 0, 24, 110, -13, -112, 26, 120); x.strokeStyle = '#6a4a28'; x.lineWidth = 2; x.strokeRect(-13, -112, 26, 130);
		x.fillStyle = '#4a4f54'; for (const [a, b] of [[-6, -84], [5, -80], [-6, -18], [5, -18]]) { x.beginPath(); x.arc(a, b, 2.6, 0, 7); x.fill(); }
		return c;
	}

	/** Queues every picture these people are in. One is taken per frame, so nothing stutters. */
	private photograph(ids: string[]) {
		const keys = ids.flatMap(id => [id, ...(id === EMMY.id ? [0, 1, 2, 3, 4, 5].map(i => `you-${i}`) : []), ...(person(id).boss ? [`${id}-hurt`] : []), ...Object.entries(MODELS).filter(([, m]) => m === id).map(([a]) => `act-${a}`)]);
		for (const k of keys) this.portraits.delete(k);
		this.queue = [...new Set([...this.queue, ...keys])];
		if (ids.includes(EMMY.id)) this.hammer.setSkin(this.look(EMMY.id).skin);
	}

	private develop() {
		const key = this.queue.shift();
		if (!key) return;
		if (!this.portraits.has(key)) this.shoot(key);
		if (key === 'you-5') this.hud.setFaces([0, 1, 2, 3, 4, 5].map(i => this.portraits.get(`you-${i}`)!));
	}

	portrait(x: CanvasRenderingContext2D, key: string, px: number, py: number, w: number, h: number) {
		const c = this.portraits.get(key);
		x.fillStyle = '#222'; x.fillRect(px - 2, py - 2, w + 4, h + 4);
		if (c) x.drawImage(c, px, py, w, h);
	}

	editPerson(id: string) {
		if (this.screen !== 'staff') this.go('staff'); else this.audio.click();
		this.closePhoto();
		this.person = person(id);
		this.pose();
	}

	/** Puts the current look in front of the editor camera and throws away the previous one. */
	private pose() {
		const old = this.posing, look = this.look(this.person.id);
		this.livePhoto = this.booth.preview(0, { look, name: this.person.name });
		if (old && JSON.stringify(old) !== JSON.stringify(look)) forget(old, this.person.name);
		this.posing = look;
	}

	/** New pictures for whoever was changed. */
	private closePhoto() {
		this.booth.close();
		this.livePhoto = this.posing = undefined;
		if (this.touched.size) this.photograph([...this.touched]);
		this.touched.clear();
	}

	private setStyle(style: Style) {
		const id = this.person.id;
		this.styles[id] = style;
		this.touched.add(id);
		this.keepLinked(true);
		this.pose();
	}
	restyle(id: string, by: number) {
		this.setStyle(step(this.styles[this.person.id], id, by));
		if (id === 'voice') { const p = this.person, lines = asks(p.boss ? 'boss' : 'walk', this.look(p.id).voice); this.audio.say(lines[Math.floor(Math.random() * lines.length)].id, { channel: 'sample' }); } else this.audio.click();
	}
	randomPerson() { this.audio.click(); this.setStyle({ ...randomStyle(), voice: this.styles[this.person.id].voice }); }
	resetPerson() { this.audio.click(); this.setStyle({ ...this.person.style }); }

	/** Makes the current photos this browser's own. */
	keepLinked(quiet = false) {
		if (this.linked) { this.linked = false; history.replaceState(null, '', location.pathname + location.search); }
		this.save.styles = Object.fromEntries(EVERYONE.filter(p => Object.entries(p.style).some(([k, v]) => this.styles[p.id][k] !== v)).map(p => [p.id, this.styles[p.id]]));
		this.persist();
		if (!quiet) { this.audio.click(); this.say('Photos kept in this browser.', true); }
	}

	async share() {
		this.audio.click();
		const text = `${HOME}#looks=${encode(EVERYONE.map(p => this.styles[p.id]))}`;
		let ok = true;
		try { await navigator.clipboard.writeText(text); } catch { ok = legacyCopy(text); }
		this.say(ok ? 'Link copied. Whoever opens it plays with these photos.' : 'Copy failed: the browser said no. Try it on the game\'s own web page.', ok);
	}

	/** One message for the eyes and for screen readers. */
	private say(text: string, good: boolean) {
		this.note = { text, good, left: 5 };
		this.drawT = 0;
		// A repeated message would not be read out again without a small difference.
		this.lastNote = text === this.lastNote ? `${text}\u00A0` : text;
		this.hud.announce(this.lastNote);
	}

	private makeCursors() {
		const make = (draw: (x: CanvasRenderingContext2D) => void, hx: number, hy: number, fallback: string) => { const [c, x] = canvas(32, 32); draw(x); return `url(${c.toDataURL()}) ${hx} ${hy}, ${fallback}`; };
		const ring = (color: string, r: number) => (x: CanvasRenderingContext2D) => {
			for (const [c, w] of [['#0b0d12', 5], [color, 2.4]] as const) {
				x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(16, 16, r, 0, 7); x.stroke();
				x.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.moveTo(16 + dx * (r - 2), 16 + dy * (r - 2)); x.lineTo(16 + dx * (r + 4), 16 + dy * (r + 4)); } x.stroke();
			}
			x.fillStyle = color; x.fillRect(15, 15, 2, 2);
		};
		const arrow = (x: CanvasRenderingContext2D) => { x.beginPath(); [[1, 1], [1, 20], [6, 16], [9, 23], [13, 21], [10, 15], [16, 15]].forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fillStyle = '#fff'; x.fill(); x.strokeStyle = '#000'; x.lineWidth = 1.5; x.stroke(); };
		const hand = (x: CanvasRenderingContext2D) => { x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(8, 2); x.lineTo(11, 2); x.lineTo(11, 11); x.lineTo(20, 13); x.lineTo(21, 20); x.lineTo(18, 27); x.lineTo(9, 27); x.lineTo(3, 18); x.lineTo(5, 16); x.lineTo(8, 19); x.closePath(); x.fill(); x.stroke(); };
		this.cursors = { aim: make(ring('#ffffff', 8), 16, 16, 'crosshair'), hot: make(ring('#ff4a2a', 10), 16, 16, 'crosshair'), no: make(ring('#59d06a', 10), 16, 16, 'not-allowed'), arrow: make(arrow, 1, 1, 'default'), hand: make(hand, 9, 2, 'pointer') };
	}

	/* ----------------------------------------------------------- navigation */

	go(s: Screen) {
		this.audio.click();
		if (this.screen === 'staff') { this.closePhoto(); this.note = undefined; }
		this.screen = s;
		this.monitor.ui.focus = '';
		this.monitor.ui.hover = '';
		if (s === 'menu') { this.game.reset(); this.hud.show(false); this.paused = false; this.office.setClock(8); this.audio.music.start(112, 0); }
		this.persist();
	}

	pickDay(i: number) { this.day = i; this.go('intro'); this.audio.say(`sys.day${i}`, { delay: 0.15 }); }

	startDay(i: number) { this.day = i; this.begin(() => this.game.start(i)); this.audio.music.start(126 + i * 7, i >= 2 ? 1 : 0); }
	startOvertime() { this.begin(() => this.game.start(0, true)); this.audio.say('sys.overtime'); this.audio.music.start(138, 1); }

	private begin(start: () => void) {
		this.audio.click();
		this.monitor.ui.hover = '';
		this.monitor.ui.keys = false;
		start();
		this.screen = 'mail';
		this.paused = false;
		this.hud.show(true);
		$('view').focus();
	}

	restart() { this.game.overtime ? this.startOvertime() : this.startDay(this.game.dayIndex); }

	pause() {
		this.tools.release();
		if (!this.game.running || this.paused) return;
		for (const k of ['fire', 'foam', 'gas'] as const) this.audio.loop(k, 0);
		this.paused = true;
		this.audio.music.stop();
		this.screen = 'pause';
		this.monitor.ui.focus = '';
		this.hud.show(false);
	}
	resume() {
		this.audio.click();
		this.paused = false;
		this.screen = 'mail';
		this.hud.show(true);
		const s = this.game.showdown.phase;
		if (s === 'off' || s === 'fight') this.audio.music.start(this.audio.music.bpm, this.audio.music.heat);
	}
	quit() { this.paused = false; this.go('menu'); }

	reply(i: number) { this.game.reply(i); }

	private end(r: Report) {
		this.report = r;
		this.newBest = false;
		this.rank = -1;
		this.hud.show(false);
		this.audio.music.start(108, 0);
		this.screen = 'report';
		if (r.overtime) {
			const at = this.save.overtime.findIndex(s => r.score > s.score);
			this.rank = at < 0 ? (this.save.overtime.length < 8 ? this.save.overtime.length : -1) : at;
			if (this.rank >= 0 && r.score > 0) { this.typed = this.save.name; this.retype = true; this.screen = 'name'; }
		} else if (r.won) {
			const g = this.save.grades, order = ['IG', 'G', 'VG', 'MVG'], old = g[r.day];
			if (!old || order.indexOf(r.grade) > order.indexOf(old)) g[r.day] = r.grade;
			if (r.score > this.save.best[r.day]) { this.newBest = this.save.best[r.day] > 0; this.save.best[r.day] = r.score; }
			this.save.unlocked = Math.max(this.save.unlocked, r.day + 1);
			if (r.finale) { this.screen = 'ending'; this.audio.fanfare(); }
		}
		if (!r.overtime) this.audio.say(r.finale ? 'sys.weekend' : `sys.${r.grade}`, { delay: 0.9 });
		this.monitor.ui.focus = '';
		this.persist();
	}

	saveName() {
		const name = this.typed.trim().toUpperCase() || 'EMMY';
		this.save.name = name;
		this.save.overtime.splice(this.rank, 0, { name, score: this.report!.score });
		this.save.overtime.length = Math.min(8, this.save.overtime.length);
		this.go('report');
	}

	/* -------------------------------------------------------------- options */

	setVolume(id: 'sound' | 'music', v: number) { this.save[id] = Math.round(clamp(v) * 10) / 10; this.audio.setVolumes(this.save.sound, this.save.music); this.audio.click(); this.persist(); }
	setQuality(q: Quality) { this.save.quality = this.view.quality = q; this.view.resize(); this.audio.click(); this.persist(); }
	toggleShake() { this.save.shake = !this.save.shake; this.audio.click(); this.persist(); }
	setHammer(id: string, quiet = false) {
		const h = HAMMERS.find(k => k.id === id && this.save.unlocked >= k.unlock) ?? HAMMERS[0];
		this.save.hammer = h.id;
		this.hammer.set(h);
		this.tools?.dress(h);
		if (!quiet) { this.audio.bonk(h.sound, 0.3, 0, 1); this.persist(); }
	}
	fullscreen() {
		const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
		p?.catch(() => { });
	}
	private persist() { store(this.save); }
	wallClock() { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }

	/* ---------------------------------------------------------------- input */

	private get menuOpen() { return this.screen !== 'mail'; }

	private input() {
		const v = $('view'), ui = this.monitor.ui;
		const at = (e: PointerEvent) => { this.aim.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); this.touch = e.pointerType === 'touch'; };
		addEventListener('pointermove', e => { at(e); ui.keys = false; });
		v.addEventListener('pointerdown', e => {
			if (!this.booted || e.button !== 0) return;
			at(e);
			ui.keys = false;
			const p = this.monitor.pointer(this.aim, this.view.camera), r = p && ui.at(p.x, p.y);
			if (this.menuOpen) { if (r) { ui.down = r.id; this.drawT = 0; if (this.touch) { r.act(p!.x); ui.down = ''; } } return; }
			if (r) { ui.down = r.id; r.act(p!.x); return; }
			if (!this.game.running) return;
			const bare = this.tools.held === 'hammer' && !this.game.showdown.active, glass = bare && this.hammer.ready && this.monitor.over(this.aim, this.view.camera);
			if (glass) {
				// Percussive maintenance.
				this.audio.whoosh(-0.3);
				this.hammer.swing(this.view.camera.worldToLocal(glass.clone().add(new THREE.Vector3(0, 0.05, 0.07))), () => { this.audio.thunk(-0.3); this.audio.static(); this.monitor.smack(); });
				return;
			}
			this.game.press(this.aim);
		});
		addEventListener('pointercancel', () => { this.tools.release(); ui.down = ''; });
		addEventListener('pointerup', () => {
			this.tools.release();
			if (!ui.down) return;
			const id = ui.down;
			ui.down = '';
			if (!this.menuOpen || this.touch) return;
			const p = this.monitor.pointer(this.aim, this.view.camera), r = p && ui.at(p.x, p.y);
			if (r?.id === id) r.act(p!.x);
		});
		v.addEventListener('contextmenu', e => { e.preventDefault(); this.game.drinkCoffee(); });
		addEventListener('keydown', e => this.key(e));
		addEventListener('resize', () => this.view.resize());
		addEventListener('blur', () => this.pause());
		addEventListener('hashchange', () => { if (!this.game.running) { if (this.screen === 'staff') this.go('menu'); this.loadStyles(); this.photograph(EVERYONE.map(p => p.id)); } });
		// Nothing runs while nobody can see it.
		document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); this.audio.suspend(); } else if (this.booted) this.audio.resume(); });
	}

	private key(e: KeyboardEvent) {
		if (!this.booted || e.ctrlKey || e.metaKey || e.altKey) return;
		const ui = this.monitor.ui, k = e.key;
		if (this.screen === 'name') {
			if (k === 'Enter') this.saveName();
			else if (k === 'Backspace') { this.typed = this.retype ? '' : this.typed.slice(0, -1); this.retype = false; }
			else if (k.length === 1 && (this.retype || this.typed.length < 11) && /[\p{L}\p{N} .\-]/u.test(k)) { this.typed = (this.retype ? '' : this.typed) + k.toUpperCase(); this.retype = false; this.audio.key(); }
			else return;
			e.preventDefault();
			return;
		}
		const low = k.toLowerCase();
		if (low === 'f') { this.fullscreen(); return; }
		if (low === 'm') { this.setVolume('music', this.save.music > 0 ? 0 : 0.5); return; }
		if (!this.menuOpen) {
			if (k >= '1' && k <= '3') { if (!e.repeat) this.reply(+k - 1); }
			else if (k === ' ') this.game.drinkCoffee();
			else if (k === 'Escape' || low === 'p') this.pause();
			else return;
			e.preventDefault();
			return;
		}
		if ((k === 'ArrowLeft' || k === 'ArrowRight') && ui.step(k === 'ArrowLeft' ? -1 : 1)) { /* changed a form line */ }
		else if (k === 'ArrowDown' || k === 'ArrowRight' || (k === 'Tab' && !e.shiftKey)) ui.move(1);
		else if (k === 'ArrowUp' || k === 'ArrowLeft' || k === 'Tab') ui.move(-1);
		else if (k === 'Enter' || k === ' ') { if (!ui.focus) ui.move(1); else ui.press(); }
		else if (k === 'Escape' || (low === 'p' && this.screen === 'pause')) {
			if (this.screen === 'pause') this.resume();
			else if (this.screen === 'options' && this.game.running) this.go('pause');
			else if (this.screen !== 'menu') this.go('menu');
		} else return;
		this.drawT = 0;
		e.preventDefault();
	}

	/* ----------------------------------------------------------------- loop */

	private frame(now: number) {
		requestAnimationFrame(t => this.frame(t));
		const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
		this.last = now;
		this.tick(dt);
	}

	tick(dt: number) {
		this.time += dt;
		const g = this.game, cam = this.view.camera, playing = this.screen === 'mail';

		// The view leans with the pointer, but holds still over the screen so an answer never slides away from a click.
		if (this.touch || !this.monitor.pointer(this.aim, cam)) this.sway.lerp(this.aim, 1 - Math.exp(-9 * dt));
		// Camera: nose against the monitor in menus, leaning back when working.
		this.zoom = damp(this.zoom, playing ? 0 : 1, this.save.shake ? 5 : 14, dt);
		if (this.zoom < 0.001) this.zoom = 0;
		if (this.zoom > 0.999) this.zoom = 1;
		const z = smooth(this.zoom), aspect = cam.aspect, near = this.monitor.focusPose(cam.fov, aspect);
		const sit = new THREE.Vector3(0.02, 1.42, 0.02), look = new THREE.Vector3(0.02 + this.sway.x * 0.075, 1.245 + this.sway.y * 0.04, -1);
		const { lean, rise } = g.showdown;
		look.y += rise * 0.17;
		if (lean > 0.001) { const k = smooth(lean); sit.lerp(new THREE.Vector3(0.36, 1.66, 0.36), k); look.lerp(new THREE.Vector3(0.52 + this.sway.x * 0.05, 0.62 + this.sway.y * 0.04, -0.5), k); }
		cam.position.lerpVectors(sit, near.pos, z);
		cam.lookAt(look.lerp(near.target, z));
		if (g.shake > 0 && !this.paused) { const s = g.shake * g.shake * 0.018; cam.position.x += rand(-s, s); cam.position.y += rand(-s, s); cam.rotation.z += rand(-s, s) * 0.8; }
		cam.updateMatrixWorld(true);

		if (!this.paused) g.update(dt, this.aim);
		this.office.setCoffee(g.running ? g.coffee : 1);
		if (g.running) this.office.setClock(g.hour);
		this.office.update(dt, !this.save.shake);
		const free = playing && !g.showdown.active, spot = this.touch || !free ? 'aim' : g.under(this.aim);
		this.hammer.hidden = !free || this.tools.held !== 'hammer';
		this.hammer.aside = spot === 'tool';
		this.tools.update(this.paused ? 0 : dt, this.aim, cam, playing, !this.save.shake);
		this.hammer.update(dt, this.aim, this.time);
		this.monitor.update(dt, this.time);

		const post = this.view.post.uniforms;
		const stress = playing && g.running ? clamp((45 - g.patience) / 45) * (0.8 + 0.2 * Math.sin(this.time * 3)) : 0;
		post.uStress.value = damp(post.uStress.value, stress, 5, dt);
		post.uHeat.value = damp(post.uHeat.value, playing ? g.trouble.heat : 0, 2, dt);
		post.uSmoke.value = damp(post.uSmoke.value, playing ? g.trouble.full : 0, 0.9, dt);
		if (this.save.shake) post.uTime.value = this.time;
		post.uCoffee.value = damp(post.uCoffee.value, playing && g.coffeeLeft > 0 ? 1 : 0, 6, dt);

		// Pointer over the monitor?
		const ui = this.monitor.ui, p = this.touch ? undefined : this.monitor.pointer(this.aim, cam), r = p && ui.at(p.x, p.y);
		const hover = r?.id ?? '';
		if (hover !== ui.hover) { ui.hover = hover; this.drawT = 0; }
		ui.px = p?.x ?? -1;
		let cur = 'arrow';
		if (r) cur = 'hand';
		else if (playing && g.running && (!p || g.showdown.active)) { const u = g.under(this.aim); cur = u === 'tool' ? 'hand' : u; }
		if (cur !== this.cursor) { this.cursor = cur; $('view').style.cursor = this.cursors[cur]; }

		if (!playing && this.queue.length) { this.develop(); this.drawT = 0; }
		if (this.screen === 'staff') this.livePhoto = this.booth.preview(dt);
		if (this.note && (this.note.left -= dt) <= 0) this.note = undefined;
		this.drawT -= dt;
		if (this.drawT <= 0) { drawScreen(this); this.monitor.commit(); this.drawT = 1 / 15; }
		this.hud.update(dt, { score: g.score, combo: g.combo, mult: g.mult, patience: g.patience, coffee: g.coffeeLeft > 0 ? g.coffeeLeft / 6 : g.coffee, coffeeOn: g.coffeeLeft > 0, mails: g.inbox.length, answered: g.stats.mails, quota: g.day.quota, clock: g.clock, day: g.overtime ? 'Overtime' : DAYS[g.dayIndex].name, watched: g.watched }, cam);
		this.audio.music.tick();
		this.view.render();
	}
}

/** For pages that may not use the clipboard, such as embedded ones. */
function legacyCopy(text: string) {
	const focus = document.activeElement as HTMLElement | null, field = Object.assign(document.createElement('textarea'), { value: text });
	field.setAttribute('readonly', '');
	field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
	document.body.append(field);
	field.select();
	try { return document.execCommand('copy'); } catch { return false; } finally { field.remove(); focus?.focus({ preventScroll: true }); }
}

const app = new App();
(window as unknown as { drammy: App }).drammy = app;
app.init().catch(e => {
	console.error(e);
	$('boot').innerHTML = '<p>The computer would not start.</p><p>This game needs a browser with WebGL 2.</p>';
});
