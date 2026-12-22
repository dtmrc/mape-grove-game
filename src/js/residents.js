// residents.js: named townsfolk with whole lives on the game clock (2026-12-07).
// diet: "npcs should have fully integrated lives. like if i follow one from dusk to dawn, they should have a fully
// thought out life and daily routine".
// 22 residents, each with a home (a house door, a motel room, the flat over the pizza place), a job and a day plan of
// blocks on the 24 h clock: sleep, breakfast, the walk to work, the shift (indoors, or outdoors: sweeping the shop
// front, under a hood at Duke's, hoeing at Sawyer Farm, the mail route, washing the fire engine), lunch, errands,
// friends, evening porch / stroll / the Rusty Spur, home, lights out. Night people too: the nurse and the motel clerk
// walk to their night shifts, the baker leaves at 3 AM, the bartender closes at 1:30, two teens sneak out to the Green
// at midnight, and old Mr. Abernathy can't sleep and walks the east side until he sits on the dock to watch the sun come up.
// Everyone walks the real road graph on the shoulders at walking pace, and leaves early enough to be on time
// (route length / speed). Followed or not, a resident is where their day says.
//
// Cost: residents are a few numbers each (block index, position along a route). One tick every 0.25 s for all of them.
// Only residents outdoors within ~85 m of Goobles get a body (a normal game.js ped with p.res set); everyone else is
// abstract. Indoors = no body. Routes come from a cached Dijkstra over the road graph (computed when someone leaves).
// streetlife.js does their poses (sit, chat, sweep...), greetings (with their name and plan) and memory of Goobles.
// Flag: RESIDENTS.on. Debug/QA: window.__RES (list(), who(id), find(name), sched(id)).
import { NODES, ADJ, EDGES } from './world.js';
import { makeHuman, animBiped } from './models.js';

export const RESIDENTS = { on: true };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const till = (h, t) => (((t - h) % 24) + 24) % 24;            // hours from h forward to t
const fmt = (h) => { h = ((h % 24) + 24) % 24; const H = Math.floor(h), M = Math.round((h - H) * 60) % 60, hh = H % 12 || 12; return `${hh}${M ? ':' + String(M).padStart(2, '0') : ''} ${H < 12 ? 'AM' : 'PM'}`; };
const pick = (a) => a[(Math.random() * a.length) | 0];
// The game clock runs 60x (a game hour is a real minute), so a 150 m walk at walking pace would eat 1.5 game hours.
// Trips are planned (and simulated off-screen) at PLAN m/s, a bike / a lift / the bus in spirit. Bodies on screen walk at
// their own pace, so someone Goobles follows the whole way arrives a bit late, and skips a stop if there's no time left.
const PLAN = 3.2;
const angTo = (a, b) => { let d = b - a; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; return d; };

// ---------------------------------------------------------------- names for places
const NICE = { diner: "Rosie's", donut: 'the Donut Hole', quik: 'the Quik Stop', pizza: "Frank's Pizza", green: 'the Green', park: 'Lakeside Park', dock: 'the dock',
  school: 'the high school', hospital: 'the hospital', fireStation: 'the fire station', church: 'church', station: 'the station', feed: 'the feed store',
  wash: 'the car wash', motelPool: 'the motel pool', hoaLot: 'the HOA office', tower: 'the water tower' };
// look shorthands
const SCRUBS = { shirt: 0x3aa6a0, pants: 0x3aa6a0 }, MAIL = { shirt: 0x9cc3e6, pants: 0x1f2f4f, cap: 0x1f2f4f }, MECH = { shirt: 0x2e4f86, pants: 0x2e4f86, longSleeve: true };

