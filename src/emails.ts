// The inbox. `good` is the right answer, `bad` are the two wrong ones. Order is shuffled in game.
// Keep bodies under about 150 characters and answers under 34: they are read between swings.

export interface Email {
	from: string;
	subj: string;
	body: string;
	good: string;
	bad: [string, string];
	/** Sent by someone you just hit. */
	who?: string;
}

export const EMAILS: Email[] = [
	{ from: 'Kenneth, Accounting', subj: 'Receipt #4471', body: 'You bought a hammer for 349 kr on the company card. Which account do I book it under?', good: 'Office supplies', bad: ['Weapons', 'Göran\'s birthday gift'] },
	{ from: 'Prince Adewale', subj: 'URGENT business', body: 'Dear friend, I have 40 million dollars for you. I only need your bank PIN and a photo of your hammer.', good: 'Delete', bad: ['Send the PIN', 'Send hammer photo'] },
	{ from: 'IT Helpdesk', subj: 'Password expired', body: 'Your password has expired. Click www.totally-real-it.biz and type in your old one.', good: 'Report as phishing', bad: ['Click the link', 'Reply "hammer123"'] },
	{ from: 'Birgitta, Fika', subj: 'Friday fika', body: 'It is your turn to bring something for fika on Friday. What will you bring?', good: 'Cinnamon buns', bad: ['A hammer', 'Rice cakes'] },
	{ from: 'Göran, The Boss', subj: 'Quick status', body: 'How is the project going? One word is enough.', good: 'Great', bad: ['What project?', 'Hammering along'] },
	{ from: 'HR', subj: 'Headaches in the office', body: 'Sick leave for headaches is up 800%. Do you know anything about this?', good: 'Bad ventilation', bad: ['Yes', 'Only 800?'] },
	{ from: 'Gunilla, Payroll', subj: 'CAPS LOCK', body: 'HOW DO I TURN OFF THE BIG LETTERS? I HAVE BEEN SHOUTING SINCE TUESDAY.', good: 'Press Caps Lock', bad: ['SHOUT BACK', 'Buy smaller letters'] },
	{ from: 'Jessica, Marketing', subj: 'New slogan', body: 'Pick one for the campaign! Needs to be positive and not get us sued.', good: '"We care about you"', bad: ['"Get hammered"', '"No refunds, ever"'] },
	{ from: 'Ulf, IT', subj: 'Server room', body: 'Someone plugged a waffle iron into the UPS. The server smells amazing but it is down. Was it you?', good: 'No', bad: ['Yes, want one?', 'Define "waffle"'] },
	{ from: 'Patrik, Consultant', subj: 'Synergy workshop', body: 'I booked eight hours to discuss how we can have fewer meetings. Can you join?', good: 'Decline', bad: ['Accept', 'Accept and bring a friend'] },
	{ from: 'Sven-Åke, Facilities', subj: 'Dents', body: 'Found hammer-shaped dents in the wall by your desk. Any idea what made them?', good: 'Woodpeckers', bad: ['My hammer', 'Kenneth\'s head'] },
	{ from: 'Mum', subj: 'Dinner on Sunday?', body: 'Are you eating properly? Come home on Sunday. I am making meatballs.', good: 'Yes please!', bad: ['Unsubscribe', 'Send an agenda first'] },
	{ from: 'Newsletter Deluxe', subj: '73% OFF PAPERCLIPS', body: 'You are receiving this because you once looked at a paperclip in 1998.', good: 'Unsubscribe', bad: ['Buy 10,000', 'Forward to everyone'] },
	{ from: 'Everyone (all-staff)', subj: 'RE: RE: RE: Who took my yoghurt?', body: 'Please stop replying to all. I repeat, STOP replying to all.', good: 'Say nothing', bad: ['Reply all: "OK"', 'Reply all: "Me too"'] },
	{ from: 'Lill-Magnus, Intern', subj: 'coffee', body: 'hi! i made coffee but forgot the filter, the water AND the coffee. now what?', good: 'Turn it off', bad: ['Serve it to Göran', 'You\'re promoted'] },
	{ from: 'Customer', subj: 'Invoice is wrong', body: 'I ordered 2 chairs. You sent an invoice for 2,000 chairs. And also 2,000 chairs.', good: 'So sorry, fixing it', bad: ['Enjoy the chairs', 'Sit down'] },
	{ from: 'Göran, The Boss', subj: 'Your salary talk', body: 'You asked for a raise. We can offer a fruit basket. Shared with floor 3. Thoughts?', good: 'Let\'s talk numbers', bad: ['I love fruit!', 'I have a hammer'] },
	{ from: 'Building Safety', subj: 'Fire drill at 14:00', body: 'When the alarm rings, leave calmly by the stairs. What do you NOT use?', good: 'The lift', bad: ['The stairs', 'My legs'] },
	{ from: 'Gunilla, Payroll', subj: 'Time report', body: 'You wrote 6 hours of "miscellaneous whacking". Is there a proper code for this?', good: 'Internal communication', bad: ['Leisure', 'Overtime x3'] },
	{ from: 'Ulf, IT', subj: 'New mouse', body: 'You reported that your mouse is broken. What is wrong with it?', good: 'It doesn\'t click', bad: ['It ate the cheese', 'I hit it. Hard.'] },
	{ from: 'Wellness Team', subj: 'Mindful Monday', body: 'How do you deal with stress at work? Best answer wins a yoga mat!', good: 'Deep breaths', bad: ['Blunt objects', 'I don\'t'] },
	{ from: 'Kenneth, Accounting', subj: 'Rounding error', body: 'The books are off by 1 krona. I have worked all night. Do you have the missing krona?', good: 'Give him 1 kr', bad: ['Take another krona', 'Reply "lol"'] },
	{ from: 'Jessica, Marketing', subj: 'Logo v47_final_FINAL2', body: 'Which one of the 47 logos do we go with? They are all the same logo.', good: 'The first one', bad: ['Make 47 more', 'Comic Sans'] },
	{ from: 'Lift Company', subj: 'Lift music', body: 'Your lift has played the same bossa nova since 1994. Shall we change it?', good: 'Never. It\'s a classic', bad: ['Death metal', 'Remove the lift'] },
	{ from: 'Patrik, Consultant', subj: 'Invoice', body: '1 h thinking about you: 2,400 kr. 1 h writing this invoice: 2,400 kr. OK to pay?', good: 'Reject invoice', bad: ['Pay double', 'Pay in buns'] },
	{ from: 'Parking', subj: 'Moose in the car park', body: 'There is a moose next to your car. It looks at the car. What do we do?', good: 'Leave it alone', bad: ['Offer it a job', 'Honk'] },
	{ from: 'Sven-Åke, Facilities', subj: 'Temperature', body: 'Half the office says it is too hot. Half says too cold. What do I set it to?', good: '21 degrees', bad: ['Both', '-40 degrees'] },
	{ from: 'HR', subj: 'Mandatory e-learning', body: 'Course: "Hammer Safety". Question 1: who should you hit with a hammer?', good: 'Nails', bad: ['Colleagues', 'All of the above'] },
	{ from: 'Chain Letter', subj: 'FWD: FWD: FWD: Bad luck!!!', body: 'Send this to 10 colleagues or your printer will jam for seven years.', good: 'Delete', bad: ['Send to 10', 'Send to 100, be safe'] },
	{ from: 'Göran, The Boss', subj: 'Dress code', body: 'Someone came to work in slippers. It was me. Is it OK?', good: 'Looks great, boss', bad: ['You\'re fired', 'Barefoot is better'] },
	{ from: 'Kitchen Sign', subj: 'Your mother doesn\'t work here', body: 'Whoever left a mug in the sink: we have fingerprints. Is it yours?', good: 'I\'ll wash it', bad: ['Blame the intern', 'It\'s art'] },
	{ from: 'Ulf, IT', subj: 'Backup', body: 'Quick check. When did you last back up your files?', good: 'This morning', bad: ['What is a backup?', 'In 1999'] },
	{ from: 'Travel Desk', subj: 'Trip to Skövde', body: 'Conference in Skövde, two days. Train or company bicycle?', good: 'Train', bad: ['Bicycle', 'Trebuchet'] },
	{ from: 'Lottery Winner Dept', subj: 'YOU WON!!', body: 'You won a lottery you never entered! Pay 500 kr to collect your 1,000,000 kr.', good: 'Mark as spam', bad: ['Pay 500 kr', 'Pay 1,000 kr to be sure'] },
	{ from: 'Gunilla, Payroll', subj: 'My screen is black', body: 'My screen went completely black. Also there is a power cut. Could it be a virus?', good: 'Wait for the power', bad: ['Yes, burn it', 'Reinstall Gunilla'] },
	{ from: 'Office Plants', subj: 'Watering schedule', body: 'The ficus by your desk is looking sad. It is plastic. Can you water it?', good: 'No need', bad: ['Twice a day', 'Give it coffee'] },
];

