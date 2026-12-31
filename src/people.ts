// The cast: who they are, how they look by default, what they get up to and what they say.
// tools/make-voices.ts reads this file too, so keep it free of browser and three.js code.
import type { Style } from './looks.ts';

export interface Person {
	id: string;
	name: string;
	boss?: boolean;
	style: Style;
}

/** hair, colour, skin, eyes, glasses, beard, make-up, face, nose, age, build, height, voice */
const st = (hair: string, color: string, skin: number, eyes: string, glasses: string, beard: string, makeup: string, face: string, nose: string, age: string, build: string, height: string, voice: number): Style =>
	({ hair, color, skin: `Tone ${skin}`, eyes, glasses, beard, makeup, face, nose, age, build, height, voice: `Voice ${voice}` });

export const EMMY: Person = { id: 'emmy', name: 'Emmy', style: st('Long', 'Blonde', 1, 'Blue', 'Square', 'None', 'Natural', 'Oval', 'Small', 'Young', 'Slim, curvy', 'Medium', 1) };

// Default looks are only there to tell people apart. They say nothing about the real ones: change them in the game under "Staff photos".
export const STAFF: Person[] = [
	{ id: 'tina', name: 'Tina', style: st('Bob', 'Brown', 2, 'Green', 'None', 'None', 'Natural', 'Round', 'Medium', 'Middle', 'Curvy', 'Medium', 2) },
	{ id: 'john', name: 'John', style: st('Short', 'Dark brown', 5, 'Brown', 'None', 'Short beard', 'None', 'Square', 'Medium', 'Middle', 'Medium', 'Tall', 5) },
	{ id: 'mathias', name: 'Mathias', style: st('Slicked back', 'Light brown', 1, 'Blue', 'Square', 'Stubble', 'None', 'Narrow', 'Large', 'Middle', 'Slim', 'Tall', 3) },
	{ id: 'amin', name: 'Amin', style: st('Curly', 'Black', 3, 'Hazel', 'None', 'None', 'None', 'Oval', 'Medium', 'Young', 'Slim', 'Medium', 4) },
	{ id: 'jocke', name: 'Jocke', style: st('Thinning', 'Brown', 2, 'Grey', 'None', 'Moustache', 'None', 'Round', 'Large', 'Older', 'Big', 'Medium', 5) },
	{ id: 'rediet', name: 'Rediet', style: st('Bun', 'Dark brown', 4, 'Brown', 'Round', 'None', 'None', 'Oval', 'Small', 'Young', 'Medium', 'Medium', 6) },
	{ id: 'huda', name: 'Huda', style: st('Long', 'Black', 3, 'Green', 'None', 'None', 'None', 'Heart', 'Medium', 'Young', 'Slim', 'Short', 1) },
	{ id: 'amanda', name: 'Amanda', style: st('Ponytail', 'Red', 1, 'Green', 'None', 'None', 'Red lips', 'Heart', 'Small', 'Young', 'Slim, curvy', 'Medium', 6) },
	{ id: 'alex', name: 'Alex', style: st('Messy', 'Platinum', 4, 'Grey', 'None', 'None', 'None', 'Square', 'Small', 'Young', 'Medium', 'Medium', 4) },
	{ id: 'antor', name: 'Antor', style: st('Afro', 'Dark brown', 6, 'Dark brown', 'Round', 'None', 'None', 'Narrow', 'Medium', 'Middle', 'Slim', 'Tall', 3) },
	{ id: 'dilshad', name: 'Dilshad', style: st('Buzz cut', 'Black', 2, 'Brown', 'None', 'Stubble', 'None', 'Round', 'Medium', 'Middle', 'Big', 'Medium', 5) },
	{ id: 'filip', name: 'Filip', style: st('Messy', 'Brown', 5, 'Hazel', 'None', 'None', 'None', 'Oval', 'Large', 'Young', 'Slim', 'Tall', 4) },
	{ id: 'ilyas', name: 'Ilyas', style: st('Short', 'Red', 1, 'Hazel', 'Round', 'Short beard', 'None', 'Narrow', 'Medium', 'Young', 'Medium', 'Medium', 3) },
	{ id: 'linnea', name: 'Linnea', style: st('Curly', 'Light brown', 6, 'Hazel', 'None', 'None', 'Natural', 'Round', 'Medium', 'Middle', 'Curvy', 'Short', 2) },
];

