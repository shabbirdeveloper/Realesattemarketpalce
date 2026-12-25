/* Texts of the service pages (v35): concierge, events, calendar, guides. Edit the words here. */

export const MAILTO = "davosrequests@gmail.com";
/* [key, title, icon, one line, what we need to know, three points] */
export const CONC = [
  ['transfers', 'Transfers and chauffeurs', 'car', 'A driver who knows the closed roads and checkpoints of the week.', 'Tell us the flight, the number of people and the luggage.', ['Airport to door, by limousine or van', 'A car on call through the day and evening', 'Routes planned around the security zone']],
  ['chef', 'Private chefs and dining', 'chef', 'Breakfast, dinner or a full reception in your own home.', 'Tell us the number of guests, the dates and any diets.', ['Private chef for one evening or all week', 'Receptions with service staff and drinks', 'Tables reserved in town, where possible']],
  ['security', 'Security and close protection', 'shield', 'Discreet protection for people, homes and meetings.', 'Tell us who needs protection, when and where.', ['Close protection for principals', 'Guards for homes and events', 'A security check of the property before arrival']],
  ['planning', 'Personal planning and local support', 'hand', 'One person in Davos who takes care of the details.', 'Tell us what you would like to hand over.', ['Daily schedule and reminders', 'Groceries, laundry, ski and winter gear', 'Help on site from arrival to departure']]
];
export const EVSV = [
  ['hosting', 'Event planning and hosting', 'people', 'A breakfast for ten or an evening for two hundred: venue, catering, technology and guests from one hand.', 'Tell us the date, the number of guests and the kind of event.', ['Venue and set-up', 'Catering and service staff', 'Guest list and welcome desk']],
  ['attend', 'Attend the right events', 'ticket', 'We look through the programme of the week and suggest what fits your goals.', 'Tell us your topics and the people you want to meet.', ['A personal shortlist for each day', 'Help with registrations', 'A plan that leaves time between events']],
  ['speaking', 'Speaking engagements', 'mic', 'Panels, fireside talks and interviews for your speakers.', 'Tell us the speaker, the topic and the languages.', ['Matching stages and hosts', 'Speaker profile and briefing', 'Coordination on the day']],
  ['media', 'Brand visibility and media', 'play', 'Be seen and heard while the world looks at Davos.', 'Tell us the message and the audience.', ['Interviews and studio time', 'Photo and film teams', 'Content for your own channels']],
  ['badge', 'Hotel badge coordination', 'badge', 'Support with the access badges needed for hotels inside the security zone.', 'Tell us the hotel, the dates and the number of people.', ['A clear list of what is needed', 'Applications kept on schedule', 'Changes handled until arrival']],
  ['advertising', 'Advertising space', 'sign', 'Windows, façades and shop fronts on the Promenade.', 'Tell us the size, the dates and your budget.', ['Shop fronts and windows', 'Outdoor and digital screens', 'Production and installation']]
];
export const VENUES = [['Shop fronts on the Promenade', 'A house of your own on the main street, for one day or all week.'], ['Hotel salons', 'Meeting rooms and halls inside the hotels, with service on site.'], ['Private chalets', 'Quiet dinners and talks behind closed doors.'], ['Hard Rock Spa (Basement)', 'Event venue. Details on request.'], ['Restaurant Gemsli', 'Event venue. Details on request.']];
export const FAQE = [['When should we start planning?', 'As early as you can. Good spaces on the Promenade are often agreed months ahead. For January 2027, send your request now and we tell you openly what is still possible.'], ['Do our guests need a badge?', 'It depends on the place. The Congress Centre and some hotels are inside the security zone and need one. Many venues on the Promenade are open to registered guests.'], ['Can you arrange only one part?', 'Yes. You can ask for a venue, a chef or a driver on its own.'], ['What does it cost?', 'Every request gets its own proposal. Nothing is booked before you agree to it.']];
export const STEPS3 = [['Tell us what you need', 'A few lines are enough: what, when and for how many people.'], ['We propose a plan', 'You receive options with clear prices. Change them until they fit.'], ['We run it with you', 'One contact stays with you before, during and after the week.']];

