// What the monitor shows: the desktop, menus, the mail client and the end-of-day paperwork.
import type { App } from './main.ts';
import { DAYS, type Game, type Report } from './game.ts';
import { HAMMERS } from './hammer.ts';
import { SH, SW, type Ui } from './monitor.ts';
import { OPTIONS } from './looks.ts';
import { ACTS, BOSSES, EMMY, EVERYONE, type Act } from './people.ts';
import { PARTS } from './showdown.ts';
import { MISHAPS, type Mishap } from './trouble.ts';
import { clamp } from './util.ts';

export type Screen = 'menu' | 'week' | 'howto' | 'options' | 'hammers' | 'scores' | 'intro' | 'mail' | 'pause' | 'report' | 'ending' | 'name' | 'staff';

const GRADE = { MVG: ['Mycket väl godkänd', '#1f7a3a'], VG: ['Väl godkänd', '#2a50b8'], G: ['Godkänd', '#8a6a1a'], IG: ['Icke godkänd', '#b3261c'] } as const;

export function drawScreen(app: App) {
	const ui = app.monitor.ui;
	ui.begin();
	SCREENS[app.screen](ui, app);
}

const back = (ui: Ui, app: App, to: Screen = 'menu', right = 600) => ui.button('back', right - 156, 396, 140, 38, 'Back', () => app.go(to));

