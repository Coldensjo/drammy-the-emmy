// The inbox. `good` is the right answer, `bad` are the two wrong ones. Order is shuffled in game.
// Keep bodies under about 150 characters and answers under 34: they are read between swings.
// {a} becomes a random colleague and {boss} a random boss, the same one throughout one email.
import { BOSSES, STAFF, type Act } from './people.ts';
import { pick } from './util.ts';

export interface Email {
	from: string;
	subj: string;
	body: string;
	good: string;
	bad: [string, string];
	/** Follow-ups only: sent after being hit while doing this. */
	act?: Act;
}

export const EMAILS: Email[] = [
	{ from: '{a}, Finance', subj: 'Receipt #4471', body: 'You bought a hammer for 349 kr on the company card. Which account do I book it under?', good: 'Office supplies', bad: ['Weapons', '{boss}\'s birthday gift'] },
	{ from: 'A Real Prince', subj: 'URGENT business', body: 'Dear friend, I have 40 million dollars for you. I only need your bank PIN and a photo of your hammer.', good: 'Delete', bad: ['Send the PIN', 'Send hammer photo'] },
	{ from: 'IT Helpdesk', subj: 'Password expired', body: 'Your password has expired. Click www.totally-real-it.biz and type in your old one.', good: 'Report as phishing', bad: ['Click the link', 'Reply "hammer123"'] },
	{ from: '{a}, Kitchens', subj: 'Friday fika', body: 'It is your turn to bring something for fika on Friday. What will you bring?', good: 'Cinnamon buns', bad: ['A hammer', 'Rice cakes'] },
	{ from: '{boss}, The Boss', subj: 'Quick status', body: 'How are the repairs going? One word is enough.', good: 'Great', bad: ['What repairs?', 'Hammering along'] },
	{ from: 'HR', subj: 'Headaches in the store', body: 'Sick leave for headaches is up 800%. Do you know anything about this?', good: 'Bad ventilation', bad: ['Yes', 'Only 800?'] },
	{ from: 'Customer', subj: 'CAPS LOCK', body: 'HOW DO I TURN OFF THE BIG LETTERS? I HAVE BEEN SHOUTING SINCE TUESDAY.', good: 'Press Caps Lock', bad: ['SHOUT BACK', 'Buy smaller letters'] },
	{ from: '{a}, Campaigns', subj: 'New slogan', body: 'Pick one for the window! Needs to be positive and not get us sued.', good: '"We care about you"', bad: ['"Get hammered"', '"No refunds, ever"'] },
	{ from: 'Customer', subj: 'Waffle iron', body: 'I washed my waffle iron in the dishwasher. Now it sparks. Is that a feature?', good: 'Unplug it, please', bad: ['Yes, premium model', 'Try a wetter one'] },
	{ from: '{boss}, The Boss', subj: 'Meeting about meetings', body: 'I booked eight hours to discuss how we can have fewer meetings. Can you join?', good: 'Decline', bad: ['Accept', 'Accept and bring a friend'] },
	{ from: '{a}, Warehouse', subj: 'Dents', body: 'Found hammer-shaped dents in the wall by your desk. Any idea what made them?', good: 'Woodpeckers', bad: ['My hammer', '{b}\'s head'] },
	{ from: 'Mum', subj: 'Dinner on Sunday?', body: 'Are you eating properly? Come home on Sunday. I am making meatballs.', good: 'Yes please!', bad: ['Unsubscribe', 'Send an agenda first'] },
	{ from: 'Newsletter Deluxe', subj: '73% OFF PAPERCLIPS', body: 'You are receiving this because you once looked at a paperclip in 1998.', good: 'Unsubscribe', bad: ['Buy 10,000', 'Forward to everyone'] },
	{ from: 'Everyone (all-staff)', subj: 'RE: RE: RE: Who took my yoghurt?', body: 'Please stop replying to all. I repeat, STOP replying to all.', good: 'Say nothing', bad: ['Reply all: "OK"', 'Reply all: "Me too"'] },
	{ from: '{a}, Break room', subj: 'coffee', body: 'hi! i made coffee but forgot the filter, the water AND the coffee. now what?', good: 'Turn it off', bad: ['Serve it to {boss}', 'You\'re promoted'] },
	{ from: 'Customer', subj: 'Wrong delivery', body: 'I ordered 2 charging cables. You sent 2,000. And a freezer.', good: 'So sorry, fixing it', bad: ['Enjoy the freezer', 'Charge faster'] },
	{ from: '{boss}, The Boss', subj: 'Your salary talk', body: 'You asked for a raise. We can offer a fruit basket. Shared with the warehouse. Thoughts?', good: 'Let\'s talk numbers', bad: ['I love fruit!', 'I have a hammer'] },
	{ from: 'Building Safety', subj: 'Fire drill at 14:00', body: 'When the alarm rings, leave calmly through the shop. What do you take with you?', good: 'Nothing', bad: ['The biggest TV', 'All the buns'] },
	{ from: '{a}, Payroll', subj: 'Time report', body: 'You wrote 6 hours of "miscellaneous whacking". Is there a proper code for this?', good: 'Internal communication', bad: ['Leisure', 'Overtime x3'] },
	{ from: 'Customer', subj: 'New mouse', body: 'I bought a mouse from you and it does not work. What should I check first?', good: 'The battery', bad: ['The cheese', 'Hit it. Hard.'] },
	{ from: 'Wellness Team', subj: 'Mindful Monday', body: 'How do you deal with stress at work? Best answer wins a yoga mat!', good: 'Deep breaths', bad: ['Blunt objects', 'I don\'t'] },
	{ from: '{a}, Till 2', subj: 'Rounding error', body: 'The till is off by 1 krona. I have counted all night. Do you have the missing krona?', good: 'Hand over 1 kr', bad: ['Take another krona', 'Reply "lol"'] },
	{ from: '{a}, Campaigns', subj: 'Price tag v47_final_FINAL2', body: 'Which one of the 47 price tags do we print? They are all the same price tag.', good: 'The first one', bad: ['Make 47 more', 'Comic Sans'] },
	{ from: 'Music Supplier', subj: 'Store music', body: 'Your store has played the same bossa nova since 1994. Shall we change it?', good: 'Never. It\'s a classic', bad: ['Death metal', 'Whale sounds'] },
	{ from: 'Consultant', subj: 'Invoice', body: '1 h thinking about you: 2,400 kr. 1 h writing this invoice: 2,400 kr. OK to pay?', good: 'Reject invoice', bad: ['Pay double', 'Pay in buns'] },
	{ from: 'Parking', subj: 'Moose in the car park', body: 'There is a moose by the loading bay. It wants to see a manager. What do we do?', good: 'Leave it alone', bad: ['Offer it a job', 'Call {boss}'] },
	{ from: '{a}, Warehouse', subj: 'Temperature', body: 'Half the staff says it is too hot. Half says too cold. What do I set it to?', good: '21 degrees', bad: ['Both', '-40 degrees'] },
	{ from: 'HR', subj: 'Mandatory e-learning', body: 'Course: "Hammer Safety". Question 1: who should you hit with a hammer?', good: 'Nails', bad: ['Colleagues', 'All of the above'] },
	{ from: 'Chain Letter', subj: 'FWD: FWD: FWD: Bad luck!!!', body: 'Send this to 10 colleagues or your label printer will jam for seven years.', good: 'Delete', bad: ['Send to 10', 'Send to 100, be safe'] },
	{ from: '{boss}, The Boss', subj: 'Dress code', body: 'Someone came to work in slippers. It was me. Is it OK?', good: 'Looks great, boss', bad: ['You\'re fired', 'Barefoot is better'] },
	{ from: 'Kitchen Sign', subj: 'Your mother doesn\'t work here', body: 'Whoever left a mug in the sink: we have fingerprints. Is it yours?', good: 'I\'ll wash it', bad: ['Blame {a}', 'It\'s art'] },
	{ from: 'Customer', subj: 'Lost photos', body: 'My laptop fell in the lake with 9,000 photos on it. When did I last back up?', good: 'Bring it in, we\'ll look', bad: ['Ask the fish', 'In 1999'] },
	{ from: '{a}, Returns', subj: 'Toaster', body: 'A customer wants to return a toaster. There is still toast in it. Is that OK?', good: 'Yes, without the toast', bad: ['Only with butter', 'Eat the evidence'] },
	{ from: 'Lottery Winner Dept', subj: 'YOU WON!!', body: 'You won a lottery you never entered! Pay 500 kr to collect your 1,000,000 kr.', good: 'Mark as spam', bad: ['Pay 500 kr', 'Pay 1,000 kr to be sure'] },
	{ from: 'Customer', subj: 'My screen is black', body: 'My screen went completely black. Also there is a power cut. Could it be a virus?', good: 'Wait for the power', bad: ['Yes, burn it', 'Buy a new house'] },
	{ from: 'Robot Vacuum #3', subj: 'Help', body: 'I am stuck under the pallet again. This is the ninth time today. Please advise.', good: 'Lift it out', bad: ['Tell it to work harder', 'Sell it as used'] },
	{ from: '{a}, TV wall', subj: 'All the TVs', body: 'All 64 TVs in the shop show your inbox. Customers are reading along. Should I do something?', good: 'Unplug the cable', bad: ['Wave to them', 'Charge for tickets'] },
	{ from: 'Customer', subj: 'Robot vacuum', body: 'Your robot vacuum ate my sock, my homework and most of a rug. Who is responsible?', good: 'Empty the dust box', bad: ['The rug', 'It was hungry'] },
	{ from: '{a}, Till 1', subj: 'Priorities', body: 'I have a queue, a phone call and a fire. What do I do first?', good: 'The fire', bad: ['The phone', 'Take a break'] },
	{ from: 'Pest Control', subj: 'Your rats', body: 'We came, we saw, they were bigger than us. Is there anything they do not like?', good: 'The spray', bad: ['Being ignored', 'The hammer'] },
	{ from: '{a}, Building', subj: 'The planks', body: 'I put the wall planks up with two nails each. Four was not in the budget. Will they hold?', good: 'Bring more nails', bad: ['Use tape', 'Lean on them'] },
	{ from: 'Building Safety', subj: 'Fire extinguisher', body: 'Yearly check: do you know where your fire extinguisher is?', good: 'Next to the phone', bad: ['On fire', 'We sold it'] },
	{ from: 'Customer', subj: 'I am coming in person', body: 'Nobody answered my complaint from 1998. I have grown since then. When do you close on Friday?', good: '17:00 sharp', bad: ['We never close', 'Come at 16:59'] },
];

