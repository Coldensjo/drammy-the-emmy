// What a person can look like. The face editor, the default cast and share links all use the same list of choices.
// No browser code in here: tools/make-voices.ts loads it too.

export type HairStyle = 'short' | 'buzz' | 'messy' | 'slick' | 'curly' | 'afro' | 'ponytail' | 'bun' | 'bob' | 'long' | 'headscarf' | 'balding' | 'bald';

export interface Look {
	height: number;
	headW: number;
	headH: number;
	jaw: number;
	nose: number;
	belly: number;
	curvy: boolean;
	skin: string;
	blush: number;
	age: number;
	hair: HairStyle;
	/** Also the colour of a headscarf. */
	hairColor: string;
	/** Brows and beard. Differs from the hair when that is dyed or covered. */
	browColor: string;
	brow: number;
	eye: string;
	stubble: number;
	mustache: number;
	beard: number;
	lipstick?: string;
	glasses?: 'round' | 'square' | 'shades';
	/** Bosses wear a jacket over the piké. */
	boss?: boolean;
	/** A customer: holiday shirt instead of a uniform. */
	guest?: boolean;
	shoes: string;
	/** Index into VOICES. */
	voice: number;
}

export interface Choice { name: string; set: Partial<Look>; swatch?: string }
export interface Option { id: string; label: string; choices: Choice[] }

const color = (name: string, hairColor: string, browColor = hairColor): Choice => ({ name, set: { hairColor, browColor }, swatch: hairColor });
const skin = (name: string, c: string, blush: number): Choice => ({ name, set: { skin: c, blush }, swatch: c });
const eye = (name: string, c: string): Choice => ({ name, set: { eye: c }, swatch: c });

/** Share links store positions in these lists, so add new choices at the end and never reorder. */
export const OPTIONS: Option[] = [
	{ id: 'hair', label: 'Hair', choices: ([['Short', 'short'], ['Buzz cut', 'buzz'], ['Messy', 'messy'], ['Slicked back', 'slick'], ['Curly', 'curly'], ['Afro', 'afro'], ['Ponytail', 'ponytail'], ['Bun', 'bun'], ['Bob', 'bob'], ['Long', 'long'], ['Headscarf', 'headscarf'], ['Thinning', 'balding'], ['Bald', 'bald']] as const).map(([name, hair]) => ({ name, set: { hair } })) },
	{
		id: 'color', label: 'Colour', choices: [
			color('Black', '#1d1714'), color('Dark brown', '#3a261a'), color('Brown', '#5f4029'), color('Light brown', '#8d6540'), color('Blonde', '#e2bd62', '#a98242'), color('Platinum', '#efe2bd', '#b39d6c'),
			color('Red', '#a8482a', '#8a3d24'), color('Grey', '#a29e98', '#77736d'), color('White', '#e6e3dc', '#b3afa7'), color('Navy', '#26345e', '#2a1c14'), color('Blue', '#3f78c8', '#2a1c14'), color('Pink', '#e07aa8', '#5f4029'), color('Purple', '#7a4aa0', '#2a1c14'), color('Green', '#4f9a68', '#2a1c14'),
		],
	},
	{ id: 'skin', label: 'Skin', choices: [skin('Tone 1', '#f0cbb0', 0.7), skin('Tone 2', '#e3b494', 0.6), skin('Tone 3', '#d3a07c', 0.45), skin('Tone 4', '#bd8761', 0.35), skin('Tone 5', '#9d6a47', 0.25), skin('Tone 6', '#7b4f34', 0.2), skin('Tone 7', '#593722', 0.15)] },
	{ id: 'eyes', label: 'Eyes', choices: [eye('Blue', '#4a86b8'), eye('Green', '#5a8a5c'), eye('Grey', '#76868f'), eye('Hazel', '#8a6a35'), eye('Brown', '#6a4426'), eye('Dark brown', '#3a2416')] },
	{ id: 'glasses', label: 'Glasses', choices: [{ name: 'None', set: { glasses: undefined } }, { name: 'Square', set: { glasses: 'square' } }, { name: 'Round', set: { glasses: 'round' } }, { name: 'Shades', set: { glasses: 'shades' } }] },
	{
		id: 'beard', label: 'Beard', choices: [
			{ name: 'None', set: { stubble: 0, mustache: 0, beard: 0 } }, { name: 'Stubble', set: { stubble: 0.6, mustache: 0, beard: 0 } }, { name: 'Moustache', set: { stubble: 0.25, mustache: 1, beard: 0 } },
			{ name: 'Short beard', set: { stubble: 0.8, mustache: 0, beard: 0.45 } }, { name: 'Full beard', set: { stubble: 0.7, mustache: 0.8, beard: 1 } },
		],
	},
	{ id: 'makeup', label: 'Make-up', choices: [{ name: 'None', set: { lipstick: undefined, brow: 1.05 } }, { name: 'Natural', set: { lipstick: '#b9686a', brow: 0.75 } }, { name: 'Red lips', set: { lipstick: '#c22f3a', brow: 0.75 } }, { name: 'Dark lips', set: { lipstick: '#6d2338', brow: 0.75 } }] },
	{ id: 'face', label: 'Face', choices: [{ name: 'Oval', set: { headW: 0.98, headH: 1, jaw: 0.95 } }, { name: 'Round', set: { headW: 1.08, headH: 0.96, jaw: 1 } }, { name: 'Square', set: { headW: 1.04, headH: 0.99, jaw: 1.16 } }, { name: 'Narrow', set: { headW: 0.92, headH: 1.04, jaw: 0.92 } }, { name: 'Heart', set: { headW: 1, headH: 0.99, jaw: 0.84 } }] },
	{ id: 'nose', label: 'Nose', choices: [{ name: 'Small', set: { nose: 0.72 } }, { name: 'Medium', set: { nose: 0.98 } }, { name: 'Large', set: { nose: 1.35 } }] },
	{ id: 'age', label: 'Age', choices: [{ name: 'Young', set: { age: 0.05 } }, { name: 'Middle', set: { age: 0.4 } }, { name: 'Older', set: { age: 0.85 } }] },
	{ id: 'build', label: 'Build', choices: [{ name: 'Slim', set: { belly: 0, curvy: false } }, { name: 'Medium', set: { belly: 0.35, curvy: false } }, { name: 'Big', set: { belly: 0.9, curvy: false } }, { name: 'Slim, curvy', set: { belly: 0, curvy: true } }, { name: 'Curvy', set: { belly: 0.3, curvy: true } }, { name: 'Big, curvy', set: { belly: 0.8, curvy: true } }] },
	{ id: 'height', label: 'Height', choices: [{ name: 'Short', set: { height: 0.93 } }, { name: 'Medium', set: { height: 0.99 } }, { name: 'Tall', set: { height: 1.05 } }] },
	{ id: 'voice', label: 'Voice', choices: [0, 1, 2, 3, 4, 5].map(voice => ({ name: `Voice ${voice + 1}`, set: { voice } })) },
];