const SCREENS: Record<Screen, (ui: Ui, app: App) => void> = {
	menu(ui, app) {
		ui.wordArt('DRÄMMY', SW / 2 + 4, 84, 100, -0.12, 9);
		ui.wordArt('THE EMMY', SW / 2 + 4, 136, 54, -0.12, 6);
		ui.window(150, 162, 340, 270, 'Welcome to work');
		const s = app.save, next = Math.min(4, s.unlocked);
		const items: [string, string, () => void][] = [
			['week', s.unlocked === 0 ? 'Start work week' : s.unlocked > 4 ? 'Work week' : `Continue: ${DAYS[next].name}`, () => s.unlocked === 0 ? app.pickDay(0) : app.go('week')],
			['over', 'Overtime (endless)', () => app.startOvertime()],
			['howto', 'How to drämma', () => app.go('howto')],
			['hammers', 'Tool cupboard', () => app.go('hammers')],
			['scores', 'High scores', () => app.go('scores')],
			['staff', 'Staff photos', () => app.editPerson('emmy')],
			['options', 'Options', () => app.go('options')],
		];
		items.forEach(([id, label, act], i) => ui.button(id, 172, 197 + i * 33, 296, 30, label, act, { font: 'Jersey', size: 24 }));
		// Four faces on the desktop. They open like anything else on a desktop.
		const icon = (x: number, y: number, label: string, p: string, size = 62) => {
			const id = `icon-${p}`, on = ui.hover === id || (ui.keys && ui.focus === id);
			if (on) { ui.x.fillStyle = '#ffe08a'; ui.x.fillRect(x - 5, y - 5, size + 10, size + 10); }
			app.portrait(ui.x, p, x, y, size, size);
			ui.text(label, x + size / 2, y + size + 19, { size: 21, align: 'center', color: '#fff' });
			ui.regions.push({ id, x: x - 5, y: y - 5, w: size + 10, h: size + 28, act: () => app.editPerson(p) });
		};
		icon(32, 172, 'My photo', EMMY.id, 86);
		icon(44, 306, 'tina.exe', 'tina');
		icon(534, 184, 'nerko.sys', BOSSES[0].id); icon(534, 294, 'tuka.sys', BOSSES[1].id);
		ui.taskbar(app.wallClock());
	},

	week(ui, app) {
		ui.window(40, 22, 560, 420, 'Work week');
		ui.para('Pick a day. Finish one to open the next.', 62, 80, 520);
		DAYS.forEach((d, i) => {
			const y = 92 + i * 58, open = i <= app.save.unlocked, g = app.save.grades[i];
			ui.button(`d${i}`, 62, y, 380, 50, open ? `${d.name}  /  ${d.sv}` : `${d.name}  (locked)`, () => app.pickDay(i), { align: 'left', disabled: !open, font: 'Jersey', size: 28 });
			ui.bevel(452, y, 126, 50, true, '#fff');
			if (g) { ui.text(g, 466, y + 24, { size: 26, font: 'Jersey', color: GRADE[g][1] }); ui.text(String(app.save.best[i]), 466, y + 43, { size: 21 }); } else ui.text('-', 515, y + 33, { align: 'center' });
		});
		back(ui, app);
		ui.taskbar(app.wallClock());
	},

	howto(ui, app) {
		ui.window(14, 10, 612, 432, 'How to drämma');
		const p = app.howPage;
		if (p === 0) {
			ui.text('Colleagues bring questions.', 34, 72, { size: 32, font: 'Jersey' });
			let y = ui.para('Click them on the head before they reach your desk. Faster hits give more points, and hits without a miss build a combo. At your desk they eat your patience. No patience left means burnout.', 34, 98, 575);
			y += 10;
			const rows: [string, string][] = [['Mouse', 'Click: hit, or pick up a tool. Hold: spray.'], ['1  2  3', 'Answer the email on the screen'], ['Space', 'Coffee: slows everyone down'], ['P / Esc', 'Pause'], ['M', 'Music on or off'], ['F', 'Full screen']];
			rows.forEach(([k, v], i) => { ui.bevel(34, y + i * 34 - 6, 104, 29, false, '#f2efe2'); ui.text(k, 86, y + i * 34 + 16, { size: 23, font: 'Jersey', align: 'center' }); ui.text(v, 154, y + i * 34 + 16, { size: 26 }); });
		} else if (p === 1) {
			EVERYONE.slice(1).forEach((q, i) => {
				const c = i % 4, r = Math.floor(i / 4), x = 26 + c * 148, y = 42 + r * 88, id = `who-${q.id}`, on = ui.hover === id || (ui.keys && ui.focus === id);
				ui.bevel(x, y, 144, 84, true, on ? '#fff3b8' : q.boss ? '#ffd9cf' : '#f6f4ea');
				app.portrait(ui.x, q.id, x + 9, y + 9, 66, 66);
				ui.text(q.name, x + 82, y + 38, { size: q.name.length > 5 ? 20 : 24, font: 'Jersey', color: q.boss ? '#a01c10' : '#111' });
				if (q.boss) ui.text('Boss', x + 82, y + 60, { size: 22, color: '#a01c10' });
				ui.regions.push({ id, x, y, w: 144, h: 84, act: () => app.editPerson(q.id) });
			});
		} else if (p === 3) {
			ui.text('Things go wrong. Use the right tool.', 30, 62, { size: 30, font: 'Jersey' });
			(Object.keys(MISHAPS) as Mishap[]).forEach((id, i) => {
				const q = MISHAPS[id], y = 72 + i * 107;
				ui.bevel(26, y, 588, 102, true, '#f6f4ea');
				app.portrait(ui.x, `thing-${id}`, 36, y + 10, 82, 82);
				ui.text(q.name, 134, y + 30, { size: 28, font: 'Jersey', color: '#a01c10' });
				ui.para(q.use, 134, y + 52, 366, { size: 23, lh: 20 });
				app.portrait(ui.x, `thing-${q.tool}`, 520, y + 10, 82, 82);
			});
		} else {
			(Object.keys(ACTS) as Act[]).forEach((id, i) => {
				const q = ACTS[id], c = i % 2, r = Math.floor(i / 2), x = 26 + c * 296, y = 42 + r * 88;
				ui.bevel(x, y, 292, 84, true, q.friendly ? '#ffd9cf' : '#f6f4ea');
				app.portrait(ui.x, `act-${id}`, x + 8, y + 8, 68, 68);
				ui.text(q.name, x + 86, y + 28, { size: 25, font: 'Jersey', color: q.friendly ? '#a01c10' : '#111' });
				ui.para(q.tip, x + 86, y + 49, 200, { size: 22, lh: 19 });
			});
		}
		ui.button('page', 270, 398, 184, 38, ['Who is who', 'Who does what', 'What goes wrong', 'Controls'][p], () => { app.howPage = (p + 1) % 4; });
		ui.button('back', 466, 398, 146, 38, 'Back', () => app.go('menu'));
		ui.taskbar(app.wallClock());
	},

	options(ui, app) {
		ui.window(60, 36, 520, 398, 'Options');
		const s = app.save;
		const level = (id: 'sound' | 'music', label: string, y: number) => {
			ui.text(label, 84, y + 26);
			ui.button(`${id}-`, 250, y, 38, 36, '-', () => app.setVolume(id, s[id] - 0.1), { size: 30 });
			ui.bar(294, y + 2, 208, 32, s[id], '#0a2a86');
			ui.button(`${id}+`, 508, y, 38, 36, '+', () => app.setVolume(id, s[id] + 0.1), { size: 30 });
		};
		level('sound', 'Sound', 88);
		level('music', 'Store music', 136);
		ui.text('Graphics', 84, 214);
		(['chunky', 'classic', 'smooth'] as const).forEach((q, i) => ui.button(q, 250 + i * 100, 188, 96, 36, { chunky: '1996', classic: '1999', smooth: '2003' }[q], () => app.setQuality(q), { on: s.quality === q }));
		ui.text('Screen shake', 84, 264);
		ui.button('shake', 250, 238, 146, 36, s.shake ? 'On' : 'Off', () => app.toggleShake(), { on: s.shake });
		ui.text('Full screen', 84, 314);
		ui.button('full', 250, 288, 146, 36, document.fullscreenElement ? 'On' : 'Off', () => app.fullscreen());
		back(ui, app, app.game.running ? 'pause' : 'menu', 580);
		ui.taskbar(app.wallClock());
	},

	hammers(ui, app) {
		ui.window(40, 26, 560, 412, 'Tool cupboard');
		HAMMERS.forEach((h, i) => {
			const y = 72 + i * 78, open = app.save.unlocked >= h.unlock, on = app.save.hammer === h.id;
			ui.bevel(60, y, 520, 70, true, on ? '#fff6cf' : '#f6f4ea');
			ui.text(open ? h.name : '???', 80, y + 31, { size: 30, font: 'Jersey', color: open ? '#111' : '#888' });
			ui.text(open ? h.blurb : h.unlock > 4 ? 'Finish the whole week' : `Finish ${DAYS[h.unlock - 1].name}`, 80, y + 56, { size: 24, color: '#555' });
			ui.button(h.id, 462, y + 15, 104, 40, on ? 'In hand' : open ? 'Take' : 'Locked', () => app.setHammer(h.id), { disabled: !open, on });
		});
		back(ui, app);
		ui.taskbar(app.wallClock());
	},

	scores(ui, app) {
		ui.window(40, 22, 560, 420, 'High scores');
		ui.text('OVERTIME', 64, 86, { size: 32, font: 'Jersey', color: '#a01c10' });
		app.save.overtime.slice(0, 8).forEach((r, i) => {
			const y = 114 + i * 32;
			ui.text(`${i + 1}.`, 64, y); ui.text(r.name, 98, y, { color: '#111' }); ui.text(String(r.score), 340, y, { align: 'right' });
		});
		ui.x.fillStyle = '#7c7c7c'; ui.x.fillRect(360, 60, 2, 320);
		ui.text('WORK WEEK', 382, 86, { size: 32, font: 'Jersey', color: '#0a2a86' });
		DAYS.forEach((d, i) => { ui.text(d.name.slice(0, 3), 382, 114 + i * 32); ui.text(app.save.grades[i] ?? '-', 440, 114 + i * 32); ui.text(String(app.save.best[i] || '-'), 580, 114 + i * 32, { align: 'right' }); });
		ui.text('Total', 382, 292, { font: 'Jersey', size: 28 }); ui.text(String(app.save.best.reduce((a, b) => a + b, 0)), 580, 292, { align: 'right', font: 'Jersey', size: 28 });
		back(ui, app);
		ui.taskbar(app.wallClock());
	},

	intro(ui, app) {
		const d = DAYS[app.day];
		ui.window(40, 16, 560, 426, `Memo from ${BOSSES[app.day % 2].name}`);
		ui.wordArt(d.sv.toUpperCase(), SW / 2, 98, 62, -0.1, 6);
		let y = ui.para(d.memo, 64, 134, 516, { size: 27, lh: 24 }) - 2;
		ui.text(app.day ? 'New today:' : 'Expected visitors:', 64, y + 8, { font: 'Jersey', size: 26, color: '#a01c10' });
		y += 17;
		const each = Math.min(78, (392 - y) / d.news.length);
		d.news.forEach((n, i) => {
			const bad = n in MISHAPS, q = bad ? MISHAPS[n as Mishap] : ACTS[n as Act], yy = y + i * each, h = each - 5, red = !bad && ACTS[n as Act].friendly;
			ui.bevel(64, yy, 512, h, true, red ? '#ffd9cf' : bad ? '#fff0b8' : '#f6f4ea');
			app.portrait(ui.x, `${bad ? 'thing' : 'act'}-${n}`, 70, yy + 6, h - 12, h - 12);
			ui.text(q.name, 74 + h, yy + h * 0.44, { font: 'Jersey', size: Math.min(27, h * 0.46), color: red ? '#a01c10' : '#111' });
			ui.text(q.tip, 74 + h, yy + h * 0.84, { size: Math.min(26, h * 0.46) });
		});
		ui.button('go', 384, 396, 194, 40, 'Clock in', () => app.startDay(app.day), { font: 'Jersey', size: 28, fill: '#ffe08a' });
		ui.button('back', 62, 396, 120, 40, 'Back', () => app.go(app.save.unlocked ? 'week' : 'menu'));
		ui.taskbar('07:59');
	},

	mail(ui, app) { mail(ui, app.game, app); },

	pause(ui, app) {
		mail(ui, app.game, app);
		ui.regions = [];
		ui.x.fillStyle = 'rgba(20,60,60,.72)'; ui.x.fillRect(0, 0, SW, SH);
		ui.window(170, 96, 300, 270, 'Coffee break');
		ui.button('resume', 194, 142, 252, 44, 'Back to work', () => app.resume(), { font: 'Jersey', size: 27, fill: '#ffe08a' });
		ui.button('options', 194, 194, 252, 44, 'Options', () => app.go('options'), { font: 'Jersey', size: 27 });
		ui.button('again', 194, 246, 252, 44, 'Start over', () => app.restart(), { font: 'Jersey', size: 27 });
		ui.button('quit', 194, 298, 252, 44, 'Go home', () => app.quit(), { font: 'Jersey', size: 27 });
		ui.taskbar(app.game.clock);
	},

	report(ui, app) {
		const r = app.report!;
		if (r.overtime) return overtimeReport(ui, app, r);
		const d = DAYS[r.day];
		ui.window(40, 14, 560, 428, r.won ? `Tidrapport: ${d.name}` : { nerves: 'Sick note', fire: 'Insurance claim', customer: 'Refund approved' }[r.cause], r.won ? '#0a2a86' : '#7a140c', r.won ? '#3f84cf' : '#d0584a');
		ui.text(r.won ? 'Hemmy!' : { nerves: 'BURNOUT', fire: 'BURNED OUT', customer: 'REFUNDED' }[r.cause], 64, 82, { size: 42, font: 'Jersey', color: r.won ? '#111' : '#a01c10' });
		ui.text(r.won ? `${d.name} is done. Go home.` : { nerves: `You lasted until ${app.game.clock}.`, fire: `So is the store, since ${app.game.clock}.`, customer: 'The customer took everything.' }[r.cause], 64, 108);
		const rows = statRows(r);
		rows.forEach(([k, v], i) => { const y = 136 + i * (rows.length > 7 ? 28 : 31); ui.text(k, 64, y); ui.text(v, 370, y, { align: 'right' }); });
		ui.text('Score', 64, 372, { font: 'Jersey', size: 34 }); ui.text(String(r.score), 370, 372, { font: 'Jersey', size: 34, align: 'right', color: '#a01c10' });
		// The stamp.
		const x = ui.x, [word, col] = GRADE[r.grade];
		ui.bevel(394, 96, 184, 200, true, '#fffef4');
		ui.text('GRADE', 486, 126, { font: 'Jersey', size: 24, align: 'center', color: '#555' });
		x.save(); x.translate(486, 205); x.rotate(-0.14); x.strokeStyle = col; x.lineWidth = 5; x.strokeRect(-78, -46, 156, 72);
		ui.text(r.grade, 0, 12, { font: 'Jersey', size: r.grade.length > 2 ? 66 : 74, align: 'center', color: col }); x.restore();
		ui.text(word, 486, 282, { size: 21, align: 'center', color: col });
		if (app.newBest) ui.text('New personal best!', 486, 330, { font: 'Jersey', size: 24, align: 'center', color: '#1f7a3a' });
		if (r.won && r.day < 4) ui.button('next', 374, 392, 204, 42, `On to ${DAYS[r.day + 1].name}`, () => app.pickDay(r.day + 1), { font: 'Jersey', size: 27, fill: '#ffe08a' });
		else ui.button('next', 374, 392, 204, 42, r.won ? 'Friday again' : 'Try again', () => app.startDay(r.day), { font: 'Jersey', size: 27, fill: '#ffe08a' });
		if (r.won && r.day < 4) ui.button('again', 196, 392, 160, 42, 'Do it again', () => app.startDay(r.day));
		ui.button('menu', 62, 392, 120, 42, 'Menu', () => app.go('menu'));
		ui.taskbar(r.won ? '17:00' : app.game.clock);
	},

	ending(ui, app) {
		const r = app.report!;
		ui.window(30, 12, 580, 430, 'Diplom.doc');
		const x = ui.x;
		x.fillStyle = '#fbf6e2'; x.fillRect(42, 48, 556, 338);
		x.strokeStyle = '#b8902e'; x.lineWidth = 4; x.strokeRect(52, 58, 536, 318); x.lineWidth = 1; x.strokeRect(59, 65, 522, 304);
		ui.wordArt('TREVLIG HELG!', SW / 2, 122, 66, -0.1, 6);
		ui.text('This certifies that', SW / 2, 160, { align: 'center' });
		ui.text(app.save.name, SW / 2, 200, { align: 'center', font: 'Jersey', size: 44, color: '#0a2a86' });
		ui.para('has answered email for five whole days, defended the weekend, and closed the biggest complaint in the history of the store.', 84, 230, 480, { size: 27 });
		ui.text(`Friday: ${r.score}`, 90, 330, { font: 'Jersey', size: 28 });
		ui.text(`Whole week: ${app.save.best.reduce((a, b) => a + b, 0)}`, 90, 360, { font: 'Jersey', size: 28, color: '#a01c10' });
		[...BOSSES.map(q => [`${q.id}-hurt`, q.name]), ['thing-customer', 'Customer']].forEach(([key, name], i) => { app.portrait(x, key, 332 + i * 86, 290, 62, 62); ui.text(name, 363 + i * 86, 368, { size: 21, align: 'center' }); });
		ui.button('report', 42, 396, 190, 38, 'See time report', () => app.go('report'));
		ui.button('menu', 408, 396, 190, 38, 'Go home', () => app.go('menu'), { font: 'Jersey', size: 26, fill: '#ffe08a' });
		ui.taskbar('17:00');
	},

	staff(ui, app) {
		const p = app.person, style = app.styles[p.id];
		ui.window(6, 4, 628, 438, 'Staff photos');
		const flip = (by: number) => app.editPerson(EVERYONE[(EVERYONE.indexOf(p) + by + EVERYONE.length) % EVERYONE.length].id);
		ui.stepper('person', 18, 40, 218, 36, '', p.name, flip, { labelW: 0 });
		ui.bevel(16, 82, 222, 222, true, '#222');
		const live = app.livePhoto;
		if (live) ui.x.drawImage(live, 19, 85, 216, 216);
		if (p === EMMY || p.boss) { ui.x.fillStyle = p.boss ? '#a01c10' : '#0a2a86'; ui.x.fillRect(19, 277, p.boss ? 58 : 48, 24); ui.text(p.boss ? 'BOSS' : 'YOU', 27, 296, { size: 23, font: 'Jersey', color: '#fff' }); }
		OPTIONS.filter(o => o.id !== 'voice' || p !== EMMY).forEach((o, i) => {
			const c = o.choices.find(k => k.name === style[o.id])!;
			ui.stepper(o.id, 252, 40 + i * 27, 370, 25, o.label, o.id === 'color' && style.hair === 'Headscarf' ? `${c.name} scarf` : c.name, by => app.restyle(o.id, by), { swatch: c.swatch, labelW: 88 });
		});
		ui.button('random', 16, 312, 108, 36, 'Random', () => app.randomPerson());
		ui.button('reset', 130, 312, 108, 36, 'Reset', () => app.resetPerson());
		if (app.linked) ui.button('keep', 16, 354, 222, 36, 'Keep these photos', () => app.keepLinked(), { fill: '#ffe08a' });
		else ui.button('share', 16, 354, 222, 36, 'Copy share link', () => app.share());
		ui.button('back', 500, 398, 122, 38, 'Done', () => app.go('menu'), { font: 'Jersey', size: 26, fill: '#ffe08a' });
		ui.para(app.note?.text ?? (app.linked ? 'These photos came with a link. Keep them, or change one.' : 'Saved in this browser. A share link shows your photos to someone else.'), 18, 410, 474, { size: 22, lh: 19, color: app.note ? (app.note.good ? '#1f7a3a' : '#b3261c') : '#333' });
		ui.taskbar(app.wallClock());
	},

	name(ui, app) {
		const r = app.report!;
		ui.window(90, 90, 460, 270, 'New high score');
		ui.text(String(r.score), SW / 2, 172, { font: 'Jersey', size: 58, align: 'center', color: '#a01c10' });
		ui.text('Type your name:', 116, 212);
		ui.bevel(116, 224, 408, 52, true, '#fff');
		ui.text(app.typed + (Math.floor(performance.now() / 500) % 2 ? '_' : ''), 130, 262, { font: 'Jersey', size: 38 });
		ui.button('ok', 392, 298, 132, 42, 'Save', () => app.saveName(), { font: 'Jersey', size: 27, fill: '#ffe08a' });
		ui.taskbar(app.game.clock);
	},
};