// ---------------------------------------------------------------- the cast
// home: house door index (places.doors) or a place key. Schedule: [hour, kind, where, extra]. kinds:
//   in (indoors: sleep, work, eat, errand, visit)   out (an outdoor activity: act = stand|sit|sweep|fix|window|text|call)
//   loop (walk a list of points: stroll / jog / mail route, `pause` s at each)   meet (outdoors with resident `with`)
// `what` is how they'd describe the block if Goobles asks.
const CAST = [
  { id: 'doris', name: 'Doris Pemberton', age: 71, job: 'retired school librarian', home: 11, speed: 1.45, look: { skin: 0xf1d0b5, hair: 0xdedede, shirt: 0x8a5a9a, pants: 0x5a4a6a, cardigan: 0xb07ab0, glasses: true, bun: true },
    bits: ['Overdue books. Forty years of overdue books.', 'The pigeons know my schedule better than I do.', 'Pastor Jim comes by at three. I made lemon bars.'],
    sched: [[6.5, 'in', 'home', { what: 'Up with the birds' }], [7.2, 'in', 'donut', { what: 'Coffee and a cruller' }], [8, 'out', 'green', { act: 'sit', sub: 'feed', what: 'feeding the pigeons' }],
      [10.5, 'in', 'postOffice', { what: 'mailing my grandson his birthday card' }], [12, 'in', 'home', { what: 'Lunch and my program' }], [15, 'in', 'home', { what: 'Pastor Jim is visiting' }],
      [17.5, 'in', 'home', { what: 'Supper' }], [19, 'out', 'home', { act: 'stand', what: 'enjoying the evening on my step' }], [21, 'in', 'home', { what: 'Bed. Old bones.', sleep: true }]] },
  { id: 'jim', name: 'Pastor Jim Whitaker', age: 58, job: 'pastor (lives in the rectory behind the church)', home: 'church', speed: 1.6, look: { shirt: 0x1c1c22, pants: 0x1c1c22, longSleeve: true, hair: 0x7a7a7a, glasses: true },
    bits: ['Sermon this week is about patience. Gary inspired it.', 'Forty minutes of patience. Then the parking lot.', 'Doris makes the best lemon bars in the county.'],
    sched: [[6, 'in', 'home', { what: 'Morning prayers' }], [7.5, 'in', 'home', { what: 'writing Sunday\'s sermon' }], [12, 'in', 'diner', { what: 'the meatloaf special' }],
      [13, 'in', 'church', { what: 'choir practice' }], [14.7, 'in', { door: 11 }, { what: 'visiting Doris', visit: 'doris' }], [16, 'in', 'church', { what: 'counselling hours' }],
      [18, 'in', 'home', { what: 'Supper' }], [20, 'loop', ['church', 'green', 'donut', 'church'], { what: 'my evening walk' }], [21.5, 'in', 'home', { what: 'Good night', sleep: true }]] },
  { id: 'sam', name: 'Sam Whitfield', age: 44, job: 'baker at the Donut Hole', home: 13, speed: 1.7, look: { shirt: 0xf4f0e8, pants: 0x6a5a4a, cap: 0xf4f0e8, skin: 0xa86f48 },
    bits: ['Three AM. Every day. You get used to it. You don\'t.', 'Flour in places flour should never be.', 'Crullers are an art form.'],
    sched: [[2.8, 'in', 'home', { what: 'Alarm. Ugh.' }], [3.2, 'in', 'donut', { what: 'the dough doesn\'t knead itself' }], [11, 'out', 'green', { act: 'sit', what: 'a nap in the sun' }],
      [12.5, 'in', 'quik', { what: 'scratch tickets' }], [13, 'in', 'home', { what: 'lunch and a lie-down' }], [17, 'out', 'home', { act: 'stand', what: 'watering the lawn' }],
      [18, 'in', 'home', { what: 'Dinner' }], [19.5, 'in', 'home', { what: 'Bed at seven-thirty. Baker\'s hours.', sleep: true }]] },
  { id: 'ray', name: 'Ray Okafor', age: 39, job: "mechanic at Duke's Auto Repair", home: 14, speed: 1.8, look: { ...MECH, skin: 0x7a4b2e, hair: 0x111111, cap: 0xd04020 },
    bits: ['That noise your car makes? That\'s money.', 'Duke owes me a raise and a new creeper.', 'Ever seen a cat change oil? Me neither.'],
    sched: [[6.3, 'in', 'home', { what: 'Coffee, black' }], [7.5, 'out', 'mechanic', { act: 'fix', what: 'swapping an alternator' }], [12, 'in', 'pizza', { what: 'two slices, pepperoni' }],
      [12.8, 'out', 'mechanic', { act: 'fix', what: 'brake job for Mrs. Pemberton' }], [17.3, 'in', 'quik', { what: 'a six-pack and a lottery ticket' }], [18.2, 'in', 'home', { what: 'Dinner. Then the game.' }],
      [20, 'out', 'home', { act: 'call', what: 'calling my brother in Tulsa' }], [21, 'in', 'home', { what: 'Ballgame on the radio' }], [22.5, 'in', 'home', { what: 'Sleep', sleep: true }]] },
  { id: 'hank', name: 'Hank Delaney', age: 63, job: "owner of Hank's Hardware", home: 16, speed: 1.5, look: { shirt: 0xb03a2e, pants: 0x34495e, hair: 0xaaaaaa, cap: 0x2f6a3a },
    bits: ['If it can\'t be fixed with duct tape, you\'re not using enough.', 'Forty years on this street. Seen it all. Never seen a cat with a truck.', 'Dale over at the yard works too hard.'],
    sched: [[5.8, 'in', 'home', { what: 'Breakfast' }], [6.6, 'out', 'hardware', { act: 'sweep', what: 'sweeping out front before I open' }], [7.5, 'in', 'hardware', { what: 'running the store' }],
      [12, 'in', 'diner', { what: 'lunch at Rosie\'s' }], [13, 'in', 'hardware', { what: 'inventory. Again.' }], [18, 'in', 'home', { what: 'Dinner' }],
      [19.5, 'loop', ['hardware', 'mechanic', 'diner', 'clothing', 'hardware'], { what: 'my evening constitutional' }], [21, 'in', 'home', { what: 'Bed', sleep: true }]] },
  { id: 'mona', name: 'Mona Fischer', age: 35, job: 'mail carrier', home: 27, speed: 1.9, look: { ...MAIL, skin: 0xe8b894, hair: 0xc9a25a },
    bits: ['Neither rain nor snow nor raccoons.', 'The Hendersons get a LOT of catalogues.', 'A dog bit me in 2019. I remember. He remembers.'],
    sched: [[5.8, 'in', 'home', { what: 'Breakfast' }], [6.6, 'in', 'postOffice', { what: 'sorting the route' }],
      [8.2, 'loop', 'mailEast', { pause: 5, act: 'mail', what: 'the east side route' }], [12.5, 'in', 'dollar', { what: 'lunch from the Dollar Barn. Don\'t judge.' }],
      [13.2, 'loop', 'mailEast', { pause: 5, act: 'mail', what: 'finishing the route' }], [16, 'in', 'postOffice', { what: 'clocking out' }], [17, 'in', 'home', { what: 'Feet up' }],
      [19.3, 'out', 'home', { act: 'text', what: 'catching up on messages' }], [20.5, 'in', 'home', { what: 'TV' }], [22, 'in', 'home', { what: 'Sleep', sleep: true }]] },
  { id: 'linda', name: 'Linda Vasquez', age: 41, job: 'night nurse at the hospital', home: 29, speed: 1.8, look: { ...SCRUBS, skin: 0xc68e64, hair: 0x2b1d0e },
    bits: ['Twelve-hour shifts. I dream in beeps.', 'If you get hit by a car tonight, ask for me.', 'Coffee is a food group on nights.'],
    sched: [[7.3, 'in', 'home', { what: 'Sleep. Do not knock.', sleep: true }], [15, 'in', 'home', { what: 'Breakfast at three in the afternoon' }],
      [16, 'in', 'dollar', { what: 'groceries' }], [17, 'in', 'home', { what: 'Dinner with the kids' }], [19.8, 'out', 'home', { act: 'call', what: 'calling my sister' }],
      [21, 'in', 'hospital', { what: 'night shift', work: true }], [6.6, 'out', 'hospital', { act: 'stand', what: 'five minutes of fresh air after the shift' }]] },
  { id: 'gloria', name: 'Gloria Hutchins', age: 52, job: 'night clerk at the Juniper Motor Inn', home: 28, speed: 1.6, look: { shirt: 0xd8b030, pants: 0x34495e, skin: 0xf1c9a5, hair: 0x7a3b13, glasses: true },
    bits: ['Room 6 is haunted. I don\'t rent room 6.', 'Truckers, ghost hunters and one very lost tourist. That\'s a Tuesday.', 'Bernie closes the Spur at one-thirty. I hear him singing.'],
    sched: [[8, 'in', 'home', { what: 'Sleeping off the night', sleep: true }], [15, 'in', 'home', { what: 'Coffee' }], [16, 'in', 'bank', { what: 'depositing my check' }],
      [17, 'in', 'home', { what: 'Dinner and crosswords' }], [21, 'in', 'motel', { what: 'night desk', work: true }], [3, 'out', 'motel', { act: 'stand', what: 'checking the parking lot' }],
      [3.5, 'in', 'motel', { what: 'the long end of the night' }], [6.6, 'in', 'home', { what: 'breakfast, then bed' }]] },
  { id: 'bernie', name: 'Bernie Kowalski', age: 57, job: 'bartender at the Rusty Spur', home: 'motel', speed: 1.5, look: { shirt: 0x2c2c2c, pants: 0x1c2833, skin: 0xe8b894, hair: 0x5a3a1a, bald: true },
    bits: ['Last call is at one. Gloria\'s at the desk if you need a room.', 'I\'ve heard every story twice.', 'Dale\'s tab is longer than Main Street.'],
    sched: [[1.6, 'in', 'home', { what: 'Bed. Finally.', sleep: true }], [10, 'in', 'home', { what: 'Waking up slow' }], [11, 'in', 'dollar', { what: 'limes. Always limes.' }],
      [12, 'out', 'motelPool', { act: 'stand', what: 'staring at the pool' }], [13, 'in', 'home', { what: 'Lunch' }], [15, 'out', 'roadhouse', { act: 'sweep', what: 'hosing down the lot' }],
      [15.6, 'in', 'roadhouse', { what: 'pouring drinks till one-thirty', work: true }]] },
  { id: 'dale', name: 'Dale Brooks', age: 33, job: "yard hand at Hank's Lumber Yard", home: 15, speed: 1.9, look: { shirt: 0x7a4a2a, pants: 0x3a5a8a, skin: 0xf1c9a5, hair: 0xc9a25a, cap: 0x3a5a2a },
    bits: ['Two-by-fours don\'t carry themselves.', 'Happy hour is a state of mind.', 'Hank says I work too hard. Hank\'s right.'],
    sched: [[5.6, 'in', 'home', { what: 'Coffee' }], [6.6, 'out', 'lumber', { act: 'sweep', what: 'stacking lumber' }], [11.8, 'in', 'hardware', { what: 'lunch with Hank' }],
      [12.6, 'out', 'lumber', { act: 'sweep', what: 'loading a contractor\'s truck' }], [16, 'in', 'pizza', { what: 'a beer and a slice at Frank\'s' }],
      [18, 'out', 'mechanic', { act: 'stand', what: 'shooting the breeze at Duke\'s' }], [19.5, 'in', 'home', { what: 'Dinner' }], [22.5, 'in', 'home', { what: 'Sleep', sleep: true }]] },
  { id: 'sal', name: 'Sal Benedetto', age: 66, job: "barber, Sal's Barber", home: 20, speed: 1.4, look: { shirt: 0xf4f4f4, pants: 0x2c2c2c, hair: 0xcccccc, skin: 0xe4b894 },
    bits: ['Fifty years of haircuts. I could do yours, but you\'re all hair.', 'Everybody tells the barber everything.', 'Bev next door wants to paint my pole teal. Over my dead body.'],
    sched: [[6.5, 'in', 'home', { what: 'Shave and coffee' }], [8.3, 'in', 'barber', { what: 'cutting hair' }], [15, 'out', 'barber', { act: 'stand', what: 'my afternoon break' }],
      [15.4, 'in', 'barber', { what: 'the four o\'clock rush' }], [17.4, 'in', 'diner', { what: 'dinner at Rosie\'s' }], [18.6, 'in', 'home', { what: 'Home' }],
      [20, 'out', 'home', { act: 'stand', what: 'watching the street' }], [22.3, 'in', 'home', { what: 'Sleep', sleep: true }]] },
  { id: 'bev', name: 'Bev Carlisle', age: 48, job: "owner of Bev's Threads", home: 18, speed: 1.6, look: { shirt: 0xe87aa6, pants: 0x34495e, skin: 0xf1c9a5, hair: 0x7a3b13, longSleeve: true },
    bits: ['Teal is the color of the season. Tell Sal.', 'Nobody in this town owns a belt.', 'I\'d dress you, but you\'d shed on everything.'],
    sched: [[7, 'in', 'home', { what: 'Getting ready. It takes a while.' }], [9.2, 'in', 'clothing', { what: 'running the shop' }], [12.5, 'out', 'pawn', { act: 'window', what: 'window shopping on my lunch' }],
      [13.2, 'in', 'clothing', { what: 'restocking' }], [18, 'in', 'hardware', { what: 'picking up hooks for the shop' }], [19.3, 'in', 'home', { what: 'Dinner' }],
      [21, 'out', 'home', { act: 'call', what: 'calling my mother' }], [21.6, 'in', 'home', { what: 'Bed', sleep: true }]] },
  { id: 'priya', name: 'Priya Natarajan', age: 29, job: 'teller at First Farmers Bank', home: 26, speed: 1.8, look: { shirt: 0x2e6fa1, pants: 0x1c2833, skin: 0xa86f48, hair: 0x111111, longSleeve: true },
    bits: ['No, I can\'t open the vault for a cat.', 'I count money all day and have none.', 'Evening walks are the only thing keeping me sane.'],
    sched: [[6.5, 'in', 'home', { what: 'Breakfast' }], [7.8, 'in', 'bank', { what: 'teller window' }], [12.3, 'in', 'dollar', { what: 'lunch' }], [13, 'in', 'bank', { what: 'more teller window' }],
      [17, 'in', 'postOffice', { what: 'returning a package' }], [17.8, 'in', 'home', { what: 'Dinner' }], [19.3, 'loop', ['bank', 'hospital', 'motel', 'roadhouse', 'dollar', 'bank'], { what: 'my evening walk' }],
      [21, 'in', 'home', { what: 'Reading' }], [23, 'in', 'home', { what: 'Sleep', sleep: true }]] },
  { id: 'frank', name: 'Frank Moretti', age: 55, job: 'pizza man (lives upstairs)', home: 'pizza', speed: 1.4, look: { shirt: 0xf4f4f4, pants: 0x2c2c2c, skin: 0xe8b894, hair: 0x111111, cap: 0xc0392b },
    bits: ['The secret is the sauce. The other secret is more sauce.', 'Ray buys two slices every day at noon. Like a clock.', 'Those Quik Stop kids owe me for six slushies.'],
    sched: [[8, 'in', 'home', { what: 'Coffee upstairs' }], [9.5, 'out', 'pizza', { act: 'sweep', what: 'sweeping the front' }], [10.2, 'in', 'pizza', { what: 'making dough' }],
      [15, 'out', 'pizza', { act: 'stand', what: 'a breather before dinner rush' }], [15.4, 'in', 'pizza', { what: 'dinner rush' }],
      [22, 'loop', ['pizza', 'quik', 'green', 'pizza'], { what: 'a walk to clear my head' }], [23.2, 'in', 'home', { what: 'Bed upstairs', sleep: true }]] },
  { id: 'carl', name: 'Carl Jensen', age: 60, job: 'farmer, Sawyer Farm', home: 31, speed: 1.5, look: { shirt: 0xa8332b, pants: 0x2e4a7a, skin: 0xd9a47a, hair: 0x5a3a1a, cap: 0x2f6a3a },
    bits: ['Corn don\'t care what day it is.', 'Marge runs this farm. I just do what she says.', 'Saw a big cat in the field once. Might\'ve been you.'],
    sched: [[4.6, 'in', 'home', { what: 'Coffee in the dark' }], [5.2, 'out', 'farmEast', { act: 'sweep', what: 'hoeing the beans' }], [11.5, 'in', 'home', { what: 'Lunch with Marge' }],
      [13, 'out', 'farmEast', { act: 'sweep', what: 'more hoeing' }], [17.3, 'in', 'home', { what: 'Supper' }], [19.5, 'meet', 'home', { with: 'marge', act: 'stand', what: 'sitting out with Marge' }],
      [21, 'in', 'home', { what: 'Bed', sleep: true }]] },
  { id: 'marge', name: 'Marge Jensen', age: 58, job: 'runs Sawyer Farm', home: 31, speed: 1.6, look: { shirt: 0xe8e0c0, pants: 0x3a5a8a, skin: 0xf1c9a5, hair: 0xaaaaaa, cardigan: 0x5a7a4a },
    bits: ['Carl thinks he runs this farm. Bless him.', 'The feed store raised prices again.', 'Pie on Sundays. Come by.'],
    sched: [[5, 'in', 'home', { what: 'Breakfast for Carl' }], [6.5, 'out', 'farmEast', { act: 'sweep', what: 'chores' }], [9, 'in', 'feed', { what: 'buying feed' }],
      [10.5, 'in', 'quik', { what: 'milk and the paper' }], [11.5, 'in', 'home', { what: 'Lunch with Carl' }], [14, 'in', 'church', { what: 'the quilting circle' }],
      [16.5, 'in', 'home', { what: 'Supper' }], [19.5, 'meet', 'home', { with: 'carl', act: 'stand', what: 'sitting out with Carl' }], [21, 'in', 'home', { what: 'Bed', sleep: true }]] },
  { id: 'holloway', name: 'Ms. Holloway', age: 38, job: 'English teacher at the high school', home: 22, speed: 1.8, look: { shirt: 0x6e3c8d, pants: 0x2c3e50, skin: 0x7a4b2e, hair: 0x111111, glasses: true },
    bits: ['Tommy Reyes owes me an essay.', 'Grading papers is my cardio.', 'I jog so I can eat Sam\'s crullers guilt-free.'],
    sched: [[5.6, 'loop', 'nightEast', { jog: true, what: 'my morning run' }], [6.6, 'in', 'home', { what: 'Shower and breakfast' }],
      [7.2, 'in', 'school', { what: 'teaching' }], [16, 'in', 'clothing', { what: 'Bev\'s sale' }], [17, 'in', 'home', { what: 'Dinner' }],
      [19, 'out', 'home', { act: 'text', what: 'grading on my phone. Badly.' }], [20.5, 'in', 'home', { what: 'Grading papers' }], [22.5, 'in', 'home', { what: 'Sleep', sleep: true }]] },
  { id: 'tommy', name: 'Tommy Reyes', age: 16, job: 'junior at the high school', home: 17, speed: 1.9, look: { scale: 0.92, shirt: 0x27ae60, pants: 0x34495e, skin: 0xc68e64, hair: 0x2b1d0e, cap: 0x2e86c1 },
    bits: ['Don\'t tell my mom about tonight.', 'Ms. Holloway hates me.', 'Jess says the woods are haunted. I said cool, let\'s go.'],
    sched: [[6.8, 'in', 'home', { what: 'Five more minutes' }], [7.3, 'in', 'school', { what: 'school. Ugh.' }], [15.1, 'in', 'quik', { what: 'slushie run' }],
      [15.8, 'meet', 'park', { with: 'jess', act: 'sit', what: 'hanging with Jess at the park' }], [18, 'in', 'home', { what: 'Dinner. Homework. Supposedly.' }],
      [23.3, 'meet', 'green', { with: 'jess', act: 'stand', what: 'sneaking out to meet Jess. Shh.' }], [1.5, 'in', 'home', { what: 'Sneaking back in', sleep: true }]] },
  { id: 'jess', name: 'Jess Albright', age: 16, job: 'junior at the high school', home: 19, speed: 1.9, look: { scale: 0.9, shirt: 0x1c1c22, pants: 0x4a4a4a, skin: 0xf1c9a5, hair: 0xe03030 },
    bits: ['The woods are haunted. I\'m serious.', 'Tommy\'s okay. Don\'t tell him I said that.', 'This town is SO boring. Except you.'],
    sched: [[6.8, 'in', 'home', { what: 'Getting ready' }], [7.3, 'in', 'school', { what: 'school' }], [15.1, 'in', 'pizza', { what: 'a slice' }],
      [15.8, 'meet', 'park', { with: 'tommy', act: 'sit', what: 'hanging out with Tommy' }], [18, 'in', 'home', { what: 'Dinner' }],
      [23.3, 'meet', 'green', { with: 'tommy', act: 'stand', what: 'meeting Tommy. You didn\'t see me.' }], [1.5, 'in', 'home', { what: 'Back through the window', sleep: true }]] },
  { id: 'luis', name: 'Luis Ortega', age: 36, job: 'firefighter', home: 30, speed: 1.9, look: { shirt: 0x1e2a44, pants: 0x1e2a44, skin: 0xc68e64, hair: 0x111111 },
    bits: ['Twenty-four on, forty-eight off. Today\'s a long one.', 'If you smell smoke, it\'s probably the Donut Hole fryer.', 'We got a cat out of a tree once. It was you, wasn\'t it?'],
    sched: [[6, 'in', 'home', { what: 'Breakfast' }], [6.8, 'in', 'fireStation', { what: 'shift change' }], [9, 'out', 'fireStation', { act: 'sweep', what: 'washing the engine' }],
      [10.5, 'in', 'fireStation', { what: 'drills' }], [12, 'in', 'dollar', { what: 'lunch run for the crew' }], [13, 'in', 'fireStation', { what: 'on call' }],
      [19.2, 'in', 'home', { what: 'Dinner with the family' }], [21, 'out', 'home', { act: 'stand', what: 'quiet night on the porch' }], [22, 'in', 'home', { what: 'Sleep', sleep: true }]] },
  { id: 'abernathy', name: 'Mr. Abernathy', age: 79, job: 'retired railroad man, widower', home: 21, speed: 1.3, look: { shirt: 0x7f6a4f, pants: 0x566573, skin: 0xf1c9a5, hair: 0xeeeeee, cap: 0x4a4a4a, cardigan: 0x6a5a3a },
    bits: ['I don\'t sleep much since Edna passed.', 'Forty-one years on the Santa Fe line.', 'The sunrise from the dock. That\'s the good part.'],
    sched: [[7.5, 'in', 'home', { what: 'Sleep, finally', sleep: true }], [13, 'in', 'home', { what: 'Coffee and the obituaries' }],
      [14.5, 'out', 'park', { act: 'sit', sub: 'feed', what: 'feeding the raccoons. Don\'t tell anyone.' }], [17.5, 'in', 'home', { what: 'Soup' }],
      [21, 'in', 'home', { what: 'Lying awake' }], [0.5, 'loop', 'nightEast', { what: 'walking. Can\'t sleep.' }], [3, 'out', 'dock', { act: 'stand', what: 'waiting for the sunrise' }]] },
  { id: 'kev', name: 'Kevin Pruitt-Lee', age: 27, job: 'assistant manager at the Dollar Barn (lives at the motel)', home: 'motel', speed: 2.0, look: { shirt: 0xd06e22, pants: 0x1c2833, skin: 0xe8b894, hair: 0x5a3a1a, visor: 0xd06e22 },
    bits: ['ASSISTANT manager. There\'s a difference.', 'We have everything. For a dollar. Mostly.', 'Gym after work. Every day. Look at these arms.'],
    sched: [[6.8, 'in', 'home', { what: 'Protein shake' }], [7.6, 'in', 'dollar', { what: 'opening the store' }], [12, 'out', 'dollar', { act: 'call', what: 'on hold with corporate' }],
      [12.6, 'in', 'dollar', { what: 'stocking shelves' }], [17.5, 'loop', ['dollar', 'bank', 'postOffice', 'hospital', 'dollar'], { jog: true, what: 'a run after work' }],
      [18.5, 'in', 'home', { what: 'Dinner' }], [20.5, 'in', 'roadhouse', { what: 'trivia night at the Spur' }], [23.3, 'in', 'home', { what: 'Sleep', sleep: true }]] },
];