export const BOSSES: Person[] = [
	{ id: 'nerko', name: 'Nerko', boss: true, style: st('Slicked back', 'Grey', 3, 'Grey', 'None', 'Stubble', 'None', 'Square', 'Large', 'Older', 'Big', 'Tall', 5) },
	{ id: 'tuka', name: 'Tuka', boss: true, style: st('Bob', 'Black', 4, 'Dark brown', 'Square', 'None', 'None', 'Oval', 'Medium', 'Middle', 'Medium', 'Tall', 2) },
];

/** Order matters for share links: append only. */
export const EVERYONE: Person[] = [EMMY, ...STAFF, ...BOSSES];

/* ---------------------------------------------------------- what they get up to */

export type Act = 'walk' | 'run' | 'box' | 'roof' | 'desk' | 'duck' | 'buns' | 'boss';

/** Anyone can turn up doing any of these, except that only bosses are bosses. */
export const ACTS: Record<Act, { name: string; tip: string; speed: number; hp: number; points: number; dodge: number; friendly?: boolean }> = {
	walk: { name: 'Question', tip: 'Blue shirt, black trousers. Drämma.', speed: 1.1, hp: 1, points: 100, dodge: 0 },
	desk: { name: 'Under the desk', tip: 'Pops up right in front of you.', speed: 1.9, hp: 1, points: 120, dodge: 0 },
	buns: { name: 'Fika', tip: 'Never hit. Gives buns!', speed: 1.35, hp: 1, points: 0, dodge: 0, friendly: true },
	box: { name: 'Box hat', tip: 'Cardboard helmet: needs two hits.', speed: 1.0, hp: 2, points: 220, dodge: 0 },
	roof: { name: 'Ceiling', tip: 'Pulling cables. Comes down head first.', speed: 1.0, hp: 1, points: 170, dodge: 0 },
	run: { name: 'Runner', tip: 'Phone in hand, always late. Be quick.', speed: 2.9, hp: 1, points: 160, dodge: 0 },
	duck: { name: 'Headband', tip: 'Ducks your first swing.', speed: 1.5, hp: 1, points: 240, dodge: 1 },
	boss: { name: 'The bosses', tip: 'Never hit. Look busy: answer mail!', speed: 0.95, hp: 1, points: 0, dodge: 0, friendly: true },
};

/* ------------------------------------------------------------------- the talking */

export interface Line {
	/** Shown in the speech bubble. */
	text: string;
	/** What the synthesizer reads, when it differs from the bubble. */
	say?: string;
	/** Spoken by the Swedish voice. */
	sv?: boolean;
}

interface Voice { variant: string; pitch: number; speed: number; svPitch: number }
interface Speaker extends Voice { ask: Line[]; pain: Line[]; moan: Line[] }
const l = (...t: string[]): Line[] => t.map(text => ({ text }));
const sv = (text: string, say?: string): Line => ({ text, say, sv: true });