/** From people who recently met the hammer. */
export const FOLLOW_UPS: Email[] = [
	{ from: '{a}', subj: 'My head', body: 'Did you hit me with a hammer just now? I need to know for the insurance form.', good: 'You slipped', bad: ['Yes', 'Which time?'] },
	{ from: '{a}', subj: 'Painkillers', body: 'I spent 89 kr on headache pills. Can I get that back?', good: 'Yes, keep the receipt', bad: ['Come here and ask', 'No. Suffer'] },
	{ from: '{a}', subj: 'Seeing double', body: 'I see two of everything, so I gave a customer two TVs. Is that OK?', good: 'Please get one back', bad: ['Best day ever', 'Make it three'] },
	{ from: '{a}', subj: 'A bump', body: 'I have a bump on my head and cannot get my hat on. What should I do?', good: 'Put ice on it', bad: ['Bigger hat', 'Even it out'] },
	{ from: '{a}', subj: 'my diary', body: 'day 4: got hit with a hammer again. is this in my contract?', good: 'Ask HR about it', bad: ['Page 7', 'Day 5 will be worse'] },
	{ from: '{a}', subj: 'My question', body: 'I forgot what I wanted to ask you. Was it important?', good: 'Not at all', bad: ['Come back and check', 'It was about hammers'] },
	{ act: 'run', from: '{a}', subj: 'Running', body: 'I ran into something on my way to you. It was wooden. Should I slow down?', good: 'Yes, walk next time', bad: ['Run faster', 'Bring a friend'] },
	{ act: 'box', from: '{a}', subj: 'My helmet', body: 'My cardboard helmet is ruined. It is certified for rain but not for you. Order a new one?', good: 'Yes, order two', bad: ['No, stay bare', 'Use a bucket'] },
	{ act: 'roof', from: '{a}', subj: 'Ticket #1337 closed', body: 'Your ticket "There is someone in the ceiling" was closed because of a headache. Satisfied?', good: 'Very satisfied', bad: ['Reopen ticket', 'Reopen the ceiling'] },
	{ act: 'duck', from: '{a}', subj: 'Training', body: 'I have practised ducking for three weeks. What did I do wrong?', good: 'Nothing, well done', bad: ['Everything', 'Duck twice'] },
	{ act: 'desk', from: '{a}', subj: 'Under your desk', body: 'I left my phone, my shoe and my dignity under your desk. Can you send them back?', good: 'On their way', bad: ['Finders keepers', 'Only the shoe'] },
	{ act: 'buns', from: '{a}', subj: 'I am very disappointed', body: 'You hit me. ME. With a tray of buns. What do you have to say?', good: 'I am so sorry', bad: ['Were there buns left?', 'Reflex'] },
	{ act: 'boss', from: 'HR', subj: 'Incident report', body: '{a} has a hammer-shaped mark right on the forehead. Please describe what happened.', good: 'A tragic accident', bad: ['It felt great', 'See attached video'] },
];

export const REPLY_GOOD = ['Sent. Very professional.', 'Message sent!', 'Nice. Inbox hero.', 'Kind regards, Emmy.', 'Handled.'];
export const REPLY_BAD = ['HR has been cc\'d.', 'Oh no. You sent that.', 'That will come back to you.', 'Regret: sent.', '{boss} just sighed.'];

/** Puts names on an email. `from` fixes who {a} is. */
export function address(m: Email, from?: string): Email {
	const a = from ?? pick(STAFF).name, b = pick(STAFF.filter(p => p.name !== a)).name, boss = pick(BOSSES).name;
	const f = (t: string) => t.replaceAll('{a}', a).replaceAll('{b}', b).replaceAll('{boss}', boss);
	return { ...m, from: f(m.from), subj: f(m.subj), body: f(m.body), good: f(m.good), bad: [f(m.bad[0]), f(m.bad[1])] };
}