function statRows(r: Report): [string, string][] {
	return [
		['Colleagues drämmade', String(r.hits)],
		['Average reaction', r.avg < 90 ? `${r.avg.toFixed(2)} s` : '-'],
		['Fastest', r.best < 90 ? `${r.best.toFixed(2)} s` : '-'],
		['Aim', r.swings ? `${Math.min(100, Math.round((r.hits / r.swings) * 100))} %` : '-'],
		['Longest combo', String(r.maxCombo)],
		['Email answered', r.quota ? `${r.mails} of ${r.quota}` : String(r.mails)],
		['HR complaints', String(r.complaints)],
		...(r.day || r.overtime ? [['Rats, planks, fires', `${r.rats}, ${r.planks}, ${r.fires}`] as [string, string]] : []),
	];
}

function overtimeReport(ui: Ui, app: App, r: Report) {
	ui.window(40, 14, 560, 428, `Overtime: carried out by ${{ nerves: 'paramedics', fire: 'the fire brigade', customer: 'a customer' }[r.cause]}`, '#7a140c', '#d0584a');
	ui.text(`You held out until ${app.game.clock}`, 64, 84, { font: 'Jersey', size: 34 });
	statRows(r).forEach(([k, v], i) => { ui.text(k, 64, 118 + i * 28); ui.text(v, 370, 118 + i * 28, { align: 'right' }); });
	ui.text('Score', 64, 362, { font: 'Jersey', size: 38 }); ui.text(String(r.score), 370, 362, { font: 'Jersey', size: 38, align: 'right', color: '#a01c10' });
	ui.text('TOP', 404, 122, { font: 'Jersey', size: 26, color: '#a01c10' });
	app.save.overtime.slice(0, 6).forEach((s, i) => { const mine = i === app.rank; ui.text(s.name.slice(0, 10), 404, 152 + i * 31, { size: 23, color: mine ? '#a01c10' : '#111' }); ui.text(String(s.score), 584, 152 + i * 31, { size: 23, align: 'right', color: mine ? '#a01c10' : '#555' }); });
	ui.button('next', 374, 392, 204, 42, 'Once more', () => app.startOvertime(), { font: 'Jersey', size: 27, fill: '#ffe08a' });
	ui.button('menu', 62, 392, 120, 42, 'Menu', () => app.go('menu'));
	ui.taskbar(app.game.clock);
}

