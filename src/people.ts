// The cast: who they are, how they look, how they sound and what they want from you.
// tools/make-voices.ts reads this file too, so keep it free of browser and three.js code.

export interface Line {
	/** Shown in the speech bubble. */
	text: string;
	/** What the synthesizer reads, when it differs from the bubble. */
	say?: string;
	/** Spoken by the Swedish voice. */
	sv?: boolean;
}

export type HairStyle = 'balding' | 'curly' | 'messy' | 'ponytail' | 'slick' | 'combover' | 'bun' | 'short';
export type Outfit = 'shirt' | 'cardigan' | 'hoodie' | 'blazer' | 'vest' | 'tee' | 'suit' | 'apron';

export interface Look {
	height: number;
	headW: number;
	headH: number;
	jaw: number;
	nose: number;
	belly: number;
	skin: string;
	blush: number;
	age: number;
	hair: HairStyle;
	hairColor: string;
	brow: number;
	eye: string;
	stubble: number;
	mustache?: number;
	beard?: number;
	lipstick?: string;
	freckles?: boolean;
	glasses?: 'round' | 'square' | 'shades';
	hardhat?: boolean;
	outfit: Outfit;
	top: string;
	top2: string;
	tie?: string;
	print?: string;
	legs: string;
	skirt?: boolean;
	shoes: string;
}

export interface Person {
	id: string;
	name: string;
	role: string;
	look: Look;
	voice: { variant: string; pitch: number; speed: number; svPitch: number };
	speed: number;
	hp: number;
	points: number;
	/** Never supposed to be hit. */
	friendly?: boolean;
	dodge?: number;
	ask: Line[];
	pain: Line[];
	moan: Line[];
	blurb: string;
	/** Same job, same questions, different face. Keeps identical twins off the floor. */
	doubles?: Partial<Look>[];
}