export const VOICES: Speaker[] = [
	{
		variant: 'f2', pitch: 62, speed: 165, svPitch: 80,
		ask: l('Do you have a minute?', 'The customer says it worked yesterday.', 'Where is the label printer?', 'Is this under warranty?', 'Do we have this in white?', 'Who ate my lunch box?', 'Can you check the stock on this?'),
		pain: [sv('Aj!'), ...l('Ow!', 'My hair!')], moan: [...l('Where are the painkillers?', 'I will ask someone else...'), sv('Herregud...')],
	},
	{
		variant: 'f4', pitch: 48, speed: 148, svPitch: 72,
		ask: l('Sorry to bother you, but...', 'The customer lost the receipt.', 'How do I do a return?', 'Somebody bought the display model.', 'What is the Wi-Fi password?', 'Can you come to the till?', 'Is it Friday yet?'),
		pain: [sv('Oj!'), ...l('Ouch!'), sv('Aj aj!')], moan: [...l('Uff... my poor head...', 'I need to sit down...', 'I am taking my break now...')],
	},
	{
		variant: 'm3', pitch: 42, speed: 155, svPitch: 40,
		ask: l('Did you get my email?', 'The printer says no.', 'There is a queue. A long one.', 'Do you know where the remote is?', 'I dropped a TV. A small one.', 'They want a discount. Ninety percent.', 'Can you lift a fridge?'),
		pain: [sv('Aj!'), ...l('Oof!', 'Ow!')], moan: [...l('I\'ll send an email instead...', 'Ow ow ow... my head...', 'Is that covered by warranty?')],
	},
	{
		variant: 'm7', pitch: 84, speed: 180, svPitch: 92,
		ask: l('Are you busy?', 'The scanner only beeps at me.', 'Who took the good tape?', 'Is that your robot vacuum?', 'Why do you have a hammer?', 'Does this cable fit everything?', 'Is it lunch yet?'),
		pain: [sv('Aj!'), ...l('Hey!', 'Ow!')], moan: [...l('I see three of you...', 'I\'m telling my mum...', 'Is this part of the job?')],
	},
	{
		variant: 'm1', pitch: 20, speed: 138, svPitch: 17,
		ask: l('What is a megabyte?', 'The kettle came back. Used.', 'Should it smell like smoke?', 'Can I borrow your scissors?', 'Which box was it in?', 'The price tag says one krona.', 'Can you sign for this pallet?'),
		pain: [sv('Aj som...!', 'Aj som!'), ...l('Oof!', 'Argh!')], moan: [...l('Workplace accident...', 'Should have stayed in the warehouse...'), sv('Aj aj aj...')],
	},
	{
		variant: 'f3', pitch: 58, speed: 175, svPitch: 84,
		ask: l('Is it you who fixes everything?', 'They are back. With the toaster.', 'Can you hold this washing machine?', 'Where do the screws go?', 'I pressed the red button.', 'Who is on the till now?', 'How do I open this box?'),
		pain: [sv('Aj!'), ...l('Oh!'), sv('Men aj!')], moan: [...l('I only had one question...', 'Return to sender...', 'I want a refund...')],
	},
];

/** Said by whoever happens to be doing it, in their own voice. */
export const ACT_LINES: Partial<Record<Act, Line[]>> = {
	run: l('Quick question!', 'Two seconds, I promise!'),
	box: l('You can\'t hurt me now!'),
	roof: l('I\'m just pulling a cable.', 'Have you tried turning it off and on?'),
	desk: l('I found your pen!', 'Don\'t mind me.'),
	duck: l('You will never hit me!'),
	buns: [sv('Fika!'), ...l('Have a bun!')],
};

/** What walks in when the room is not at its best. */
export type Scene = 'fire' | 'rat';
export const SCENE_LINES: Record<Scene, Line[]> = {
	fire: l('Is something burning?', 'Is it always this warm in here?'),
	rat: l('Was that a rat?'),
};

export const BOSS_VOICES: Voice[] = [{ variant: 'm2', pitch: 14, speed: 132, svPitch: 10 }, { variant: 'f5', pitch: 36, speed: 142, svPitch: 45 }];
export const BOSS_LINES = {
	ask: l('Working hard, I hope?', 'How are the numbers today?', 'Is that a hammer?', 'Did you prioritise right?', 'Looks busy. Good.', 'I heard a noise.'),
	pain: [{ text: 'WHAT?!', say: 'What?!' }, { text: 'My office! NOW!', say: 'My office! Now!' }, sv('AJ!', 'Aj!'), { text: 'Oof!' }] as Line[],
	moan: [{ text: 'This goes in your file...' }, { text: 'HR will hear about this...', say: 'H R will hear about this...' }] as Line[],
	/** Friday at 16:45. Even ones belong to the first boss, odd ones to the second. */
	finale: [{ text: 'We need you this weekend.' }, { text: 'It\'s only Saturday. And Sunday.' }, { text: 'We are like a family here!' }, { text: 'There will be pizza!' }, { text: 'Fine! FINE! Go home!', say: 'Fine! Fine! Go home!' }, { text: 'OK! Take the weekend!', say: 'O K! Take the weekend!' }] as Line[],
};