/** 16:59: the ticket on the screen is standing in the room. */
function complaint(ui: Ui, g: Game) {
	const s = g.showdown, x = ui.x, t = performance.now() / 1000, loud = s.phase === 'drawer' && Math.floor(t * 1.5) % 2 === 0;
	ui.window(4, 4, 632, 438, 'Customer Service 97 - Complaint #1', '#7a140c', '#d0584a');
	ui.bevel(12, 38, 250, 396, true, '#14202c');
	// Whatever matters sits at the top: during the fight you look over the screen, not at it.
	const col = (p: keyof typeof PARTS) => { const k = s.hp[p] / PARTS[p].hp; return k <= 0 ? '' : k > 0.7 ? '#7fe08a' : k > 0.4 ? '#ffd23a' : '#ff6a4a'; };
	const part = (p: keyof typeof PARTS, px: number, py: number, w: number, h: number) => {
		const c = col(p);
		if (c) { x.fillStyle = c; x.fillRect(px, py, w, h); ui.text(String(s.hp[p]), px + w / 2, py + h / 2 + 10, { size: 32, font: 'Jersey', align: 'center', color: '#14202c' }); }
		else { x.strokeStyle = '#4a6076'; x.lineWidth = 2; x.setLineDash([5, 5]); x.strokeRect(px + 1, py + 1, w - 2, h - 2); x.setLineDash([]); }
	};
	const hidden = s.phase === 'quiet';
	if (!hidden) {
		part('head', 108, 46, 58, 48); part('armL', 40, 102, 38, 82); part('armR', 196, 102, 38, 82); part('legL', 88, 196, 46, 84); part('legR', 140, 196, 46, 84);
		x.fillStyle = '#4a6076'; x.fillRect(86, 100, 102, 90); ui.text('XXXXL', 137, 155, { size: 30, font: 'Jersey', align: 'center', color: '#14202c' });
	} else ui.text('?', 137, 290, { size: 190, font: 'Jersey', align: 'center', color: '#2c4258' });
	const say = (head: string, body: string, color = '#111') => { ui.text(head, 280, 84, { size: 40, font: 'Jersey', color }); ui.para(body, 280, 116, 340, { size: 29 }); };
	if (hidden) say('16:59', 'One new customer in the queue. Size: does not fit on the screen.');
	else if (s.phase === 'burst') say('No appointment', 'Reason for visit: refund. Receipt: none. Door: none, any more.', '#a01c10');
	else if (s.phase === 'drawer') { if (loud) { x.fillStyle = '#ffd23a'; x.fillRect(272, 44, 356, 50); } say('EMERGENCY ROUTINE', '1. Open the drawer.\n2. Take what is in it.\n3. Do not tell HR.', '#a01c10'); }
	else if (s.phase === 'fight') {
		say('Case is open', 'Arms first: they protect the head. No legs, no speed.');
		for (let i = 0; i < 2; i++) { const on = i < g.tools.shells && !g.tools.reloading; x.fillStyle = on ? '#c8281e' : '#a9a9a9'; x.fillRect(284 + i * 46, 212, 32, 52); x.fillStyle = on ? '#e0a92e' : '#8d8d8d'; x.fillRect(284 + i * 46, 252, 32, 14); }
		ui.text(g.tools.reloading ? 'Loading...' : g.tools.shells > 1 ? '2 shells' : '1 shell', 388, 250, { size: 32, color: g.tools.reloading ? '#a01c10' : '#111' });
	} else say('Case closed', 'Customer satisfaction: gone.', '#1f7a3a');
	ui.taskbar(g.clock, g.overtime ? 'Overtime' : g.day.name);
}

