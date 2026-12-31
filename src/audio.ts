// Sound effects and lift music are synthesized live. Voices come from one mp3 made by tools/make-voices.ts.
import { clamp, pick, rand, rng } from './util.ts';

declare global { interface Window { DRAMMY_VOICES: { index: Record<string, [number, number]>; mp3: string } } }

export type HammerSound = 'wood' | 'steel' | 'squeak' | 'gold';

export class Audio {
	ctx?: AudioContext;
	private master!: GainNode;
	private sfx!: GainNode;
	private voice!: GainNode;
	private musicBus!: GainNode;
	private noise!: AudioBuffer;
	private voices?: AudioBuffer;
	private volumes = { sound: 0.8, music: 0.5 };
	private live = new Map<string, AudioBufferSourceNode>();
	music = new Music(this);

	/** Must be called from a click or key press. */
	async start() {
		if (this.ctx) { await this.ctx.resume().catch(() => { }); return; }
		const c = this.ctx = new AudioContext({ latencyHint: 'interactive' });
		this.master = c.createGain();
		const limit = c.createDynamicsCompressor();
		limit.threshold.value = -9; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.12;
		this.master.connect(limit).connect(c.destination);
		this.sfx = c.createGain(); this.voice = c.createGain(); this.musicBus = c.createGain();
		// Voices get a cheap-office-room slapback.
		const d = c.createDelay(0.2), dg = c.createGain(), lp = c.createBiquadFilter();
		d.delayTime.value = 0.047; dg.gain.value = 0.17; lp.type = 'lowpass'; lp.frequency.value = 2200;
		this.voice.connect(d).connect(lp).connect(dg).connect(this.master);
		for (const g of [this.sfx, this.voice, this.musicBus]) g.connect(this.master);
		this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
		const n = this.noise.getChannelData(0);
		for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
		this.setVolumes(this.volumes.sound, this.volumes.music);
		this.hum();
		const raw = atob(window.DRAMMY_VOICES.mp3), bytes = new Uint8Array(raw.length);
		for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
		c.decodeAudioData(bytes.buffer).then(b => { this.voices = b; this.onVoices?.(); }, e => console.warn('voices unavailable', e));
	}
	onVoices?: () => void;

	setVolumes(sound: number, music: number) {
		this.volumes = { sound, music };
		if (!this.ctx) return;
		this.sfx.gain.value = sound * 0.9;
		this.voice.gain.value = sound * 1.15;
		this.musicBus.gain.value = music * 0.5;
	}

	suspend() { void this.ctx?.suspend().catch(() => { }); }
	resume() { void this.ctx?.resume().catch(() => { }); }
	get now() { return this.ctx?.currentTime ?? 0; }

	private pan(x: number, dest: AudioNode) {
		const p = this.ctx!.createStereoPanner();
		p.pan.value = clamp(x, -1, 1) * 0.8;
		p.connect(dest);
		return p;
	}

	tone(f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine', at = 0, pan = 0, bus: AudioNode = this.sfx) {
		if (!this.ctx) return;
		const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
		o.type = type;
		o.frequency.setValueAtTime(Math.max(1, f0), t);
		o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		o.connect(g).connect(pan ? this.pan(pan, bus) : bus);
		o.start(t); o.stop(t + dur + 0.02);
	}

