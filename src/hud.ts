// Everything drawn over the 3D view: status bar, speech bubbles, comic text and banners.
import * as THREE from 'three';
import { clamp, damp } from './util.ts';

const el = (tag: string, cls = '', parent?: HTMLElement, text = '') => {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text) e.textContent = text;
	parent?.append(e);
	return e;
};

export interface HudState { score: number; combo: number; mult: number; patience: number; coffee: number; coffeeOn: boolean; mails: number; answered: number; quota: number; clock: string; day: string; watched: boolean }

interface Bubble { below: boolean; e: HTMLElement; at: () => THREE.Vector3; left: number }

export class Hud {
	private root = document.getElementById('hud')!;
	private layer = document.getElementById('overlay')!;
	private f: Record<string, HTMLElement> = {};
	private face: HTMLCanvasElement;
	private shown = 0;
	private bubbles = new Map<object, Bubble>();
	private bannerEl: HTMLElement;
	private bannerLeft = 0;
	private faces: HTMLCanvasElement[] = [];
	private mood = 0;
	private moodLeft = 0;
	private glance = 0;
	private glanceLeft = 0;
	private lastFace = -1;
	private live: HTMLElement;

	constructor(onCoffee: () => void, onPause: () => void) {
		const cell = (cls: string, label: string) => { const c = el('div', `cell ${cls}`, this.root); el('span', 'label', c, label); return c; };
		const score = cell('score', 'Score');
		this.f.score = el('b', 'lcd', score, '0');
		const combo = cell('combo', 'Combo');
		this.f.combo = el('b', 'lcd', combo, 'x1');
		const mail = cell('mail', 'Mail');
		this.f.mail = el('b', 'lcd', mail, '0/0');
		const fc = el('div', 'cell face', this.root);
		this.face = el('canvas', '', fc) as HTMLCanvasElement;
		this.face.width = 96; this.face.height = 96;
		const pat = cell('patience', 'Patience');
		this.f.pat = el('i', '', el('div', 'meter', pat));
		const cof = el('button', 'cell coffee', this.root) as HTMLButtonElement;
		cof.type = 'button';
		el('span', 'label', cof, 'Coffee');
		this.f.cof = el('i', '', el('div', 'meter', cof));
		this.f.cofHint = el('span', 'hint', cof, 'SPACE');
		cof.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); onCoffee(); });
		const clock = cell('clock', 'Monday');
		this.f.day = clock.querySelector('.label') as HTMLElement;
		this.f.clock = el('b', 'lcd', clock, '08:00');
		const pause = el('button', 'cell pause', this.root, 'II') as HTMLButtonElement;
		pause.type = 'button';
		pause.setAttribute('aria-label', 'Pause');
		pause.addEventListener('click', () => { onPause(); pause.blur(); });
		this.f.coffee = cof;
		this.bannerEl = el('div', 'banner', this.layer);
		this.live = el('div', 'sr', this.layer);
		this.live.setAttribute('aria-live', 'polite');
	}

	setFaces(c: HTMLCanvasElement[]) { this.faces = c; this.lastFace = -1; }
	/** For screen readers only. */
	announce(text: string) { this.live.textContent = text; }
	show(on: boolean) { this.root.hidden = !on; if (!on) this.clear(); }
	/** Height of the status bar in CSS pixels. */
	get height() { return this.root.hidden ? 0 : this.root.offsetHeight; }

	clear() {
		for (const b of this.bubbles.values()) b.e.remove();
		this.bubbles.clear();
		this.layer.querySelectorAll('.pop').forEach(e => e.remove());
		this.bannerLeft = 0;
		this.bannerEl.className = 'banner';
	}

	/** 1 = ouch, 2 = cheering, 3 = dizzy. */
	react(mood: number, secs: number) { this.mood = mood; this.moodLeft = secs; }

	resetScore() { this.shown = 0; }

	update(dt: number, s: HudState, cam: THREE.Camera) {
		if (!this.root.hidden) {
			this.shown = Math.abs(s.score - this.shown) < 1 ? s.score : damp(this.shown, s.score, 12, dt);
			const set = (k: string, v: string) => { if (this.f[k].textContent !== v) this.f[k].textContent = v; };
			set('score', String(Math.round(this.shown)));
			set('combo', s.combo > 1 ? `${s.combo} x${s.mult}` : `x${s.mult}`);
			set('mail', s.quota ? `${s.answered}/${s.quota}` : String(s.answered));
			set('clock', s.clock);
			set('day', s.day);
			this.f.pat.style.transform = `scaleX(${clamp(s.patience / 100)})`;
			this.f.pat.dataset.level = s.patience < 28 ? 'low' : s.patience < 60 ? 'mid' : 'ok';
			this.f.cof.style.transform = `scaleX(${clamp(s.coffee)})`;
			this.f.coffee.classList.toggle('ready', s.coffee >= 1 && !s.coffeeOn);
			this.f.coffee.classList.toggle('on', s.coffeeOn);
			this.f.mail.classList.toggle('warn', s.mails >= 5);
			this.f.combo.classList.toggle('hot', s.mult >= 2);
			this.moodLeft -= dt;
			this.glanceLeft -= dt;
			if (this.glanceLeft < 0) { this.glance = Math.floor(Math.random() * 3); this.glanceLeft = 0.7 + Math.random() * 1.6; }
			const i = this.moodLeft > 0 ? 2 + this.mood : this.glance;
			const stress = Math.round((1 - clamp(s.patience / 100)) * 8);
			if (this.faces.length && this.lastFace !== i * 10 + stress) {
				this.lastFace = i * 10 + stress;
				const x = this.face.getContext('2d')!;
				x.globalCompositeOperation = 'source-over';
				x.drawImage(this.faces[i], 0, 0, 96, 96);
				x.globalCompositeOperation = 'multiply';
				x.fillStyle = `rgb(255,${255 - stress * 15},${255 - stress * 17})`;
				x.fillRect(0, 0, 96, 96);
				x.globalCompositeOperation = 'source-over';
				// Sweat, one drop per lost temper.
				x.fillStyle = '#9fe0ff';
				for (let d = 0; d < stress - 2; d++) { const px = 22 + ((d * 37) % 54), py = 24 + ((d * 23) % 30); x.fillRect(px, py, 3, 6); x.fillRect(px - 1, py + 3, 5, 3); }
			}
		}
		const W = innerWidth, H = innerHeight, v = new THREE.Vector3();
		for (const [k, b] of this.bubbles) {
			b.left -= dt;
			if (b.left <= 0) { b.e.remove(); this.bubbles.delete(k); continue; }
			v.copy(b.at()).project(cam);
			const half = b.e.offsetWidth / 2, sx = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H;
			const px = clamp(sx, half + 8, W - half - 8), tall = b.e.offsetHeight;
			const py = b.below ? clamp(sy + 16, 16, H * 0.7) : clamp(sy, tall + 16, H * 0.7) - tall - 12;
			b.e.style.transform = `translate(${Math.round(px - half)}px, ${Math.round(py)}px)`;
			b.e.style.setProperty('--tail', `${clamp(sx - px + half, 18, half * 2 - 18)}px`);
		}
		if (this.bannerLeft > 0 && (this.bannerLeft -= dt) <= 0) this.bannerEl.className = 'banner';
	}

	bubble(who: object, name: string, text: string, at: () => THREE.Vector3, secs: number, kind = '') {
		if (this.root.hidden) return;
		this.unbubble(who);
		const e = el('div', `bubble ${kind}`, this.layer);
		el('b', '', e, name);
		e.append(text);
		e.style.transform = 'translate(-999px, 0)';
		this.bubbles.set(who, { e, at, left: secs, below: kind.includes('below') });
	}
	unbubble(who: object) { this.bubbles.get(who)?.e.remove(); this.bubbles.delete(who); }

	pop(text: string, sub: string, p: THREE.Vector3, cam: THREE.Camera, kind = '') {
		if (this.root.hidden) return;
		const v = p.clone().project(cam), e = el('div', `pop ${kind}`, this.layer);
		el('b', '', e, text).dataset.t = text;
		if (sub) el('span', '', e, sub);
		const half = Math.min(innerWidth / 2, e.offsetWidth * 0.56 + 14), x = clamp((v.x * 0.5 + 0.5) * innerWidth, half, innerWidth - half), y = clamp((-v.y * 0.5 + 0.5) * innerHeight, innerHeight * 0.17, innerHeight * 0.72);
		e.style.left = `${x}px`; e.style.top = `${y}px`;
		e.style.setProperty('--tilt', `${(Math.random() - 0.5) * 16}deg`);
		setTimeout(() => e.remove(), 1000);
	}

	/** Right across the room. For when the day is done. */
	shout(text: string, sub: string) {
		const e = el('div', 'pop shout', this.layer);
		el('b', '', e, text).dataset.t = text;
		el('span', '', e, sub);
		setTimeout(() => e.remove(), 2600);
		this.announce(`${text} ${sub}`);
	}

	banner(text: string, secs: number, kind = '') {
		if (this.root.hidden) return;
		this.bannerEl.textContent = text;
		this.bannerEl.className = `banner on ${kind}`;
		this.bannerLeft = secs;
		this.live.textContent = text;
	}
}
