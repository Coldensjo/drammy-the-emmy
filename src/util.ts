export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const rand = (a = 1, b?: number) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

export function shuffle<T>(a: T[]): T[] {
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}

export function weighted<K extends string>(w: Partial<Record<K, number>>): K {
	const e = Object.entries(w) as [K, number][];
	let r = Math.random() * e.reduce((s, [, v]) => s + v, 0);
	for (const [k, v] of e) if ((r -= v) <= 0) return k;
	return e[e.length - 1][0];
}

/** Small seeded generator, so textures look the same on every start. */
export function rng(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function hex(c: string): [number, number, number] {
	const n = parseInt(c.slice(1), 16);
	return [n >> 16, (n >> 8) & 255, n & 255];
}

/** Multiplies a colour (k < 1 darkens, k > 1 lightens) and returns css rgba. */
export function shade(c: string, k: number, a = 1): string {
	const [r, g, b] = hex(c).map(v => Math.round(clamp(k <= 1 ? v * k : v + (255 - v) * (k - 1), 0, 255)));
	return `rgba(${r},${g},${b},${a})`;
}

export function mix(a: string, b: string, t: number): string {
	const x = hex(a), y = hex(b);
	return '#' + x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, '0')).join('');
}
