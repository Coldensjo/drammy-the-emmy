// Progress lives in this browser. Every access can fail (private windows, blocked storage), so nothing depends on it.
import type { Style } from './looks.ts';
import type { Quality } from './render.ts';

export type Grade = 'IG' | 'G' | 'VG' | 'MVG';
export interface Score { name: string; score: number }
export interface Save {
	v: 1;
	/** Highest day index that may be started, 0 to 4. 5 means the week has been finished. */
	unlocked: number;
	grades: (Grade | null)[];
	best: number[];
	overtime: Score[];
	hammer: string;
	name: string;
	sound: number;
	music: number;
	quality: Quality;
	shake: boolean;
	/** Changed staff photos only, by person id. */
	styles: Record<string, Style>;
}

const KEY = 'drammy-the-emmy';
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const fresh = (): Save => ({
	v: 1, unlocked: 0, grades: [null, null, null, null, null], best: [0, 0, 0, 0, 0],
	overtime: [{ name: 'NERKO', score: 60000 }, { name: 'TUKA', score: 35000 }, { name: 'TINA', score: 20000 }, { name: 'JOCKE', score: 10000 }, { name: 'ROBO-9', score: 100 }],
	hammer: 'mallet', name: 'EMMY', sound: 0.8, music: 0.5, quality: 'classic', shake: !calm, styles: {},
});

/** The house scores used to belong to people who no longer work here. */
const REPLACED: Record<string, string> = { 'GÖRAN 60000': 'NERKO', 'SVEN-ÅKE 35000': 'TUKA', 'GUNILLA 20000': 'TINA', 'KENNETH 10000': 'JOCKE', 'LILL-MAGNUS 100': 'ROBO-9' };

export function load(): Save {
	const base = fresh();
	try {
		const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null;
		if (raw && raw.v === 1) {
			const s = { ...base, ...raw };
			s.overtime = s.overtime.map(r => ({ ...r, name: REPLACED[`${r.name} ${r.score}`] ?? r.name }));
			if (!s.styles || typeof s.styles !== 'object') s.styles = {};
			return s;
		}
	} catch { /* start fresh */ }
	return base;
}

export function store(s: Save) {
	try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* play on without saving */ }
}