/* The week, day by day. Only publicly announced events are listed; the host decides on access and may change the times. */
export const EVDAYS = ['2027-01-16', '2027-01-17', '2027-01-18', '2027-01-19', '2027-01-20', '2027-01-21', '2027-01-22', '2027-01-23'];
export const ACCESS = { Open: 'Open to everyone', Registration: 'Register with the host', Application: 'Apply with the host', Invitation: 'By invitation only', Paid: 'Paid ticket' };
export const EVENTS = [
  ['World Economic Forum Annual Meeting', 'World Economic Forum', 'Congress Centre', 18, 22, 'Invitation'],
  ['Economist Impact Davos Hub', 'Economist Impact', '', 18, 22, 'Registration'], ['House of Europe', 'House of Europe', '', 18, 22, 'Registration'], ['Journal House', 'The Wall Street Journal', 'Grandhotel Belvédère', 18, 22, 'Invitation'],
  ['Axios House', 'Axios', '', 18, 21, 'Registration'], ['Bloomberg House', 'Bloomberg', '', 18, 21, 'Registration'], ['House of Belgium', 'House of Belgium', 'Promenade 45', 18, 21, 'Registration'], ['The Hub Davos', 'The Hub Davos', 'Obere Strasse 33', 18, 21, 'Application'], ['FT House', 'Financial Times', 'Hotel Waldhuus', 18, 21, 'Invitation'], ['Frontiers Science House', 'Frontiers', 'Hotel Schweizerhof, Promenade 50', 18, 21, 'Invitation'],
  ['House of Switzerland', 'House of Switzerland', 'Indoor ice rink', 19, 21, 'Open'], ['Longevity Investors Lunch', 'Longevity Investors', 'Hotel Seehof', 19, 19, 'Application'],
  ['Davos Leadership Gathering', 'Davos Leadership Gathering', 'AlpenGold Hotel', 20, 20, 'Registration'], ['Global Food Systems Forum', 'Newsweek', 'Hotel Parsenn', 20, 20, 'Registration'],
  ['EmTech Invest', 'EmTech Invest', 'Grandhotel Belvédère', 21, 21, 'Paid'], ['Italian Day', 'Italian House Davos', '', 21, 21, 'Registration']
].map(([t, h, p, a, b, x], i) => ({ id: 'e' + i, t, h, p, from: `2027-01-${a}`, to: `2027-01-${b}`, x }));

export const GUIDES = [
  ['Getting to Davos', 'car', [['By car', 'From Zurich Airport it is about 150 km, or two hours on a clear day. Plan more time for snow and for the checks before the town.'], ['By train', 'From Zurich Airport to Davos takes around two and a half to three hours, usually with a change in Zurich and in Landquart. The line stops at both Davos Dorf and Davos Platz.'], ['By helicopter', 'Flights are limited during the meeting and need permission. Ask the concierge early.']]],
  ['Finding your way in town', 'sign', [['Davos Platz', 'The southern centre, with shops, restaurants and many hotels along the Promenade.'], ['Davos Dorf', 'The northern end, close to the lake and the Parsenn railway.'], ['The Congress Centre', 'It lies between the two, a short walk from the Promenade.'], ['Wolfgang, Clavadel, Frauenkirch, Glaris and Wiesen', 'Quieter places outside the centre. Count on a car, a bus or a train.'], ['Klosters', 'The next town down the valley, linked to Davos by road and rail.']]],
  ['The week of the meeting', 'shield', [['Security zone', 'Roads around the Congress Centre are closed or controlled. Carry your identity document and your badge at all times.'], ['Traffic', 'Cars are often slower than walking. A home within fifteen minutes on foot saves a lot of time.'], ['Shoes', 'The pavements are icy in January. Bring shoes with a good grip.']]],
  ['Your home for the week', 'bed', [['Arrival and departure', 'Homes are let for the WEF week. Arrival and key handover are agreed with you before the stay.'], ['What is included', 'White hotel-style bed linen and daily housekeeping. In homes, daily bed making can be added at extra cost.'], ['House rules', 'No pets and no outdoor shoes inside. Please respect the quiet hours and keep garage exits clear.'], ['Prices', 'VAT of 3.8% and a refundable deposit of 10% are added to the rent. The local visitor’s tax is paid on top.']]]
];

export const ALL_SERVICES = [...CONC, ...EVSV];
export const TOPICS = ["Accommodation", ...ALL_SERVICES.map((s) => s[1]), "Something else"];
