// Start-up, input, camera and the switch between screens.
import * as THREE from 'three';
import { Audio } from './audio.ts';
import { Body } from './body.ts';
import { DAYS, Game, type Report } from './game.ts';
import { HAMMERS, Hammer } from './hammer.ts';
import { Hud } from './hud.ts';
import { Monitor } from './monitor.ts';
import { Office } from './office.ts';
import { PEOPLE, type Look, type Person } from './people.ts';
import { View, type Quality } from './render.ts';
import { drawScreen, type Screen } from './screens.ts';
import { load, store } from './storage.ts';
import { canvas } from './textures.ts';
import { clamp, damp, rand, smooth } from './util.ts';

const $ = (id: string) => document.getElementById(id)!;
const YOU: Look = {
	height: 1, headW: 0.98, headH: 1, jaw: 0.96, nose: 0.9, belly: 0, skin: '#deac8c', blush: 0.4, age: 0.25, hair: 'messy', hairColor: '#4a3526', brow: 1,
	eye: '#5a7a6a', stubble: 0.12, glasses: 'round', outfit: 'shirt', top: '#dfe4ea', top2: '#c3cedd', tie: '#3a6a8a', legs: '#333', shoes: '#222',
};

export class App {
	save = load();
	view = new View($('view') as HTMLCanvasElement);
	audio = new Audio();
	office!: Office;
	hammer = new Hammer();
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
		this.view.scene.add(this.view.camera);
		this.hud = new Hud(() => this.game.drinkCoffee(), () => this.pause());
		this.game = new Game(this.view, this.office, this.hammer, this.audio, this.hud, this.monitor, this.save);
		this.game.onEnd = r => this.end(r);
		this.view.quality = this.save.quality;
		this.setHammer(this.save.hammer, true);
		this.makePortraits();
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