/** Follow-ups from people who recently met the hammer. */
export const FOLLOW_UPS: Email[] = [
	{ who: 'kenneth', from: 'Kenneth, Accounting', subj: 'My head', body: 'Did you hit me with a hammer just now? I need to know for the insurance form.', good: 'You slipped', bad: ['Yes', 'Which time?'] },
	{ who: 'kenneth', from: 'Kenneth, Accounting', subj: 'Painkillers', body: 'I spent 89 kr on headache pills. Is that deductible?', good: 'Yes, medical expense', bad: ['Come here and ask', 'No. Suffer'] },
	{ who: 'gunilla', from: 'Gunilla, Payroll', subj: 'Seeing double', body: 'I see two of everything, so I paid everyone double salary. Is that OK?', good: 'Please undo it', bad: ['Best day ever', 'Make it triple'] },
	{ who: 'gunilla', from: 'Gunilla, Payroll', subj: 'A bump', body: 'I have a bump on my head and cannot get my hat on. What should I do?', good: 'Put ice on it', bad: ['Bigger hat', 'Even it out'] },
	{ who: 'magnus', from: 'Lill-Magnus, Intern', subj: 'my diary', body: 'day 4: got hit with a hammer again. is this in my contract?', good: 'Ask HR about it', bad: ['Page 7', 'Day 5 will be worse'] },
	{ who: 'magnus', from: 'Lill-Magnus, Intern', subj: 'reference letter', body: 'can you write me a reference? my mum says i should "get out of there".', good: 'Of course!', bad: ['"Good target"', 'Who is this?'] },
	{ who: 'jessica', from: 'Jessica, Marketing', subj: 'OMG the bump', body: 'My bump is trending! 12k likes! Can I get another one on the left side?', good: 'Please rest instead', bad: ['On my way', 'Bigger one?'] },
	{ who: 'svenake', from: 'Sven-Åke, Facilities', subj: 'Helmet', body: 'My helmet broke. It is certified for falling bricks but not for you. Order a new one?', good: 'Yes, order two', bad: ['No, stay bare', 'Use a bucket'] },
	{ who: 'ulf', from: 'Ulf, IT', subj: 'Ticket #1337 closed', body: 'Your ticket "Ulf is in the ceiling" was closed because Ulf has a headache. Satisfied?', good: 'Very satisfied', bad: ['Reopen ticket', 'Reopen Ulf'] },
	{ who: 'patrik', from: 'Patrik, Consultant', subj: 'Learnings', body: 'Key takeaway from our hammer touchpoint: ouch. Shall we schedule a follow-up?', good: 'No', bad: ['Weekly', 'Daily stand-up'] },
	{ who: 'birgitta', from: 'Birgitta, Fika', subj: 'I am very disappointed', body: 'You hit me. ME. With a tray of buns. What do you have to say?', good: 'I am so sorry', bad: ['Were there buns left?', 'Reflex'] },
	{ who: 'goran', from: 'HR', subj: 'Incident report', body: 'The boss has a hammer-shaped mark on his forehead. Please describe what happened.', good: 'A tragic accident', bad: ['It felt great', 'See attached video'] },
];

export const REPLY_GOOD = ['Sent. Very professional.', 'Message sent!', 'Nice. Inbox hero.', 'Kind regards, you.', 'Handled.'];
export const REPLY_BAD = ['HR has been cc\'d.', 'Oh no. You sent that.', 'That will come back to you.', 'Regret: sent.', 'Göran just sighed.'];