/** One choice name per option. */
export type Style = Record<string, string>;

const at = (o: Option, name: string | undefined) => o.choices.findIndex(c => c.name === name);

/** Fills in whatever is missing or no longer exists. Saved styles can be old or damaged. */
export function complete(style: unknown, fallback: Style): Style {
	const s = (style && typeof style === 'object' ? style : {}) as Style, out: Style = {};
	for (const o of OPTIONS) out[o.id] = at(o, s[o.id]) >= 0 ? s[o.id] : fallback[o.id];
	return out;
}

export function buildLook(style: Style, extra: Partial<Look> = {}): Look {
	const look = { shoes: '#1a1a1d' } as Look;
	for (const o of OPTIONS) Object.assign(look, (o.choices[at(o, style[o.id])] ?? o.choices[0]).set);
	return Object.assign(look, extra);
}

export function step(style: Style, id: string, by: number): Style {
	const o = OPTIONS.find(k => k.id === id)!, n = o.choices.length;
	return { ...style, [id]: o.choices[(at(o, style[id]) + by + n) % n].name };
}

export function randomStyle(): Style {
	const s: Style = {};
	for (const o of OPTIONS) s[o.id] = o.choices[Math.floor(Math.random() * o.choices.length)].name;
	// A coin toss keeps full beards with dark lips rare enough to stay funny.
	if (Math.random() < 0.85) s[Math.random() < 0.5 ? 'beard' : 'makeup'] = 'None';
	if (Math.random() < 0.5) s.glasses = 'None';
	return s;
}

/** One character per choice, people in cast order. */
export const encode = (styles: Style[]) => '1' + styles.map(s => OPTIONS.map(o => Math.max(0, at(o, s[o.id])).toString(36)).join('')).join('');

export function decode(code: string, people: number): Style[] | undefined {
	if (code[0] !== '1' || code.length !== 1 + people * OPTIONS.length) return undefined;
	const out: Style[] = [];
	for (let p = 0; p < people; p++) {
		const s: Style = {};
		for (const [i, o] of OPTIONS.entries()) {
			const c = o.choices[parseInt(code[1 + p * OPTIONS.length + i], 36)];
			if (!c) return undefined;
			s[o.id] = c.name;
		}
		out.push(s);
	}
	return out;
}