	/** Photo-booth pass: renders every face once into a small canvas. */
	private makePortraits() {
		const r = this.view.renderer, size = 96, rt = new THREE.WebGLRenderTarget(size, size), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 10), scene = new THREE.Scene(), px = new Uint8Array(size * size * 4);
		const shoot = (id: string, p: Person, seed: number, bg: string, set: (b: Body) => void) => {
			const b = new Body(p, seed);
			set(b);
			scene.background = new THREE.Color(bg);
			// Stand where the office lighting is good.
			b.root.position.set(0.9, 0, -1.6);
			scene.add(b.root);
			for (let i = 0; i < 40; i++) b.update(0.03, cam);
			b.root.updateWorldMatrix(true, true);
			const c = b.headCenter();
			cam.position.set(c.x, c.y + 0.02, c.z + 1.28 * p.look.height);
			cam.lookAt(c.x, c.y - 0.005, c.z);
			r.setRenderTarget(rt); r.clear(); r.render(scene, cam);
			r.readRenderTargetPixels(rt, 0, 0, size, size, px);
			const [cv, x] = canvas(size, size), img = x.createImageData(size, size);
			for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
			for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
			x.putImageData(img, 0, 0);
			this.portraits.set(id, cv);
			b.dispose();
		};
		const seeds: Record<string, number> = { kenneth: 5, gunilla: 18, magnus: 31, jessica: 44, svenake: 57, ulf: 70, patrik: 83, birgitta: 96, goran: 109 };
		for (const p of Object.values(PEOPLE)) shoot(p.id, p, seeds[p.id], p.friendly ? '#a8574a' : '#4a7078', b => { b.lookYaw = 0.22; b.lookPitch = 0; });
		shoot('goran-hurt', PEOPLE.goran, 109, '#8a6a4a', b => { b.mood = 'hurt'; b.bonk(); });
		const you: Person = { ...PEOPLE.kenneth, id: 'you', look: YOU }, bg = '#3a4a52';
		shoot('you0', you, 222, bg, b => { b.lookYaw = 0; });
		shoot('you1', you, 222, bg, b => { b.lookYaw = -0.5; });
		shoot('you2', you, 222, bg, b => { b.lookYaw = 0.5; });
		shoot('you3', you, 222, bg, b => { b.mood = 'hurt'; });
		shoot('you4', you, 222, bg, b => { b.talking = true; b.lookPitch = -0.12; });
		shoot('you5', you, 222, bg, b => { b.mood = 'dizzy'; });
		r.setRenderTarget(null);
		rt.dispose();
		this.hud.setFaces([0, 1, 2, 3, 4, 5].map(i => this.portraits.get(`you${i}`)!));
	}

	portrait(x: CanvasRenderingContext2D, id: string, px: number, py: number, w: number, h: number) {
		const c = this.portraits.get(id);
		if (!c) return;
		x.fillStyle = '#222'; x.fillRect(px - 2, py - 2, w + 4, h + 4);
		x.drawImage(c, px, py, w, h);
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
		if (!this.game.running || this.paused) return;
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
		this.audio.music.start(this.audio.music.bpm, this.audio.music.heat);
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
			if (this.menuOpen) { if (r) { ui.down = r.id; this.drawT = 0; if (this.touch) { r.act(); ui.down = ''; } } return; }
			if (r) { ui.down = r.id; r.act(); return; }
			if (!this.hammer.ready || !this.game.running) return;
			const glass = this.monitor.over(this.aim, this.view.camera);
			if (glass) {
				// Percussive maintenance.
				this.audio.whoosh(-0.3);
				this.hammer.swing(this.view.camera.worldToLocal(glass.clone().add(new THREE.Vector3(0, 0.05, 0.07))), () => { this.audio.thunk(-0.3); this.audio.static(); this.monitor.smack(); });
				return;
			}
			this.game.swing(this.aim);
		});
		addEventListener('pointerup', () => {
			if (!ui.down) return;
			const id = ui.down;
			ui.down = '';
			if (!this.menuOpen || this.touch) return;
			const p = this.monitor.pointer(this.aim, this.view.camera), r = p && ui.at(p.x, p.y);
			if (r?.id === id) r.act();
		});
		v.addEventListener('contextmenu', e => { e.preventDefault(); this.game.drinkCoffee(); });
		addEventListener('keydown', e => this.key(e));
		addEventListener('resize', () => this.view.resize());
		addEventListener('blur', () => this.pause());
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
		if (k === 'ArrowDown' || k === 'ArrowRight' || (k === 'Tab' && !e.shiftKey)) ui.move(1);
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
		cam.position.lerpVectors(sit, near.pos, z);
		cam.lookAt(look.lerp(near.target, z));
		if (g.shake > 0 && !this.paused) { const s = g.shake * g.shake * 0.018; cam.position.x += rand(-s, s); cam.position.y += rand(-s, s); cam.rotation.z += rand(-s, s) * 0.8; }
		cam.updateMatrixWorld(true);

		if (!this.paused) g.update(dt);
		this.office.setCoffee(g.running ? g.coffee : 1);
		if (g.running) this.office.setClock(g.hour);
		this.office.update(dt, !this.save.shake);
		this.hammer.hidden = !playing;
		this.hammer.update(dt, this.aim, this.time);
		this.monitor.update(dt, this.time);

		const post = this.view.post.uniforms;
		const stress = playing && g.running ? clamp((45 - g.patience) / 45) * (0.8 + 0.2 * Math.sin(this.time * 3)) : 0;
		post.uStress.value = damp(post.uStress.value, stress, 5, dt);
		post.uCoffee.value = damp(post.uCoffee.value, playing && g.coffeeLeft > 0 ? 1 : 0, 6, dt);

		// Pointer over the monitor?
		const ui = this.monitor.ui, p = this.touch ? undefined : this.monitor.pointer(this.aim, cam), r = p && ui.at(p.x, p.y);
		const hover = r?.id ?? '';
		if (hover !== ui.hover) { ui.hover = hover; this.drawT = 0; }
		let cur = 'arrow';
		if (r) cur = 'hand';
		else if (playing && g.running && !p) { const t = g.targetAt(this.aim); cur = !t || !t.who.alive ? 'aim' : t.who.person.friendly || g.watched && !t.who.finale ? 'no' : 'hot'; }
		if (cur !== this.cursor) { this.cursor = cur; $('view').style.cursor = this.cursors[cur]; }

		this.drawT -= dt;
		if (this.drawT <= 0) { drawScreen(this); this.monitor.commit(); this.drawT = 1 / 15; }
		this.hud.update(dt, { score: g.score, combo: g.combo, mult: g.mult, patience: g.patience, coffee: g.coffeeLeft > 0 ? g.coffeeLeft / 6 : g.coffee, coffeeOn: g.coffeeLeft > 0, mails: g.inbox.length, answered: g.stats.mails, quota: g.day.quota, clock: g.clock, day: g.overtime ? 'Overtime' : DAYS[g.dayIndex].name, watched: g.watched }, cam);
		this.audio.music.tick();
		this.view.render();
	}
}

const app = new App();
(window as unknown as { drammy: App }).drammy = app;
app.init().catch(e => {
	console.error(e);
	$('boot').innerHTML = '<p>The computer would not start.</p><p>This game needs a browser with WebGL 2.</p>';
});