	hiss(f0: number, f1: number, q: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass', at = 0, pan = 0, bus: AudioNode = this.sfx) {
		if (!this.ctx) return;
		const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
		s.buffer = this.noise; s.loop = true;
		f.type = type; f.Q.value = q;
		f.frequency.setValueAtTime(f0, t);
		f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.01, dur / 4));
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		s.connect(f).connect(g).connect(pan ? this.pan(pan, bus) : bus);
		s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02);
	}

	private hum() {
		const c = this.ctx!, g = c.createGain(), f = c.createBiquadFilter();
		g.gain.value = 0.012; f.type = 'lowpass'; f.frequency.value = 420;
		for (const [hz, type] of [[100, 'sawtooth'], [200.7, 'triangle']] as const) { const o = c.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(f); o.start(); }
		const s = c.createBufferSource(), sf = c.createBiquadFilter(), sg = c.createGain();
		s.buffer = this.noise; s.loop = true; sf.type = 'lowpass'; sf.frequency.value = 260; sg.gain.value = 0.05;
		s.connect(sf).connect(sg).connect(this.sfx); s.start();
		f.connect(g).connect(this.sfx);
	}

	/* ---------------------------------------------------------- game sounds */

	whoosh(pan = 0) { this.hiss(500, 2400, 1.4, 0.13, 0.28, 'bandpass', 0, pan); }

	bonk(kind: HammerSound, pan: number, combo: number, far: number) {
		const p = 1 + Math.min(combo, 14) * 0.022, v = clamp(1.05 - far * 0.05, 0.6, 1);
		this.hiss(1700, 240, 0.8, 0.07, 0.75 * v, 'lowpass', 0, pan);
		this.tone(155 * p, 52, 0.17, 0.85 * v, 'sine', 0, pan);
		if (kind === 'wood') {
			this.tone(640 * p, 400 * p, 0.13, 0.55 * v, 'triangle', 0, pan);
			this.tone(985 * p, 760 * p, 0.07, 0.3 * v, 'sine', 0, pan);
		} else if (kind === 'steel') {
			for (const [f, d] of [[517, 0.5], [1290, 0.38], [2210, 0.26], [3370, 0.16]]) this.tone(f * p, f * p * 0.995, d, 0.2 * v, 'sine', 0, pan);
		} else if (kind === 'squeak') {
			this.tone(720 * p, 1750 * p, 0.075, 0.3 * v, 'square', 0.015, pan);
			this.tone(1750 * p, 560 * p, 0.13, 0.26 * v, 'square', 0.095, pan);
		} else {
			this.tone(640 * p, 420 * p, 0.12, 0.4 * v, 'triangle', 0, pan);
			for (const [i, f] of [1318, 1661, 1976, 2637].entries()) this.tone(f * p, f * p, 0.42, 0.13 * v, 'sine', i * 0.035, pan);
		}
	}

	clang(pan = 0) { for (const f of [820, 1430, 2380]) this.tone(f, f * 0.98, 0.3, 0.24, 'triangle', 0, pan); this.hiss(3000, 900, 1, 0.06, 0.5, 'bandpass', 0, pan); }
	thunk(pan = 0) { this.tone(110, 48, 0.14, 0.6, 'sine', 0, pan); this.hiss(900, 200, 0.7, 0.08, 0.4, 'lowpass', 0, pan); }
	static() { this.hiss(5000, 1200, 0.5, 0.4, 0.3, 'bandpass'); this.tone(90, 45, 0.25, 0.5, 'square'); }
	dodge(pan = 0) { this.tone(300, 1250, 0.18, 0.2, 'sine', 0, pan); }

	door(pan: number, open: boolean) {
		if (open) { this.tone(210, 330, 0.32, 0.045, 'sawtooth', 0, pan); this.hiss(900, 500, 3, 0.1, 0.2, 'bandpass', 0, pan); }
		else { this.tone(95, 50, 0.16, 0.5, 'sine', 0, pan); this.hiss(600, 180, 0.8, 0.11, 0.4, 'lowpass', 0, pan); }
	}
	locker(pan: number) { for (const f of [240, 390, 610]) this.tone(f, f * 0.8, 0.22, 0.13, 'square', 0, pan); this.hiss(2400, 600, 1, 0.16, 0.3, 'bandpass', 0, pan); }
	lift(pan: number) { this.tone(1175, 1175, 0.7, 0.24, 'sine', 0, pan); this.tone(880, 880, 0.9, 0.2, 'sine', 0.2, pan); this.hiss(300, 700, 1.2, 0.6, 0.12, 'bandpass', 0.35, pan); }
	tile(pan: number) { this.hiss(1300, 500, 1, 0.22, 0.4, 'bandpass', 0, pan); this.tone(170, 90, 0.12, 0.35, 'triangle', 0.08, pan); }
	popup(pan: number) { this.tone(240, 760, 0.16, 0.24, 'triangle', 0, pan); }

	mail() { this.tone(784, 784, 0.16, 0.16, 'triangle'); this.tone(1047, 1047, 0.32, 0.16, 'triangle', 0.12); }
	key() { this.hiss(rand(2400, 3800), 1700, 2.4, 0.028, 0.26); }
	good() { [523, 659, 784].forEach((f, i) => this.tone(f, f, 0.16, 0.14, 'triangle', i * 0.06)); }
	bad() { this.tone(196, 185, 0.18, 0.2, 'square'); this.tone(147, 131, 0.34, 0.2, 'square', 0.16); }
	click() { this.hiss(3200, 1900, 3, 0.02, 0.3); }
	coin(step: number) { const f = 660 * Math.pow(2, Math.min(step, 12) / 12); this.tone(f, f, 0.07, 0.1, 'square', 0.03); this.tone(f * 1.5, f * 1.5, 0.2, 0.09, 'square', 0.09); }
	ring() { for (let i = 0; i < 14; i++) this.tone(i % 2 ? 1180 : 940, i % 2 ? 1180 : 940, 0.075, 0.5, 'triangle', i * 0.055, 0.5); }
	sip() { this.hiss(700, 2600, 6, 0.5, 0.3); [392, 494, 587, 784].forEach((f, i) => this.tone(f, f, 0.3, 0.1, 'sine', 0.4 + i * 0.07)); }
	fika() { [659, 784, 988, 1319].forEach((f, i) => this.tone(f, f, 0.3, 0.14, 'sine', i * 0.09)); }
	seen() { this.tone(330, 311, 0.2, 0.22, 'sawtooth'); this.tone(233, 220, 0.5, 0.24, 'sawtooth', 0.18); }
	power() { this.tone(60, 900, 0.5, 0.09, 'sawtooth'); this.hiss(200, 6000, 0.7, 0.5, 0.13); this.tone(1047, 1047, 0.6, 0.1, 'triangle', 0.55); this.tone(1568, 1568, 0.9, 0.1, 'triangle', 0.7); }
	fanfare() { [523, 523, 523, 698, 659, 698, 880].forEach((f, i) => { const at = [0, 0.13, 0.26, 0.4, 0.62, 0.76, 0.9][i]; this.tone(f, f, i === 6 ? 0.9 : 0.18, 0.15, 'square', at); this.tone(f / 2, f / 2, i === 6 ? 0.9 : 0.18, 0.15, 'triangle', at); }); }
	burnout() { [392, 370, 349, 311].forEach((f, i) => this.tone(f, i === 3 ? f * 0.8 : f, i === 3 ? 1.1 : 0.3, 0.17, 'sawtooth', i * 0.32)); }
	/* ------------------------------------------------------------- trouble */

	private loops = new Map<string, GainNode>();
	/** Sounds that go on until told otherwise. Volume 0 is silence. */
	loop(kind: 'fire' | 'foam' | 'gas', vol: number) {
		if (!this.ctx) return;
		const c = this.ctx;
		let g = this.loops.get(kind);
		if (!g) {
			if (vol <= 0) return;
			g = c.createGain();
			g.gain.value = 0;
			const s = c.createBufferSource(), f = c.createBiquadFilter();
			s.buffer = this.noise; s.loop = true;
			[f.type, f.frequency.value, f.Q.value] = { fire: ['lowpass', 520, 0.4] as const, foam: ['highpass', 1500, 0.5] as const, gas: ['bandpass', 5200, 0.9] as const }[kind];
			s.connect(f).connect(g).connect(this.sfx);
			s.start(0, Math.random());
			this.loops.set(kind, g);
		}
		g.gain.setTargetAtTime(vol, c.currentTime, 0.05);
	}
	crackle(pan: number, vol: number) { this.hiss(rand(1400, 4200), rand(700, 1500), 2.5, rand(0.012, 0.04), vol, 'bandpass', 0, pan); }
	/** Smoke detector. Three beeps, then a rest. */
	alarm() { for (let i = 0; i < 3; i++) this.tone(2850, 2850, 0.13, 0.1, 'square', i * 0.24, 0.2); }
	whoof(pan = 0) { this.hiss(240, 1100, 0.6, 0.4, 0.8, 'lowpass', 0, pan); this.tone(90, 42, 0.35, 0.6, 'sine', 0, pan); }
	squeak(pan = 0, vol = 0.12) { const f = rand(2300, 3100); this.tone(f, f * 1.35, 0.06, vol, 'triangle', 0, pan); this.tone(f * 1.2, f * 0.85, 0.09, vol, 'triangle', 0.08, pan); }
	gnaw(pan = 0) { for (let i = 0; i < 4; i++) this.hiss(2600, 1500, 4, 0.025, 0.3, 'bandpass', i * 0.07, pan); }
	cough(pan = 0) { for (let i = 0; i < 2; i++) { this.hiss(1900, 700, 1.6, 0.08, 0.3, 'bandpass', i * 0.17, pan); this.tone(1500, 900, 0.07, 0.1, 'sawtooth', i * 0.17, pan); } }
	creak(pan = 0) { this.tone(130, 84, 0.42, 0.13, 'sawtooth', 0, pan); this.tone(171, 260, 0.3, 0.07, 'sawtooth', 0.16, pan); this.hiss(900, 500, 6, 0.3, 0.2, 'bandpass', 0.05, pan); }
	nail(pan: number, step: number) { const f = 1750 + step * 260; this.tone(f, f * 0.98, 0.16, 0.3, 'triangle', 0, pan); this.tone(f * 2.4, f * 2.3, 0.07, 0.14, 'sine', 0, pan); this.thunk(pan); }
	crash(pan = 0) { this.hiss(1500, 90, 0.6, 0.55, 1, 'lowpass', 0, pan); this.tone(95, 34, 0.4, 0.9, 'sine', 0, pan); for (let i = 1; i < 5; i++) this.tone(rand(180, 420), rand(90, 160), 0.07, 0.3 / i, 'triangle', i * 0.085, pan); }
	grab(metal: boolean) { this.hiss(1200, 2200, 2, 0.07, 0.24); this.tone(metal ? 1150 : 420, metal ? 1080 : 300, metal ? 0.22 : 0.08, metal ? 0.12 : 0.2, 'triangle', 0.04); }

	/* ------------------------------------------------ the very big customer */

	stomp(vol: number) { this.tone(66, 27, 0.42, 1.1 * vol, 'sine'); this.hiss(260, 60, 0.7, 0.2, 0.7 * vol, 'lowpass'); }
	drawer(open: boolean) { this.hiss(open ? 300 : 900, open ? 900 : 300, 1.4, 0.3, 0.34); this.thunk(0.2); }
	boom() { this.hiss(5200, 120, 0.4, 0.5, 1.25, 'lowpass'); this.tone(170, 30, 0.42, 1.25, 'sine'); this.hiss(2600, 900, 0.8, 0.07, 0.8, 'highpass'); this.hiss(900, 160, 0.7, 0.9, 0.16, 'lowpass', 0.09); }
	/** Open, two shells in, shut. Matches the reload animation. */
	reload() { this.tone(520, 300, 0.05, 0.3, 'square'); this.hiss(2600, 1300, 2, 0.05, 0.4); for (const at of [0.42, 0.62]) { this.tone(300, 190, 0.05, 0.3, 'triangle', at); this.hiss(1700, 900, 3, 0.04, 0.3, 'bandpass', at); } this.tone(640, 380, 0.05, 0.34, 'square', 0.98); this.hiss(3000, 1200, 2, 0.06, 0.5, 'bandpass', 0.98); }
	pop(pan = 0) { this.tone(260, 1150, 0.09, 0.5, 'sine', 0, pan); this.tone(900, 340, 0.12, 0.25, 'triangle', 0.07, pan); this.hiss(2400, 700, 1, 0.1, 0.4, 'bandpass', 0, pan); }
	smash(pan = 0) { for (const f of [2100, 2870, 3540, 4300]) this.tone(f, f * 0.96, rand(0.1, 0.32), 0.12, 'sine', rand(0, 0.05), pan); this.hiss(5200, 1600, 0.8, 0.25, 0.6, 'bandpass', 0, pan); this.thunk(pan); }

	clockTick() { this.tone(1500, 1400, 0.035, 0.16, 'square'); }

	/** `bend` starts the clip at a higher rate and lets it sag, which turns "ow" into a proper yelp. */
	say(id: string, o: { pan?: number; vol?: number; rate?: number; bend?: number; channel?: string; delay?: number } = {}): number {
		const e = window.DRAMMY_VOICES.index[id];
		if (!this.ctx || !this.voices || !e) return 0;
		const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + (o.delay ?? 0), rate = o.rate ?? 1;
		s.buffer = this.voices;
		s.playbackRate.setValueAtTime(rate * (o.bend ?? 1), t);
		if (o.bend) s.playbackRate.linearRampToValueAtTime(rate * 0.86, t + e[1]);
		g.gain.value = o.vol ?? 0.9;
		s.connect(g).connect(this.pan(o.pan ?? 0, this.voice));
		s.start(t, e[0], e[1] + 0.09);
		if (o.channel) {
			this.hush(o.channel);
			this.live.set(o.channel, s);
			s.onended = () => { if (this.live.get(o.channel!) === s) this.live.delete(o.channel!); };
		}
		return e[1] / rate;
	}

	hush(channel: string) { const s = this.live.get(channel); if (s) { try { s.stop(); } catch { /* already over */ } this.live.delete(channel); } }

	/** Music plays through its own bus and is not touched by sound volume. */
	get musicOut() { return this.musicBus; }
}