/** Friday, 16:59. A very big customer with a very small receipt. */
const CUSTOMER_VOICE: Voice = { variant: 'm1', pitch: 4, speed: 118, svPitch: 4 };
export const CUSTOMER_LINES = {
	enter: [{ text: 'EXCUSE ME!', say: 'Excuse me!' }],
	nag: [{ text: 'I WANT A REFUND!', say: 'I want a refund!' }, { text: 'I have waited since 1998!', say: 'I have waited since nineteen ninety eight!' }, { text: 'I do not need a receipt!' }, sv('Var är chefen?'), { text: 'The website said ONE krona!', say: 'The website said one krona!' }, { text: 'I know my rights!' }],
	arm: [{ text: 'That was my return arm!' }, { text: 'I can still complain!' }],
	leg: [{ text: 'I will hop to the consumer agency!' }, { text: 'Now I am just a short customer!' }],
	back: [{ text: 'Ha! It screws back on!' }],
	head: [{ text: 'One... star...' }],
} satisfies Record<string, Line[]>;

/** The boss recordings exist in a low and a high version. */
export const bossVoice = (voice: number) => voice >= 2 && voice <= 4 ? 0 : 1;

export interface Spoken { id: string; line: Line }
const numbered = (prefix: string, lines: Line[]): Spoken[] => lines.map((line, i) => ({ id: `${prefix}.${i}`, line }));

/** What this person can say when they reach the desk doing this. */
export function asks(act: Act, voice: number): Spoken[] {
	if (act === 'boss') return numbered(`b${bossVoice(voice)}.ask`, BOSS_LINES.ask);
	const own = numbered(`v${voice}.ask`, VOICES[voice].ask), special = ACT_LINES[act];
	if (!special) return own;
	return numbered(`v${voice}.${act}`, special);
}
export const pains = (boss: boolean, voice: number) => boss ? numbered(`b${bossVoice(voice)}.pain`, BOSS_LINES.pain) : numbered(`v${voice}.pain`, VOICES[voice].pain);
export const moans = (boss: boolean, voice: number) => boss ? numbered(`b${bossVoice(voice)}.moan`, BOSS_LINES.moan) : numbered(`v${voice}.moan`, VOICES[voice].moan);
export const scenes = (scene: Scene, voice: number) => numbered(`v${voice}.${scene}`, SCENE_LINES[scene]);
export const customer = (when: keyof typeof CUSTOMER_LINES) => numbered(`k.${when}`, CUSTOMER_LINES[when]);
/** Everything for someone who gets ignored and starts over. */
export const nags = (voice: number) => numbered(`v${voice}.ask`, VOICES[voice].ask);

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
	fire: { text: 'Det brinner!', sv: true },
	rat: { text: 'En råtta!', sv: true },
	plank: { text: 'Se upp!', sv: true },
	drawer: { text: 'Öppna lådan!', sv: true },
	closed: { text: 'Butiken är stängd.', sv: true },
	hemmy: { text: 'Hemmy!', say: 'Hemmi!', sv: true },
	ash: { text: 'Butiken har brunnit ner.', sv: true },
};

export interface VoiceClip { id: string; text: string; variant: string; pitch: number; speed: number; sv: boolean }

/** Every clip the game can play, with stable ids. */
export function allClips(): VoiceClip[] {
	const out: VoiceClip[] = [];
	const push = (list: Spoken[], v: Voice) => { for (const { id, line } of list) out.push({ id, text: line.say ?? line.text, variant: v.variant, pitch: line.sv ? v.svPitch : v.pitch, speed: v.speed, sv: !!line.sv }); };
	VOICES.forEach((v, i) => {
		push(numbered(`v${i}.ask`, v.ask), v); push(numbered(`v${i}.pain`, v.pain), v); push(numbered(`v${i}.moan`, v.moan), v);
		for (const [k, lines] of [...Object.entries(ACT_LINES), ...Object.entries(SCENE_LINES)]) push(numbered(`v${i}.${k}`, lines), v);
	});
	BOSS_VOICES.forEach((v, i) => { for (const [k, lines] of Object.entries(BOSS_LINES)) push(numbered(`b${i}.${k}`, lines), v); });
	for (const [k, lines] of Object.entries(CUSTOMER_LINES)) push(numbered(`k.${k}`, lines), CUSTOMER_VOICE);
	push(Object.entries(SYSTEM_LINES).map(([k, line]) => ({ id: `sys.${k}`, line })), { variant: 'f2', pitch: 60, speed: 150, svPitch: 60 });
	return out;
}