function mail(ui: Ui, g: Game, app: App) {
	if (g.showdown.active) return complaint(ui, g);
	const n = g.inbox.length, fb = g.feedback, x = ui.x, m = g.inbox[0];
	ui.window(4, 4, 632, 438, `DrämMail 97 - Inbox (${n})`, g.watched ? '#7a140c' : '#0a2a86', g.watched ? '#d0584a' : '#3f84cf');
	// One envelope per waiting email.
	ui.bevel(12, 38, 616, 32, true, n > 5 ? '#ffb9a8' : '#fff');
	for (let i = 0; i < Math.min(n, 9); i++) {
		const ex = 22 + i * 34;
		x.fillStyle = i ? '#f1e7bf' : '#ffd23a'; x.fillRect(ex, 45, 27, 18); x.strokeStyle = '#5a4a1a'; x.lineWidth = 1.5; x.strokeRect(ex, 45, 27, 18);
		x.beginPath(); x.moveTo(ex, 45); x.lineTo(ex + 13.5, 56); x.lineTo(ex + 27, 45); x.stroke();
	}
	const right = g.day.quota ? `Answered ${g.stats.mails}/${g.day.quota}` : `Answered ${g.stats.mails}`;
	ui.text(n > 5 ? 'INBOX FULL!' : right, 618, 62, { align: 'right', color: n > 5 ? '#b3261c' : '#333' });
	if (fb.left > 0) {
		ui.bevel(12, 76, 616, 324, true, '#fff');
		ui.text(fb.good ? 'SENT' : 'OOPS', SW / 2, 222, { font: 'Jersey', size: 84, align: 'center', color: fb.good ? '#1f7a3a' : '#b3261c' });
		ui.text(fb.text, SW / 2, 272, { align: 'center', size: 32 });
	} else if (m) {
		ui.bevel(12, 76, 616, 62, false, '#dcdcd2');
		ui.text(`From: ${m.mail.from}`, 24, 101, { size: 28, color: '#333' });
		ui.text(m.mail.subj, 24, 129, { size: 30, font: 'Jersey', color: '#0a2a86' });
		ui.bevel(12, 142, 616, 118, true, '#fff');
		ui.para(m.mail.body, 26, 170, 594, { size: 32, lh: 28 });
		m.answers.forEach((a, i) => ui.button(`a${i}`, 12, 265 + i * 46, 616, 42, a.text, () => app.reply(i), { key: String(i + 1), size: 31 }));
	} else {
		ui.bevel(12, 76, 616, 324, true, '#10333a');
		const t = performance.now() / 1000, bx = 90 + Math.abs(((t * 70) % 760) - 380) * 0.98, by = 150 + Math.abs(((t * 44) % 300) - 150);
		x.save(); x.translate(clamp(bx, 70, 560), by); x.rotate(Math.sin(t * 2) * 0.7);
		x.fillStyle = '#b8864e'; x.fillRect(-5, -8, 10, 74); x.fillStyle = '#d0331f'; x.fillRect(-32, -30, 64, 30); x.fillStyle = '#f7cf2e'; x.fillRect(-40, -32, 9, 34); x.fillRect(31, -32, 9, 34); x.restore();
		ui.text('Inbox empty. Enjoy the silence.', SW / 2, 384, { align: 'center', color: '#7fe08a', size: 28 });
	}
	ui.text(g.watcher ? `${g.watcher.person.name} is watching: answers give double points` : g.inFinale ? 'Out of office (almost)' : 'Press 1, 2 or 3 to answer', 20, 431, { size: 25, color: g.watched ? '#a01c10' : '#333' });
	ui.taskbar(g.clock, g.overtime ? 'Overtime' : g.day.name);
}