/* ---------------------------------------------------------------------------
   Store bossa. Eight bars of ii-V turnarounds with a wandering vibraphone. */

const CHORDS: { bass: number; fifth: number; notes: number[]; scale: number[] }[] = [
	{ bass: 38, fifth: 45, notes: [53, 57, 60, 64], scale: [62, 64, 65, 69, 72, 74] },
	{ bass: 43, fifth: 38, notes: [53, 57, 59, 64], scale: [62, 64, 67, 69, 71, 74] },
	{ bass: 36, fifth: 43, notes: [52, 55, 59, 62], scale: [62, 64, 67, 71, 72, 76] },
	{ bass: 45, fifth: 40, notes: [55, 58, 61, 64], scale: [61, 64, 67, 69, 70, 73] },
	{ bass: 38, fifth: 45, notes: [53, 57, 60, 64], scale: [65, 69, 72, 74, 76, 77] },
	{ bass: 43, fifth: 38, notes: [53, 57, 59, 65], scale: [65, 67, 71, 74, 76, 77] },
	{ bass: 40, fifth: 47, notes: [55, 59, 62, 66], scale: [64, 67, 69, 71, 74, 76] },
	{ bass: 45, fifth: 43, notes: [55, 59, 61, 65], scale: [65, 67, 69, 71, 73, 74] },
];
const hz = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class Music {
	private step = 0;
	private next = 0;
	private playing = false;
	private r = rng(97);
	private phrase: (number | null)[] = [];
	private last = 3;
	bpm = 118;
	/** 0 to 1: the day gets hectic, and so does the tempo. */
	rush = 0;
	/** 0 = store music, 1 = deadline, 2 = the bosses are coming for your weekend. */
	heat = 0;

	constructor(private a: Audio) { }

	start(bpm: number, heat: number) {
		this.bpm = bpm; this.heat = heat; this.rush = 0;
		if (!this.playing) { this.playing = true; this.next = this.a.now + 0.08; this.step = 0; }
	}
	stop() { this.playing = false; }

	/** Call every frame. Schedules a little ahead of the clock. */
	tick() {
		if (!this.playing || !this.a.ctx || this.a.ctx.state !== 'running') return;
		const now = this.a.now;
		if (this.next < now - 0.3) this.next = now + 0.05;
		while (this.next < now + 0.14) {
			this.play(this.step, this.next - now);
			const s16 = 60 / (this.bpm * (1 + this.rush * 0.2)) / 4;
			this.next += this.step % 2 ? s16 * 0.94 : s16 * 1.06;
			this.step = (this.step + 1) % 128;
		}
	}

	private play(step: number, at: number) {
		const a = this.a, out = a.musicOut, bar = step >> 4, s = step & 15, c = CHORDS[bar], up = this.heat >= 2 ? 1 : 0, tr = (n: number) => hz(n + up * 3);
		if (s === 0) this.compose(c, bar);
		if (s === 0 || s === 8) a.tone(tr(s ? c.fifth : c.bass), tr(s ? c.fifth : c.bass), 0.34, 0.5, 'triangle', at, 0, out);
		if (s === 6 || s === 14) a.tone(tr(s === 14 ? CHORDS[(bar + 1) % 8].bass : c.bass), tr(s === 14 ? CHORDS[(bar + 1) % 8].bass : c.bass), 0.16, 0.34, 'triangle', at, 0, out);
		if ([0, 3, 6, 10, 12].includes((s + (bar % 2) * 2) & 15)) for (const [i, n] of c.notes.entries()) {
			a.tone(tr(n), tr(n), 0.24, 0.085, 'sine', at + i * 0.004, -0.35, out);
			a.tone(tr(n) * 2, tr(n) * 2, 0.09, 0.03, 'triangle', at + i * 0.004, -0.35, out);
		}
		a.hiss(7000, 6000, 1, 0.035, s % 4 === 0 ? 0.11 : 0.055, 'highpass', at, 0.3, out);
		if ([0, 6, 12, 20, 26].includes(step & 31)) { a.tone(1750, 1500, 0.03, 0.16, 'triangle', at, 0.35, out); }
		if (this.heat >= 1) {
			if (s % 8 === 0) a.tone(120, 42, 0.13, 0.55, 'sine', at, 0, out);
			if (s % 8 === 4) a.hiss(1800, 1100, 0.7, 0.1, 0.28, 'bandpass', at, 0, out);
		}
		if (this.heat >= 2 && s % 2 === 0) a.tone(tr(c.bass + 12), tr(c.bass + 12), 0.07, 0.12, 'sawtooth', at, 0, out);
		const n = this.phrase[s];
		if (n != null) {
			a.tone(tr(n), tr(n), 0.5, 0.17, 'sine', at, 0.18, out);
			a.tone(tr(n) * 4, tr(n) * 4, 0.11, 0.045, 'sine', at, 0.18, out);
		}
	}

	private compose(c: typeof CHORDS[number], bar: number) {
		const shapes = [[0, 3, 6, 10], [2, 4, 7, 12, 14], [0, 6, 8, 11], [4, 6, 10], [0, 2, 3, 8]];
		const rhythm = shapes[Math.floor(this.r() * shapes.length)];
		this.phrase = Array(16).fill(null);
		if (bar % 4 === 3 && this.r() < 0.6) return;
		for (const s of rhythm) {
			this.last = clamp(this.last + Math.round((this.r() - 0.5) * 4), 0, c.scale.length - 1);
			this.phrase[s] = c.scale[this.last];
		}
	}
}

export const yelp = () => pick([1.28, 1.36, 1.2, 1.44]);