export const PEOPLE: Record<string, Person> = {
	kenneth: {
		id: 'kenneth', name: 'Kenneth', role: 'Accounting',
		look: {
			height: 1.0, headW: 1.02, headH: 1.0, jaw: 1.05, nose: 1.25, belly: 0.9,
			skin: '#d9a383', blush: 0.5, age: 0.7, hair: 'balding', hairColor: '#6b4a2f', brow: 1.1, eye: '#5b7a8c',
			stubble: 0.35, mustache: 0.8, glasses: 'square', outfit: 'shirt', top: '#a9c3dc', top2: '#8fadcb', tie: '#8a5a2b',
			legs: '#6d6250', shoes: '#3a2a1c',
		},
		voice: { variant: 'm3', pitch: 38, speed: 150, svPitch: 38 }, speed: 1.15, hp: 1, points: 100,
		ask: [
			{ text: 'Do you have a minute?' },
			{ text: 'Did you get my email?' },
			{ text: 'Is the printer out of toner again?' },
			{ text: 'Where are the receipts from 1997?', say: 'Where are the receipts from nineteen ninety seven?' },
			{ text: 'Can you just look at my spreadsheet?' },
			{ text: 'Who took my stapler?' },
		],
		pain: [{ text: 'Aj!', sv: true }, { text: 'Ow!' }, { text: 'Oof!' }],
		moan: [{ text: 'I\'ll send an email instead...' }, { text: 'Ow ow ow... my head...' }, { text: 'That goes in the budget...' }],
		blurb: 'Slow, friendly, endless spreadsheets.',
		doubles: [
			{ hair: 'short', hairColor: '#8d8880', glasses: undefined, mustache: 0, beard: 0.5, stubble: 0.5, top: '#e6d28a', top2: '#d3bb66', tie: '#2f6a46', nose: 1.05, height: 1.03, legs: '#4c4f58' },
			{ hair: 'combover', hairColor: '#2a211b', mustache: 0, belly: 0.25, top: '#e3b3b6', top2: '#cf959a', tie: '#27325a', skin: '#c58f6c', nose: 1.4, headW: 0.95, height: 0.98, legs: '#3b3f4a' },
		],
	},
	gunilla: {
		id: 'gunilla', name: 'Gunilla', role: 'Payroll',
		look: {
			height: 0.94, headW: 1.0, headH: 0.96, jaw: 0.95, nose: 0.95, belly: 0.55,
			skin: '#e0b096', blush: 0.7, age: 0.85, hair: 'curly', hairColor: '#a9a39a', brow: 0.6, eye: '#5f7d5a',
			stubble: 0, lipstick: '#b5484f', glasses: 'round', outfit: 'cardigan', top: '#7a4b80', top2: '#e8dcc4',
			legs: '#4b4458', skirt: true, shoes: '#2d2630',
		},
		voice: { variant: 'f4', pitch: 48, speed: 145, svPitch: 75 }, speed: 1.05, hp: 1, points: 100,
		ask: [
			{ text: 'Sorry to bother you, but...' },
			{ text: 'It says "press any key". Which one?', say: 'It says, press any key. Which one?' },
			{ text: 'Did you hand in your time report?' },
			{ text: 'The coffee machine is blinking.' },
			{ text: 'Can you print the internet for me?' },
			{ text: 'I deleted Google. Is that bad?' },
		],
		pain: [{ text: 'Oj!', sv: true }, { text: 'Ouch!' }, { text: 'Aj aj!', sv: true }],
		moan: [{ text: 'Uff... where are my pills?' }, { text: 'Herregud...', sv: true }, { text: 'I will ask someone else...' }],
		blurb: 'Has never found the "any" key.',
		doubles: [
			{ hair: 'bun', hairColor: '#3b2a20', glasses: undefined, top: '#3f7f6a', top2: '#f0e3d0', legs: '#5a4636', skin: '#d6a27e', age: 0.6, belly: 0.3, height: 0.96 },
			{ hair: 'curly', hairColor: '#a24a2a', glasses: 'square', top: '#c9742e', top2: '#f3ecd8', legs: '#34495a', age: 0.7, belly: 0.75, headW: 1.06 },
		],
	},
	magnus: {
		id: 'magnus', name: 'Lill-Magnus', role: 'Intern',
		look: {
			height: 0.8, headW: 1.02, headH: 1.0, jaw: 0.86, nose: 0.75, belly: 0,
			skin: '#eec0a4', blush: 0.8, age: 0, hair: 'messy', hairColor: '#d6b25e', brow: 0.7, eye: '#3f7fb0',
			stubble: 0, freckles: true, outfit: 'hoodie', top: '#4f9a5a', top2: '#3b7a46', print: 'INTERN',
			legs: '#5877a0', shoes: '#e8e8e8',
		},
		voice: { variant: 'm7', pitch: 88, speed: 185, svPitch: 95 }, speed: 1.9, hp: 1, points: 120,
		ask: [
			{ text: 'What does this button do?' },
			{ text: 'Are you busy?' },
			{ text: 'What\'s a fax?' },
			{ text: 'Can I shadow you today?' },
			{ text: 'Why do you have a hammer?' },
			{ text: 'Is it lunch yet?' },
		],
		pain: [{ text: 'Aj!', sv: true }, { text: 'Ow!' }, { text: 'Hey!' }],
		moan: [{ text: 'Is this part of the internship?' }, { text: 'I\'m telling my mum...' }, { text: 'I see three of you...' }],
		blurb: 'Quick. Sometimes under your desk.',
		doubles: [
			{ hair: 'curly', hairColor: '#1b1512', skin: '#8a5a3c', top: '#c8402f', top2: '#9c2f22', freckles: false, eye: '#4a3020', legs: '#3b3b44', height: 0.83 },
			{ hair: 'ponytail', hairColor: '#7a4a2a', top: '#7a55b0', top2: '#5d3f8c', legs: '#2f3b52', height: 0.79, jaw: 0.82 },
		],
	},
	jessica: {
		id: 'jessica', name: 'Jessica', role: 'Marketing',
		look: {
			height: 0.99, headW: 0.94, headH: 1.0, jaw: 0.86, nose: 0.8, belly: 0,
			skin: '#e8b795', blush: 0.6, age: 0.15, hair: 'ponytail', hairColor: '#c9963f', brow: 0.7, eye: '#4a90a0',
			stubble: 0, lipstick: '#c4303a', outfit: 'blazer', top: '#c23b3b', top2: '#f2eee6',
			legs: '#2c2c38', shoes: '#16161c',
		},
		voice: { variant: 'f2', pitch: 62, speed: 215, svPitch: 85 }, speed: 2.9, hp: 1, points: 160,
		ask: [
			{ text: 'Quick question!' },
			{ text: 'Can we make the logo bigger?' },
			{ text: 'Two seconds, I promise!' },
			{ text: 'I need it yesterday!' },
			{ text: 'Can it go viral before lunch?' },
			{ text: 'Do you do TikTok?', say: 'Do you do tick tock?' },
		],
		pain: [{ text: 'Aj!', sv: true }, { text: 'Oh!' }, { text: 'My hair!' }],
		moan: [{ text: 'This is so off-brand...' }, { text: 'Ow... I\'m pivoting...' }, { text: 'Hashtag headache...' }],
		blurb: 'Runs. Always runs.',
		doubles: [{ hairColor: '#2a1c16', skin: '#c48b66', top: '#1f8a86', legs: '#3c3c46', eye: '#4a3522' }],
	},
	svenake: {
		id: 'svenake', name: 'Sven-Åke', role: 'Facilities',
		look: {
			height: 1.03, headW: 1.08, headH: 1.0, jaw: 1.15, nose: 1.35, belly: 0.75,
			skin: '#cf9070', blush: 0.8, age: 0.6, hair: 'short', hairColor: '#7d5a38', brow: 1.4, eye: '#6a6f55',
			stubble: 0.7, beard: 0.7, hardhat: true, outfit: 'vest', top: '#ee7a1c', top2: '#38445c',
			legs: '#3c4658', shoes: '#4d3a22',
		},
		voice: { variant: 'm1', pitch: 18, speed: 135, svPitch: 15 }, speed: 1.0, hp: 2, points: 220,
		ask: [
			{ text: 'I need to drill here. All day.' },
			{ text: 'Are you using this wall?' },
			{ text: 'Is it you who has the leak?' },
			{ text: 'Who parked in my spot?' },
			{ text: 'Can you hold this ladder?' },
		],
		pain: [{ text: 'Aj som...!', say: 'Aj som!', sv: true }, { text: 'Oof!' }, { text: 'Argh!' }],
		moan: [{ text: 'Should have kept the helmet...' }, { text: 'Workplace accident...' }, { text: 'Aj aj aj...', sv: true }],
		blurb: 'Hard hat. Needs two hits.',
		doubles: [{ hairColor: '#26201c', beard: 0, stubble: 0.9, mustache: 1.2, skin: '#b9805c', belly: 0.35, height: 1.0 }],
	},
	ulf: {
		id: 'ulf', name: 'Ulf', role: 'IT',
		look: {
			height: 1.0, headW: 1.0, headH: 1.02, jaw: 1.0, nose: 1.1, belly: 0.5,
			skin: '#e2bda6', blush: 0.25, age: 0.3, hair: 'ponytail', hairColor: '#3a2c22', brow: 1.2, eye: '#61554a',
			stubble: 0.3, beard: 0.9, glasses: 'round', outfit: 'tee', top: '#23252b', top2: '#17181c', print: 'sudo\nno',
			legs: '#4a4b42', shoes: '#26262a',
		},
		voice: { variant: 'm5', pitch: 30, speed: 155, svPitch: 30 }, speed: 1.0, hp: 1, points: 170,
		ask: [
			{ text: 'Have you tried turning it off and on?' },
			{ text: 'Who unplugged the server?' },
			{ text: 'What\'s your password?' },
			{ text: 'I\'m just pulling a cable.' },
			{ text: 'Did you install a toolbar?' },
		],
		pain: [{ text: 'Aj!', sv: true }, { text: 'Ow!' }, { text: 'Segfault!', say: 'Seg fault!' }],
		moan: [{ text: 'Rebooting...' }, { text: 'Head not found...' }, { text: 'I\'m closing your ticket...' }],
		blurb: 'Lives in the ceiling. Comes down head first.',
	},
	patrik: {
		id: 'patrik', name: 'Patrik', role: 'Consultant',
		look: {
			height: 1.04, headW: 0.96, headH: 1.03, jaw: 1.12, nose: 0.95, belly: 0,
			skin: '#c98a5e', blush: 0.2, age: 0.2, hair: 'slick', hairColor: '#2a1d15', brow: 1.2, eye: '#4d6b4a',
			stubble: 0.25, glasses: 'shades', outfit: 'suit', top: '#27325a', top2: '#f4f4f6',
			legs: '#27325a', shoes: '#6b3f1e',
		},
		voice: { variant: 'm4', pitch: 45, speed: 175, svPitch: 45 }, speed: 1.5, hp: 1, points: 240, dodge: 1,
		ask: [
			{ text: 'Let\'s circle back on this!' },
			{ text: 'Do you have bandwidth?' },
			{ text: 'What\'s our north star here?' },
			{ text: 'Let\'s align on synergies.' },
			{ text: 'Can we take this offline?' },
		],
		pain: [{ text: 'Ow!' }, { text: 'My face!' }, { text: 'Not billable!' }],
		moan: [{ text: 'I\'m still invoicing this...' }, { text: 'Low-hanging bruise...' }, { text: 'Let\'s... park that...' }],
		blurb: 'Dodges the first swing. Bills you for it.',
	},
	birgitta: {
		id: 'birgitta', name: 'Birgitta', role: 'Fika',
		look: {
			height: 0.93, headW: 1.04, headH: 0.95, jaw: 0.98, nose: 0.9, belly: 0.7,
			skin: '#ebbca0', blush: 1, age: 0.6, hair: 'bun', hairColor: '#b9683a', brow: 0.6, eye: '#5577a8',
			stubble: 0, lipstick: '#c0605e', outfit: 'apron', top: '#5b83b5', top2: '#f6efe0',
			legs: '#3f5678', skirt: true, shoes: '#5a3526',
		},
		voice: { variant: 'f3', pitch: 60, speed: 150, svPitch: 82 }, speed: 1.35, hp: 1, points: 0, friendly: true,
		ask: [
			{ text: 'Fika!', sv: true },
			{ text: 'Kanelbulle?', sv: true },
			{ text: 'You look tired. Have a bun!' },
			{ text: 'Fresh from the oven!' },
		],
		pain: [{ text: 'Men herregud!', sv: true }, { text: 'My buns!' }],
		moan: [{ text: 'No more buns for you...' }, { text: 'Fy skäms!', sv: true }],
		blurb: 'Brings cinnamon buns. Do NOT drämma. Restores patience.',
	},
	goran: {
		id: 'goran', name: 'Göran', role: 'The Boss',
		look: {
			height: 1.06, headW: 1.12, headH: 1.0, jaw: 1.2, nose: 1.4, belly: 1.0,
			skin: '#d98d74', blush: 1, age: 0.9, hair: 'combover', hairColor: '#cfcac2', brow: 1.6, eye: '#50606c',
			stubble: 0.1, mustache: 1.5, outfit: 'suit', top: '#55565c', top2: '#eceae2', tie: '#a3202a',
			legs: '#55565c', shoes: '#151515',
		},
		voice: { variant: 'm2', pitch: 12, speed: 130, svPitch: 8 }, speed: 0.95, hp: 1, points: 0, friendly: true,
		ask: [
			{ text: 'Working hard, I hope?' },
			{ text: 'How are the numbers?' },
			{ text: 'Is that a hammer?' },
			{ text: 'Looks busy. Good.' },
		],
		pain: [{ text: 'WHAT?!', say: 'What?!' }, { text: 'My office! NOW!', say: 'My office! Now!' }, { text: 'AJ!', say: 'Aj!', sv: true }, { text: 'Oof!' }],
		moan: [{ text: 'This goes in your file...' }, { text: 'HR will hear about this...', say: 'H R will hear about this...' }],
		blurb: 'Do NOT drämma. And don\'t let him see you do it.',
	},
};