export function makeResidents(A) {
  const { G, P, peds, places, collide, spawnPed, removePed, life } = A;
  const S = RESIDENTS;
  const NN = NODES.length;

  // ------------------------------------------------ road graph: shoulders, routes (cached)
  const nearestNode = (x, z) => { let b = -1, bd = 1e18; for (let i = 0; i < NN; i++) { if (!ADJ[i] || !ADJ[i].length) continue; const d = (NODES[i].x - x) ** 2 + (NODES[i].z - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
  const routeCache = new Map();
  // shortest distances from node a to every node (cached per start node)
  function tree(a) {
    if (routeCache.has(a)) return routeCache.get(a);
    const dist = new Float64Array(NN).fill(Infinity), prev = new Int32Array(NN).fill(-1), done = new Uint8Array(NN), heap = [];
    const push = (n, d) => { heap.push([d, n]); let i = heap.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
    dist[a] = 0; push(a, 0);
    while (heap.length) {
      const [d, n] = pop(); if (done[n]) continue; done[n] = 1;
      for (const e of ADJ[n] || []) { const q = NODES[e.n]; if (!q) continue; const nd = d + Math.hypot(q.x - NODES[n].x, q.z - NODES[n].z); if (nd < dist[e.n]) { dist[e.n] = nd; prev[e.n] = n; push(e.n, nd); } }
    }
    if (routeCache.size > 120) routeCache.clear();
    const t = { dist, prev }; routeCache.set(a, t); return t;
  }
  // node path from near (x,z) to near (tx,tz): the end node is the one that makes road + last leg shortest
  function nodePath(x, z, tx, tz) {
    const a = nearestNode(x, z), T = tree(a);
    let b = -1, best = Infinity;
    for (let i = 0; i < NN; i++) { if (T.dist[i] === Infinity) continue; const q = NODES[i], dd = Math.hypot(q.x - tx, q.z - tz); if (dd > 70) continue; const c = T.dist[i] + dd * 1.3; if (c < best) { best = c; b = i; } }
    if (b < 0) return [];
    const out = []; for (let n = b; n !== -1; n = T.prev[n]) out.push(n);
    return out.reverse();
  }
  const edgeW = (a, b) => { for (const e of ADJ[a] || []) if (e.n === b) return e.w || 10; return 10; };
  /** Walking route (flat [x0,z0,x1,z1,...]) from (x,z) to (tx,tz) along the road shoulders. */
  function route(x, z, tx, tz) {
    const pts = [x, z];
    if (Math.hypot(tx - x, tz - z) > 45) {   // short hops: straight across, like people do
      let path = nodePath(x, z, tx, tz);
      // don't walk back to a node that's behind you (or past the target)
      const proj = (px, pz, a, b) => { const A = NODES[a], B = NODES[b], ex = B.x - A.x, ez = B.z - A.z; return ((px - A.x) * ex + (pz - A.z) * ez) / (ex * ex + ez * ez || 1); };
      if (path.length >= 2 && proj(x, z, path[0], path[1]) > 0) path = path.slice(1);
      if (path.length >= 2 && proj(tx, tz, path[path.length - 1], path[path.length - 2]) > 0) path = path.slice(0, -1);
      for (let k = 0; k < path.length; k++) {
        const n = path[k], N0 = NODES[n];
        let dx, dz, w;
        if (k < path.length - 1) { const N1 = NODES[path[k + 1]]; dx = N1.x - N0.x; dz = N1.z - N0.z; w = edgeW(n, path[k + 1]); }
        else if (k > 0) { const Nm = NODES[path[k - 1]]; dx = N0.x - Nm.x; dz = N0.z - Nm.z; w = edgeW(path[k - 1], n); }
        else { dx = tx - x; dz = tz - z; w = 10; }
        const l = Math.hypot(dx, dz) || 1, off = w / 2 + 1.3;   // keep right: on the shoulder, not in the lane
        pts.push(N0.x - dz / l * off, N0.z + dx / l * off);
      }
    }
    pts.push(tx, tz);
    let len = 0; for (let i = 2; i < pts.length; i += 2) len += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
    return { pts, len };
  }

  // ------------------------------------------------ places
  const doors = places.doors || [];
  // curb point in front of a door: where a mail carrier stops (nearest road shoulder toward the house)
  function curb(x, z) {
    let best = null, bd = 1e18;
    for (const e of EDGES) {
      const a = NODES[e.a], b = NODES[e.b]; if (!a || !b) continue;
      const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / L2, 0, 1);
      const px = a.x + ex * t, pz = a.z + ez * t, d = (x - px) ** 2 + (z - pz) ** 2;
      if (d < bd) { bd = d; const l = Math.sqrt(d) || 1; const off = (e.w || 10) / 2 + 1.3; best = [px + (x - px) / l * off, pz + (z - pz) / l * off]; }
    }
    return best || [x, z];
  }
  const LOOPS = {
    // east side houses (the mail route) and the insomniac's night walk
    mailEast: () => [15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 29, 27, 28, 30].filter((i) => doors[i]).map((i) => curb(doors[i][0], doors[i][1])),
    nightEast: () => [21, 22, 23, 24, 25, 19, 20, 18, 17, 21].filter((i) => doors[i]).map((i) => curb(doors[i][0], doors[i][1])),
  };
  function resolve(where, R) {
    if (where === 'home') return R.homeP;
    if (where && typeof where === 'object' && !Array.isArray(where) && where.door !== undefined) { const d = doors[where.door] || [0, 0]; return { x: d[0], z: d[1], name: 'a house', key: 'door' + where.door }; }
    const v = places[where];
    if (!v || !Number.isFinite(v.x)) return R.homeP;
    return { x: v.x, z: v.z, name: v.name || NICE[where] || where, key: where };
  }
  function loopPts(where) {
    if (typeof where === 'string' && LOOPS[where]) return LOOPS[where]();
    return where.map((k) => { const v = places[k]; return v ? [v.x, v.z] : null; }).filter(Boolean);
  }

  // ------------------------------------------------ build the residents
  const RS = [], byId = {};
  for (const c of CAST) {
    let homeP;
    if (typeof c.home === 'number') { const d = doors[c.home]; if (!d) continue; homeP = { x: d[0], z: d[1], name: 'home', key: 'door' + c.home }; }
    else { const v = places[c.home]; if (!v) continue; homeP = { x: v.x, z: v.z, name: 'home', key: c.home }; }
    const sched = c.sched.map(([at, kind, where, o = {}]) => ({ at, kind, where, ...o })).sort((a, b) => a.at - b.at);
    const R = { id: c.id, c, name: c.name, first: c.name.replace(/^(Pastor|Ms\.|Mr\.) /, '').split(' ')[0], homeP, sched, speed: (c.speed || 1.7) + 0.5,
      i: 0, phase: 'there', inside: true, x: homeP.x, z: homeP.z, rt: null, ri: 1, seg: 0, loop: null, li: 0, wait: 0, lead: null, ped: null,
      mem: null, met: false, actT: 0, fail: 0, stuck: 0, ghost: 0, blocked: 0, sx: 0, sz: 0, chatCd: 0, follow: 0, sayT: 0, yaw: 0 };
    for (const b of sched) b.place = b.kind === 'loop' ? null : resolve(b.where, R);
    for (const b of sched) if (b.kind === 'loop') { b.pts = loopPts(b.where); b.place = b.pts.length ? { x: b.pts[0][0], z: b.pts[0][1], name: b.what, key: 'loop' } : homeP; }
    RS.push(R); byId[R.id] = R;
  }
  // remembered: who Goobles has met, and who he knocked down
  try { const s = JSON.parse(localStorage.getItem('mg-residents') || 'null'); if (s) for (const R of RS) { if (s.met && s.met[R.id]) R.met = true; if (s.mem && s.mem[R.id]) R.mem = s.mem[R.id]; } } catch (e) { /* storage blocked */ }
  let dirty = false, saveT = 0;

  const nIdx = (R, i) => (i + 1) % R.sched.length;
  function activeIdx(R, h) { let a = R.sched.length - 1; for (let i = 0; i < R.sched.length; i++) if (R.sched[i].at <= h) a = i; return a; }
  const outdoors = (b) => b.kind !== 'in';
  const curBlock = (R) => R.sched[R.i];

  // put R where block i says, right now (boot, or the clock jumped)
  function snap(R, i) {
    const b = R.sched[i]; R.i = i; R.lead = null; R.rt = null; R.snaps = (R.snaps || 0) + 1; (R.snapAt = R.snapAt || []).push(+G.clock.toFixed(2));
    if (b.kind === 'loop') { startLoop(R, b); R.x = b.pts[0][0]; R.z = b.pts[0][1]; R.phase = 'there'; R.inside = false; }
    else { R.x = b.place.x; R.z = b.place.z; R.phase = 'there'; R.inside = b.kind === 'in'; }
    if (R.ped) { R.ped.x = R.x; R.ped.z = R.z; R.ped.mesh.position.set(R.x, 0, R.z); }
  }
  function startLoop(R, b) { R.loop = b.pts; R.li = 0; R.rt = null; R.wait = 0; }
  function depart(R, i) {
    const b = R.sched[i], wasIn = R.inside;
    R.i = i; R.phase = 'travel'; R.inside = false; R.lead = null; R.loop = null;
    const t = b.kind === 'loop' ? { x: b.pts[0][0], z: b.pts[0][1] } : b.place;
    R.rt = route(R.x, R.z, t.x, t.z); R.ri = 1;
    if (R.ped) { life.release(R.ped); R.ped.state = 'res'; if (Math.hypot(R.ped.x - P.x, R.ped.z - P.z) < 25 && Math.random() < 0.7) say(R, leaveLine(R, b), 'quiet'); }
    else if (wasIn) R.sayOnSpawn = leaveLine(R, b);
  }
  function arrive(R) {
    const b = curBlock(R); R.phase = 'there'; R.rt = null; R.actT = 0; R.fail = 0;
    if (b.kind === 'loop') { startLoop(R, b); return; }
    if (b.kind === 'in') { R.inside = true; R.x = b.place.x; R.z = b.place.z; if (R.ped) despawn(R); }
  }
  // how many game hours before block j R needs to leave from here
  function leadH(R, j) {
    if (R.lead && R.lead.j === j) return R.lead.h;
    const b = R.sched[j], t = b.kind === 'loop' ? { x: b.pts[0][0], z: b.pts[0][1] } : b.place;
    const len = route(R.x, R.z, t.x, t.z).len, h = len / PLAN / 60 + 0.05;   // one game hour = 60 real seconds
    R.lead = { j, h }; return h;
  }

  const tripH = (R, k) => { const b = R.sched[k], t = b.kind === 'loop' ? { x: b.pts[0][0], z: b.pts[0][1] } : b.place; return route(R.x, R.z, t.x, t.z).len / PLAN / 60; };
  // walking time from block k's place to block k+1's (static, cached)
  function legH(R, k) {
    R.legs = R.legs || [];
    if (R.legs[k] === undefined) {
      const a = R.sched[k], b = R.sched[nIdx(R, k)], f = a.kind === 'loop' ? { x: a.pts[0][0], z: a.pts[0][1] } : a.place, t = b.kind === 'loop' ? { x: b.pts[0][0], z: b.pts[0][1] } : b.place;
      R.legs[k] = route(f.x, f.z, t.x, t.z).len / PLAN / 60;
    }
    return R.legs[k];
  }

  // ------------------------------------------------ talking
  function say(R, text, style) { if (R.ped && text) life.speak(R.ped, text, style === 'force' ? 'force' : style); }
  const workish = (b) => b.work || /work|shift|store|shop|teach|sorting|running|cutting|pouring|making|desk|on call|drills|stocking|opening|teller|counselling|sermon|choir/.test(b.what || '');
  function leaveLine(R, nb) {
    const n = nb.place && nb.place.name !== 'home' ? nb.place.name : null;
    if (nb.sleep) return pick(['Long day. Bed.', 'Home. Bed. Now.', 'That\'s enough day for me.']);
    if (nb.kind === 'loop') return nb.jog ? 'Okay. Run time.' : 'Think I\'ll stretch my legs.';
    if (nb.kind === 'meet') return `Gotta go meet ${byId[nb.with] ? byId[nb.with].first : 'someone'}.`;
    if (workish(nb) && n) return pick([`Off to ${n}. Starts at ${fmt(nb.at)}.`, `Can't be late at ${n}.`, `Back to ${n}.`]);
    if (n) return pick([`Over to ${n}.`, `Quick stop at ${n}.`]);
    return pick(['Heading home.', 'Home time.']);
  }
  /** greeting when Goobles walks up (streetlife calls it): name the first time, then what they're doing right now */
  function greet(p) {
    const R = p.res; if (!R) return null;
    const b = curBlock(R), nb = R.sched[nIdx(R, R.i)];
    let plan;
    if (R.phase === 'travel') {
      const n = b.place && b.place.name !== 'home' ? b.place.name : null;
      plan = b.sleep ? `Heading home to bed.` : b.kind === 'loop' ? `Out for ${b.what}.` : b.kind === 'meet' ? `On my way to meet ${byId[b.with] ? byId[b.with].first : 'a friend'}.`
        : n ? `On my way to ${n}. ${b.what[0].toUpperCase() + b.what.slice(1)}${/[.!?]$/.test(b.what) ? '' : '.'}` : 'Heading home.';
    } else plan = `Just ${b.what}${/[.!?]$/.test(b.what) ? '' : '.'} Then ${nb.place && nb.place.name !== 'home' ? nb.place.name : 'home'} at ${fmt(nb.at)}.`;
    if (!R.met) { R.met = true; dirty = true; return `I'm ${R.first}, ${R.c.job}. ${plan}`; }
    return Math.random() < 0.35 ? pick(R.c.bits) : `Hi again! ${plan}`;
  }
  life.S.greetFor = greet;

  // ------------------------------------------------ bodies near Goobles
  function spawn(R) {
    const p = spawnPed({ look: R.c.look, at: { x: R.x, z: R.z }, state: 'res' });
    if (!p) return;
    p.res = R; p.speed = R.speed; p.slMem = R.mem; p.yaw = R.yaw;
    R.ped = p; R.actT = 0; R.stuck = 0; R.sx = p.x; R.sz = p.z;
    if (R.sayOnSpawn) { const t = R.sayOnSpawn; R.sayOnSpawn = null; say(R, t, 'quiet'); }
  }
  function despawn(R) {
    const p = R.ped; if (!p) return;
    if (p.sl && p.sl.mem) { R.mem = p.sl.mem; dirty = true; }
    life.release(p); p.res = null; removePed(p); R.ped = null;
  }

  // ------------------------------------------------ the clock: every 0.25 s for everyone
  let acc = 0;
  function update(dt) {
    if (!S.on) { for (const R of RS) if (R.ped) despawn(R); return; }
    acc += dt; if (acc < 0.25) return; const step = acc; acc = 0;
    const h = G.clock, gx = P.car ? P.car.x : P.x, gz = P.car ? P.car.z : P.z;
    for (const R of RS) {
      // body lost to another system (an ambulance took it, a cleanup): carry on without it
      if (R.ped && peds.indexOf(R.ped) < 0) { R.ped = null; }
      if (R.ped) { const p = R.ped; R.x = p.x; R.z = p.z; R.yaw = p.yaw; if (p.sl && p.sl.mem && p.sl.mem !== R.mem) { R.mem = p.sl.mem; dirty = true; } }
      const a = activeIdx(R, h), n = R.sched.length;
      // the clock jumped (time menu, a nap): be where the day says
      if (R.i !== a && till(h, R.sched[R.i].at) >= 4 && nIdx(R, R.i) !== a) snap(R, a);
      if (R.phase === 'there') {
        const j = nIdx(R, R.i), u = till(h, R.sched[j].at), lh = leadH(R, j);
        if (u > 23.5 || u <= lh) {
          // no time for a stop (the walk there eats the whole block): skip it and go straight on
          let k = j;
          for (let t = 0; t < n - 1; t++) {
            const k2 = nIdx(R, k); if (k2 === R.i) break;
            const arr = h + (k === j ? lh : tripH(R, k)), left = till(arr, R.sched[k2].at);
            if (left > 20 || left - legH(R, k) < 0.1) k = k2; else break;
          }
          depart(R, k);
        }
      }
      // off-screen movement (with a body the ped hook walks)
      if (!R.ped) {
        if (R.phase === 'travel' && R.rt) { if (advance(R, PLAN * step)) arrive(R); }
        else if (R.phase === 'there' && R.loop) loopStep(R, step, null);
      }
      if (R.chatCd > 0) R.chatCd -= step;
      // body or not
      const d = Math.hypot(R.x - gx, R.z - gz);
      if (!R.ped && !R.inside && d < 85 && !A.indoors()) spawn(R);
      else if (R.ped && (R.inside || d > 105)) despawn(R);
      // being followed
      if (R.ped && !P.car && d < 12 && R.phase !== 'there') { R.follow += step; if (R.follow > 45 && R.sayT <= 0) { say(R, R.follow > 150 ? pick(['Okay, this is getting weird.', 'Still there, huh?', 'You want to come to ' + (curBlock(R).place.name === 'home' ? 'my house' : curBlock(R).place.name) + ' too?']) : pick(['Are you... following me?', 'You lost, kitty?', 'I don\'t have any treats, buddy.']), null); R.sayT = 40; } }
      else if (d > 30) R.follow = 0;
      if (R.sayT > 0) R.sayT -= step;
    }
    if (dirty && (saveT += step) > 5) { saveT = 0; dirty = false; try { const met = {}, mem = {}; for (const R of RS) { if (R.met) met[R.id] = 1; if (R.mem) mem[R.id] = R.mem; } localStorage.setItem('mg-residents', JSON.stringify({ met, mem })); } catch (e) { /* storage blocked */ } }
  }
  // move R along its route by `dist` metres; true when it got to the end
  function advance(R, dist) {
    const pts = R.rt.pts;
    while (dist > 0 && R.ri * 2 < pts.length) {
      const tx = pts[R.ri * 2], tz = pts[R.ri * 2 + 1], dx = tx - R.x, dz = tz - R.z, l = Math.hypot(dx, dz);
      if (l <= dist) { R.x = tx; R.z = tz; dist -= l; R.ri++; } else { R.x += dx / l * dist; R.z += dz / l * dist; R.yaw = Math.atan2(dx, dz); dist = 0; }
    }
    return R.ri * 2 >= pts.length;
  }
  // loop walking (stroll, jog, mail route): off-screen p = null
  function loopStep(R, dt, p) {
    const b = curBlock(R);
    if (R.wait > 0) { R.wait -= dt; return; }
    if (!R.rt) { const q = R.loop[R.li]; R.rt = route(R.x, R.z, q[0], q[1]); R.ri = 1; }
    if (!p && advance(R, (b.jog ? 3 : R.speed) * dt)) { R.rt = null; R.li = (R.li + 1) % R.loop.length; if (b.pause) R.wait = b.pause; }
  }

  // ------------------------------------------------ per ped (game.js updatePed, after streetlife)
  const _v = { x: 0, z: 0 };
  function pedHook(p, dt) {
    const R = p.res; if (!R) return false;
    if (p.state === 'walk') { p.state = 'res'; p.lane = null; reroute(R, p); }   // back from fleeing / a fight / a fall
    if (p.state !== 'res') return false;
    R.x = p.x; R.z = p.z;
    const b = curBlock(R);
    let moving = 0;
    if (R.phase === 'travel' && R.rt) moving = walkRoute(R, p, dt, b.jog ? 3.1 : R.speed, () => arrive(R));
    else if (R.phase === 'there' && R.loop) {
      if (R.wait > 0) { R.wait -= dt; if (b.act) { life.act(p, b.act, R.wait); R.wait = 0; if (b.act === 'mail' && Math.random() < 0.3 && Math.hypot(p.x - P.x, p.z - P.z) < 15) say(R, pick(['Mail!', 'Afternoon!', 'Bills, bills, catalogue.']), 'quiet'); } }
      else { R.actT = 0; if (!R.rt) loopStep(R, dt, p); moving = walkRoute(R, p, dt, b.jog ? 3.1 : R.speed, () => { R.rt = null; R.li = (R.li + 1) % R.loop.length; if (b.pause) R.wait = b.pause; }); }
    } else if (R.phase === 'there' && b.kind !== 'in') {
      // outdoors: back to the spot if pushed away, otherwise do the thing
      if (Math.hypot(p.x - b.place.x, p.z - b.place.z) > 30) { reroute(R, p); return true; }
      if ((R.actT -= dt) <= 0) activity(R, p, b);
      if (p.state !== 'res') return true;
    }
    if (!p._asleep) {
      animBiped(p.mesh, p.ph, moving ? Math.min(1, moving / 2) : 0, G.time);
      const u = p.mesh.userData; if (p.sl && p.sl.look) u.head.rotation.y = p.sl.look;
    }
    p.mesh.position.set(p.x, 0, p.z); p.mesh.rotation.y = p.yaw;
    return true;
  }
  function walkRoute(R, p, dt, sp, done) {
    const pts = R.rt.pts;
    if (R.ri * 2 >= pts.length) { done(); return 0; }
    const tx = pts[R.ri * 2], tz = pts[R.ri * 2 + 1], dx = tx - p.x, dz = tz - p.z, l = Math.hypot(dx, dz), last = R.ri * 2 + 2 >= pts.length;
    if (last && l < 5) R.near = (R.near || 0) + dt; else R.near = 0;
    if (l < (last ? 1.2 : 0.6) || R.near > 1.5) { R.ri++; R.near = 0; R.blocked = 0; return sp; }   // the spot itself can be inside a prop (a gazebo, a door)
    p.yaw += angTo(p.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
    const st = Math.min(l, sp * dt);
    p.x += Math.sin(p.yaw) * st; p.z += Math.cos(p.yaw) * st;
    if (R.ghost > 0) R.ghost -= dt; else { const q = collide(p.x, p.z, p.r); p.x = q.x; p.z = q.z; }
    // stuck on a fence, a car, a hedge: step through it (yard gates, parked cars)
    if ((R.stuck += dt) > 1.5) {
      if (Math.hypot(p.x - R.sx, p.z - R.sz) < 0.5) { R.ghost = 2.5; if (last && ++R.blocked >= 2 && l < 30) { R.ri++; R.blocked = 0; } }   // a building in the way of the last few metres: in by the back door
      R.stuck = 0; R.sx = p.x; R.sz = p.z;
    }
    p.ph += dt * sp * 4.2;
    return sp;
  }
  function reroute(R, p) {
    const b = curBlock(R);
    if (R.phase === 'there' && b.kind === 'loop') { R.rt = null; return; }
    const t = b.place; R.phase = 'travel'; R.rt = route(p.x, p.z, t.x, t.z); R.ri = 1;
  }
  function activity(R, p, b) {
    R.actT = 3 + Math.random() * 3;
    const remain = Math.max(5, (till(G.clock, R.sched[nIdx(R, R.i)].at) - (R.lead ? R.lead.h : 0)) * 60);
    if (b.kind === 'meet') {
      const F = byId[b.with];
      if (F && F.ped && F.ped.state === 'res' && F.phase === 'there' && curBlock(F).with === R.id && R.chatCd <= 0 && Math.hypot(F.x - R.x, F.z - R.z) < 8) {
        R.chatCd = F.chatCd = 25 + Math.random() * 20; life.pairChat(p, F.ped); return;
      }
    }
    const act = b.act || 'stand';
    let got = null;
    if (act === 'sit') got = life.act(p, 'sit', Math.min(remain, 90), life.seatNear(b.place.x, b.place.z, 25));
    else if (act === 'window') got = life.act(p, 'window', Math.min(remain, 40));
    else got = life.act(p, act, Math.min(remain, act === 'stand' ? 25 : 40));
    if (!got && act !== 'stand') life.act(p, 'stand', 15);
    if (b.sub && p.sl) p.sl.sub = b.sub;
  }

  // start everyone where the clock says
  for (const R of RS) snap(R, activeIdx(R, G.clock));

  const api = {
    update, pedHook, list: RS, byId, route,
    /** one line per resident: where they are and what they're doing */
    who: () => RS.map((R) => { const b = curBlock(R); return { id: R.id, name: R.name, job: R.c.job, phase: R.phase, inside: R.inside, doing: b.what, at: b.place && b.place.name, x: +R.x.toFixed(1), z: +R.z.toFixed(1), body: !!R.ped, state: R.ped ? (R.ped.state === 'life' ? R.ped.sl.act : R.ped.state) : null }; }),
    sched: (id) => { const R = byId[id]; return R ? R.sched.map((b) => `${fmt(b.at)}  ${b.kind === 'in' ? 'inside at' : 'outside at'} ${b.kind === 'loop' ? 'a walk' : b.place.name}: ${b.what}`) : null; },
    find: (s) => RS.find((R) => R.name.toLowerCase().includes(String(s).toLowerCase())),
    fmt, S,
  };
  if (typeof window !== 'undefined') window.__RES = api;
  return api;
}