/** Göran's lines when he finally deserves it, Friday at 16:45. */
export const FINALE_LINES: Line[] = [
	{ text: 'I need you to work this weekend.' },
	{ text: 'It\'s only Saturday. And Sunday.' },
	{ text: 'We are like a family here!' },
	{ text: 'There will be pizza!' },
	{ text: 'Fine! FINE! Take the weekend!', say: 'Fine! Fine! Take the weekend!' },
];

export const SYSTEM_LINES: Record<string, Line> = {
	title: { text: 'Drämmy the Emmy!', say: 'Drämmi de Emmi!', sv: true },
	mail: { text: 'Du har fått post!', sv: true },
	day0: { text: 'Måndag', sv: true },
	day1: { text: 'Tisdag', sv: true },
	day2: { text: 'Onsdag', sv: true },
	day3: { text: 'Torsdag', sv: true },
	day4: { text: 'Fredag!', sv: true },
	overtime: { text: 'Övertid!', sv: true },
	IG: { text: 'Icke godkänd.', sv: true },
	G: { text: 'Godkänd.', sv: true },
	VG: { text: 'Väl godkänd!', sv: true },
	MVG: { text: 'Mycket väl godkänd!', sv: true },
	weekend: { text: 'Trevlig helg!', sv: true },
	coffee: { text: 'Kaffe!', sv: true },
};

export interface VoiceClip { id: string; text: string; variant: string; pitch: number; speed: number; sv: boolean }

/** Every clip the game can play, with stable ids. */
export function allClips(): VoiceClip[] {
	const out: VoiceClip[] = [];
	const push = (id: string, l: Line, v: Person['voice']) => out.push({
		id, text: l.say ?? l.text, variant: v.variant, pitch: l.sv ? v.svPitch : v.pitch, speed: v.speed, sv: !!l.sv,
	});
	for (const p of Object.values(PEOPLE)) {
		p.ask.forEach((l, i) => push(`${p.id}.ask.${i}`, l, p.voice));
		p.pain.forEach((l, i) => push(`${p.id}.pain.${i}`, l, p.voice));
		p.moan.forEach((l, i) => push(`${p.id}.moan.${i}`, l, p.voice));
	}
	FINALE_LINES.forEach((l, i) => push(`goran.finale.${i}`, l, PEOPLE.goran.voice));
	for (const [k, l] of Object.entries(SYSTEM_LINES)) push(`sys.${k}`, l, { variant: 'f2', pitch: 60, speed: 150, svPitch: 60 });
	return out;
}
