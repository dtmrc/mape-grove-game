# Changelog

## 2026-12-19: casual Goobles (goobles.js)
- diet picked the new Tracebench casual Goobles (Tracebench 1.2.0 zip, goobles/casual, 2026-12-18): blue button shirt,
  khakis with thigh pockets, brown shoes, green eyes, no tail. `src/models/goobles.glb` is that file. Same 26-bone rig
  minus the tail bones and the same clips, so every pose, prop and the climb quad pose still work.
- Its parts are named Shirt/Sleeves/Pants/Shoes; goobles.js renames them Body/Arms/Legs/Feet on load so wardrobe.js
  still wraps Bev's clothes over them.
- The yard cats used to re-colour Goobles' own GLB. They now load `src/models/goobles-base.glb` (the previous unclothed
  base, unchanged), so they don't wear his shirt.
- Lookbook: `node tools/qa/qa.cjs run tools/qa/scenarios/goobles-look.cjs`.

## 2026-12-17: day music removed (music.js)
- diet: "i hate the day track. get rid of it". The day piece "Bramble Lane" and its six day-only samples are gone
  (in git history at 8797feb). The town is quiet by day; the night piece still fades in from 7:30 PM and out by 5:30 AM.
  Suite 35-music now checks the night piece and silence at noon.

## 2026-12-17: town music, day and night (music.js) (on main, test page only)
- diet: music in the town by day and by night, tracker style (small samples + note patterns, like PS1/PS2 games).
  Mood references: night = Halftribe "Anagram" (airy ambient synths), day = Upright T-Rex Music "Buzzing Bramble"
  (playful acoustic). Both pieces are original; only the mood and instrument palette follow the references.
- Day "Bramble Lane": F major, 116 bpm, ukulele strums, pizzicato bass, marimba, glockenspiel bee-buzz grace notes,
  soft flute lead, snaps, shaker, woodblock. Night "Porch Light Static": D lydian, 78 bpm, chorused pads, glass plucks
  through a delay, sub bass, a soft half-time beat with ticks, slow swell lead, air hiss. 8-bar sections add and drop
  layers; the song loops past its intro, and arp/strum patterns vary per pass.
- No audio files: 16 instrument samples are synthesized at 22 kHz at load (~0.15 s), one synthesized reverb + one delay.
  About 10-20 live voices, capped at 40. Through Sfx.audio() and its master, so mute applies.
- Day 6 AM-7 PM, night 8 PM-5 AM, short quiet crossovers by the game clock. Fades out within 60 m past the town box,
  silent indoors and in jail, off while the car radio plays (75 % in a car with the radio off), ducked in dialogs,
  the pause menu and police heat. Pause > SETTINGS > Music ON/OFF. Debug: window.__MUSIC.
- QA suite 35-music; offline renders: node tools/music/preview.cjs [secs] -> qa-out/music/{day,night}.wav.
  Radio suite: the "notes get scheduled" check now tries the next station when one sits in its between-songs gap.
## 2026-12-17: the Ghost of John quest, redone: "Never Enough" (hens.js, johnfate.js) (on main, test page only)
- diet: John should not be obsessed with Goobles. He steals chickens because he sacrifices them to keep his soul at rest
  on earth (Hell found his music too annoying, Heaven is out for obvious reasons), and it is never enough. Choices:
  A give him all your chickens, B make the lazy demons do their job, C do nothing. The boss's look and abilities depend
  on the choice.
- Kept: the coop and six hens at the RV, a hen a night, the glowing feather trail, the clues (Nana, Big Ricky, boot
  prints, 3 a.m. stakeout), the torch, the cave, the dwelling, Tuesday in the crate, the menu battle look.
- Changed: finding John is a conversation, not a fight. He explains the sacrifices and the crack by his fire (where the
  demons are supposed to come up and collect him), then the A / B / C choice. The dwelling no longer worships the cat:
  bronze hens in memoriam instead of bronze cats, paintings of the hens and the sleeping demons, Heaven's rejection
  letters and Hell's noise complaint in the chests, six new poems, the periscope watches the coop, "KEEP OUT. NO DEMONS."
- A, Freeloader John: he takes all six hens, then every ghost week (2 game days) wants more: 3 fish, $150, $400. Pay
  (he gets fatter, more HP), say no, or miss one (he hits harder). Either way he ends up in a recliner on your lawn.
  Moves: GIMME (steals cash), GUILT TRIP, BELLY BUMP, SNACK BREAK. Goobles gets SAY NO (big hit, takes the cash back).
- B, Damned John: down the crack to Hell: Intake, Sub-Basement 9. Take a number, ring Belphy awake, knock Mordo's coffee
  off his desk so he stamps the form, sit on Supervisor Gorrb's solitaire so he signs it, hand it in. Belphy and Mordo
  come up with you. John in hellfire and chains: CHAIN LASH, PEACE AND LOVE (a shield that ignoring breaks), a forty-
  minute SONG, STRUGGLE. Goobles gets WAKE THE DEMONS (they hit hard for two turns, otherwise they take five).
- C, Poltergeist John: he takes every hen that night, then wrecks a spot in town each night (Nana's porch, the Donut
  Hole, the green), then haunts the church at night. Stretched, red-eyed, a swarm of spirit hens and flying junk: FOWL
  SWARM, POLTERGEIST, WAIL (lose a turn), DRAIN. Goobles gets FREE A HEN (thins the swarm; with none left he takes more).
- Endings: the demons take him in every route and the dwelling is empty after. A: your money back + $200, Nana brings six
  new hens. B: $250, the hens come home (he never got round to most of them). C: $300 from the town, six see-through
  ghost hens in the coop. Losing a fight wakes you at the RV (or the cave mouth) to try again.
- Dropped: the first-meeting battle, the fish deal and its bucket, Free Tuesday (knots, Tuesday on your head), the
  Feather Wand, John watching the RV at night. Old parts B "Unfinished Business" and C "Ghost vs. the HOA" are retired
  behind a default-off flag (haunted.js api.oldChain); saves that earned the harmonica or the BOO summon keep them.
  Old saves that finished the fish deal or freed Tuesday start the redone story from the top.
- QA: suite 17-hens now walks part 1 and all three routes (26 checks); shots: tools/qa/scenarios/johnfate.cjs.

## 2026-12-07: crashing into buildings feels real (wallcrash.js) (on main, test page only)
- diet: "make it more realistic if i drive into a building".
- Before: walls bounced the car back at about a third of its speed and nothing else happened.
- Now the car crumples into the wall (6 % bounce at speed), wall friction scrubs a scrape, a glancing hit folds the car
  round to run along the wall, the nose crushes flat and the hood buckles (per-car dent, freed with the car),
  plaster/concrete/stud chunks and dust fly off the wall and a scuff with cracks stays on it for 5 minutes, trees drop
  bark and leaves, glass and paint flecks come off the car, a layered crash sound, shake scales with the hit, and hard
  hits hurt Goobles. Head-on above 90 km/h he goes through the windshield (diet chose this). Car-to-car hits dent too.
- Damage numbers unchanged (CRASH_K). Cost: 2 draw calls for all debris and marks. QA suite 34-wallcrash, look
  scenario tools/qa/scenarios/wallcrash-look.cjs.

## 2026-11-29: Agartha frozen over: The Long Frost (agartha.js, agartha-ice.js, agartha-deep.js, agartha-city.js)
- diet: "agartha is kind of boring. and its less icy than in the photos", "make a fun game loop for agartha and improve
  the graphics", then "agartha should be an epic adventure".
- Look: the meadow is gone. A frozen inner sea round the temple (cracked ice with a deeper crack layer, glitter), snow up
  the bowl, a wall of glacier ice and giant spires on the rim, a frozen waterfall and its frozen stream, frosted columns
  and temple with icicles, frozen giant mushrooms, frosted pines, drifting diamond dust, the far side of the inner earth
  frozen overhead, aurora, a halo round the inner sun. Shaders in agartha-ice.js (ground, crystal, sky, dust, halos).
- Skating: the sea is ice. The cat keeps his momentum, carves turns, and is faster than running (about 11 m/s sprinting).
  The paving round the temple grips as before.
- Quest "The Long Frost" ($500): the Rime Wyrm frosted the inner sun; Elder Ommu needs the three Hearts of Agartha.
  1. Frozen Sea: ring the frost bell for a Vril Rush (60 s, trails of six shards, chain them for up to x8, jump for the
     gold crown shard, a finished trail gives +3 s). 300 points wakes the Heart of the Sea.
  2. The Maelstrom (new room): the eye opens in the west ice. A frozen whirlpool, one lane three times round and 38 m
     down; the ice pulls you, the stick steers, forward pushes, back brakes, walls and stalagmites cost speed. Timed.
  3. The Crystal City (new room): dark towers and frozen citizens; turn the mirrors (E) until the Vril beam reaches the
     Heart Spire and the whole city lights up.
  4. The temple: set the Hearts and the Rime Wyrm comes up through the sea. Skate after it, jump the frost rings, run
     into the pink core in its tail three times. Five warmth; at zero the cat freezes and Ommu thaws him for another go.
     Winning relights the inner sun (warmer light, stronger aurora) for good.
- Afterwards: the bell runs the Vril Rush any time (best score, bronze/silver/gold at 400/1200/2500 with one-off bonuses,
  cash per run), and the Maelstrom keeps a best time. The seven Vril stones side quest is unchanged.
- Still code-only interiors built on first visit: nothing new is drawn or updated in town. Draw calls: sea 45 (51 with
  the Wyrm), Maelstrom 21, city 27. Page +46 KB. game.js hook: one camTurn callback (the slide camera follows the lane).
- Checks: suite 31-agartha plays the whole story; lookbook tools/qa/scenarios/agartha-look.cjs (--only hub|deep|city|phone).
  Debug: window.__AGARTHA.stage(n) jumps the story (0..6), .rushStart(), .bossStart().

## 2026-11-29: forest gate to Agartha and Hyperborea (agartha.js, hyperborea.js)
- diet: "a portal in the forest to teleport to a new land", "a way to travel to agartha", "the land should be hyperborea",
  then picked "Both: Agartha, then Hyperborea".
- A ring of carved stone with a golden swirl in a clearing west of the Hollow Woods trail (world.js GATE_SPOT -250,165).
  Walk into it: Agartha, the world inside the world (bowl that curves up, far side of the inner earth overhead, inner sun,
  stepped temple, crystal spires, giant mushrooms). Elder Ommu wants his 7 Vril stones ($150, quest log).
- The blue north gate behind Agartha's temple leads on to Hyperborea: meadow under a midnight sun, aurora over snowy peaks,
  a sea with swans, birches, a standing stone ring, a round white temple. Elder Aster wants his 7 sunstones ($150).
  Hyperborea's gate goes back to Agartha; Agartha's gate goes home to the woods.
- Both lands are code-only interiors (layer 1, built on first visit): nothing is drawn or updated in town. The outdoor
  gate is 4 draw calls, hidden past 150 m. All geometry and shaders are procedural (+~45 KB to the page).
- Walkthroughs with screenshots: tools/qa/scenarios/agartha.cjs and hyperborea.cjs. Debug window.__AGARTHA, __HYPERBOREA.

## 2026-11-28: phone driving controls (touchdrive.js)
- diet: "Need better mobile driving controls". Before: one stick did gas and steering together, so steering eased off
  the gas and fine steering at speed was hard; PAW was the handbrake, JUMP the horn.
- In a car on a touch screen the stick and JUMP/PAW/USE give way to a driving layout: STEER bottom left (put a thumb
  down anywhere and slide; the touch point is the centre, full lock at ~58 px, the centre follows past full lock),
  GAS and BRAKE pedals bottom right (BRAKE then reverses; a thumb can slide between them), DRIFT (handbrake), HORN, EXIT.
  Pause > SETTINGS > Touch steering: SLIDE (default), BUTTONS (big < >) or TILT (tilt the phone like a wheel, tap the
  steer zone to re-centre; iOS asks for motion access when you pick it).
- Layout in the touch layout block of style.css (body.driving), checked by suite 21-touchui at 10 sizes for both steering
  layouts; suite 30-touchdrive drives with synthetic touches. Keyboard and gamepad unchanged. Flag TOUCHDRIVE_ENABLED.
## 2026-11-28: More town: Hwy 9 East shops, roadhouse, motel, Hollow Ln homes, farmsteads (moretown.js)
- diet: "if we have improved performance capacity, lets add more houses and commercial buildings".
- Headroom measured first (qa perf, SwiftShader): town views 330 to 490 draws, 170k to 300k tris (Estates ~500k); the
  east side was the lightest. All new buildings are code-built from existing materials: page +17 KB, no new textures.
- Hwy 9 East, north side across from the fire station + hospital: Maple Grove Post Office (mail truck, collection boxes,
  flagpole), First Farmers Bank (columns, pediment, drive-up lane, ATM), Dollar Barn (red gambrel false front, cart corral).
  County Rd 12 x Hwy 9: The Rusty Spur roadhouse (NE, false front, neon, porch, steer-horn sign, smoker) and Juniper Motor
  Inn (SE, L-shaped, 11 rooms, office, fenced pool, VACANCY pole sign). Dry Creek Flats plow field pulled back 16 m.
- Hollow Ln east of Pine Hollow: six homes (farm, trailer, brick, cottage, two-storey, ranch), fenced like the town.
  Sawyer Farm Rd: Sawyer Farm (white farmhouse, red gambrel barn, silo, bales) and Miller Farm (yellow farmhouse, grey
  barn, two grain bins). places: postOffice, bank, dollar, roadhouse, motel, motelPool, farmEast, farmWest.
- Cost (same spots, before -> after): views that see the new areas +10 to 12% triangles (~+20k to 30k), +16 to +40
  draws; Quik Stop, school, Estates and Nana's unchanged within traffic noise. The countryside sectors merge per 45 degree
  wedge, so a sector's whole mesh draws whenever any of it is in view.
- world.js: buildMoreTown(K) runs after buildCountry with the random sequence saved (no other tree or prop moves);
  buildFences(from) fences only the new lots. Flag MORE_TOWN in moretown.js.
## 2026-11-28: mansion second storeys, more to do inside (mansionup.js)
- diet: "add second stories to the mansions" and "more interactivity with the interior of the mansions".
- Every Estates house has a staircase in the great room. Walking up it past half height fades to the floor above,
  the top step upstairs leads back down part way up the stairs. The upper floor is its own room (`<id>-up`), so only
  one floor is in memory: 45k triangles, 5.6 MB, 28 to 30 draw calls, bake 0.4 s.
- Upstairs: gallery hall around the stairwell, guest suite, home gym, spa (hot tub, sauna, massage table), laundry,
  game room (arcade machine, foosball, big TV), a teenager's room, a child's room, two baths. Gary's has Doug's room
  and Mother's room instead.
- New things to do: push small objects off tables (they fall and clatter, one instanced mesh per floor, a few
  dollars for a clean sweep), ride the robot vacuum, play the piano one note at a time, disarm the alarm at the
  keypad by the front door (looting then never trips it), wake the sleeper upstairs (carried out, one star), jump
  down the laundry chute to the kitchen, win quarters from the arcade machine, sauna and dryer heal, treadmill and
  hot tub launch the cat, and one hidden golden koi per house ($50 each, $500 for all 13).
- interiors.js: rooms may return `portals` (walk-in boxes that lead to another room at a spawn, with a height band),
  a spawn may carry `y` (arrive part way up a staircase), and each `interact` entry gets `.live`, the spot the engine
  uses, so a room can move or switch off its own hotspot.
- Not saved yet: koi, looted safes and the disarmed alarm reset when the page reloads.
- tools/qa/suites/29-mansionup.cjs.

## 2026-11-28: Best in Show, the cat show quest (on main, test page only)
- diet: "should we add a professional cat show quest? goobles is to compete against top cat talent from across the country".
- src/js/catshow.js: the Grand National Feline Classic sets up round the town-green gazebo (judges' table, entries desk,
  banner, bunting: 2 draw calls). $50 entry, 9 a.m. to 6 p.m., one show a day (own day counter). Rivals Sir Reginald
  (Persian, CT), Valentina (Sphynx, Vegas), Tex (Maine Coon, Amarillo), Mochi (Scottish Fold, Seattle) are dressed
  copies of the yard-cat model (yardcats.js `makeCatFigures`), built when a show starts and disposed after. Judges
  Pemberton, Coach Brenda, Margo Vance (makeHuman, within 60 m in show hours).
- Four menu rounds in the story panel: grooming (worn garments move each judge), agility (sprint / careful / show off),
  talent (cup off the table, sing, fish trick, fix the table, the loaf + finale), interview (3 questions). Poise works
  like HP; heckles, Tex cheers, a yard-cat girlfriend or wife cheers. Prizes $500 / $200 / $100 via addCash, trophy at
  the RV, quest "Best in Show". Optional HOA gag via window.__HOA.fine. Save key mg-catshow-v1. QA suite 27-catshow.
## 2026-11-28: Repo Man (gnome towing job) stops resetting itself
- diet: "the gnome towing quest keeps resetting itself". The golf cart had 100 hp, so a few bumps into fences, lamps
  or traffic scrapped it and the job went back to "take the cart from the lot". The car cleanup could also delete the
  job's cart once you were far from it (more than 26 cars), leaving the job pointing at nothing, and the job could
  pick a retired HOA patrol cart driving through the lot.
- jobs.js: the job's cart gets 260 hp, a full tank and `keep` (game.js cleanup skips kept cars) while the job runs;
  only parked carts at the lot are taken; a cart that vanished anyway is replaced. HUD car bar and the car wash use
  `maxHp`. Any respawn (cited, knocked out) now says which job it failed.
- diet picked the real symptom: a finished Repo Man was offered again straight away. Now it counts as done for the
  day: the quest log shows DONE ("Done for today"), Nana's marker stays off and her gnome stands on the lawn by her
  porch. From 6 AM the next game day Gary has towed it again and the job is back (Nana has a second intro for repeats).
  Saved in the jobs key (`cool`). Fish Order and Sign Language are unchanged.
- qa suite missions: nine new Repo Man checks.
## 2026-11-28: Ghost of John in denim, a real periscope view, findable poems (johnghost.js, periscope.js)
- diet: "i can't find the 6th poem in the cave dwelling", "enhance the graphics details of john ... rather than the
  white robe ... a more actual garment that he wore in prominent photos" (reference photo: denim jacket, flared jeans,
  round tinted glasses, tan harness boots), "implement the periscope view as an actual view and not a dialogue".
- src/js/johnghost.js: the ghost remodelled to the Legends rulebook. Denim trucker jacket open over a printed tee,
  flared jeans, tan harness boots, wavy centre-parted hair, sideburns, amber wire glasses, a painted face. One 256 px
  atlas with seams, stitching, pockets and buttons. 9 draw calls (was 27), 4 materials. Still see-through, self-lit and
  floating; the legs fade toward the boots. cave.js re-exports makeGhost / animGhost / ghostAlpha, so hens.js and
  haunted.js get the new model too. The portraits in the dwelling match (jacket, no beard).
- src/js/periscope.js: E on the periscope looks out of its top end, a small brass head in the grass north of the RV lot
  (it is really there, you can walk up to it). The cat leaves the room for the duration, so the view is the live world
  at the cost of standing at the RV, nothing is rendered twice. Round eyepiece overlay, look with the move keys, mouse
  or a drag, zoom with the wheel / + and - / the buttons, E or BACK returns him to where he stood, John carries on.
- Poems: all six existed, but the bronze one sat on the bust's pedestal where the bust's own prompt usually won, and the
  carved stone did not say it was a poem. Now every poem is a bigger sheet with a gold glint over it until it is read
  (one Points draw call), the bronze one has its own post beside the bust, the stone shows its lines, and each read
  names where an unread one is. Reading all six pays $60 once.
- QA: suite 15-cave reads all six poems and goes through the periscope and back; views in
  tools/qa/scenarios/john-look.cjs (--only poems|john|scope).

## 2026-11-28: the HOA war, chapter 1 "Notice to Vacate", the odd jobs board, Gary Kim (on main, test page only)
- diet: real gameplay instead of a sandbox. The HOA war is the story spine and jobs are the everyday money loop. The HOA
  villains are Tyrone and Sharique Bellamy, a married couple: Tyrone is the President (vision boards, warm smile, fines),
  Sharique chairs Architectural Review (deadpan, tape measure, leather planner). Gary stays as their underling and is
  now Gary Kim, the heavyset, near-sighted Compliance Officer (thick glasses, forms in triplicate). Design: docs/hoa-war.md.
- src/js/hoastory.js: the couple serve a Notice to Vacate at the RV. A 3 game day clock (72 real minutes) and a daily
  8 AM violation add to the fines. Neighbors sign Goobles' petition once their job is done (Nana, the Quik Stop Kids,
  Big Ricky, Rosie's Fish Order, Earl's Catch of the Day). With 3 signatures the Board Hearing sits at the HOA office,
  6 to 9 PM: a menu turn battle (SIGNATURE, POINT OF ORDER, SWAT THE GAVEL, GROOM x2). Unpaid fines let Tyrone heal the
  board, so paying at the HOA office door matters (Monte Carlo: fines paid ~97% win with 3 signatures, $300 unpaid
  ~39%). Clock out = RV booted (interior closed) until the fines are paid. Win: MOTION DENIED, eviction suspended, $250.
  HUD chip under the stars, quest log entry "Notice to Vacate". Save key mg-hoastory-v1. Debug window.__HOA.
- src/js/oddjobs.js: cork board by the RV. Pizza Run (Pizza City to a house, tip for speed, dents cost), Lawn Duty (mow
  ten tufts on an Estates lawn in 45 s, one instanced mesh), Tow Rescue (drive a ticketed car to the RV lot before the
  HOA tow, may draw an HOA star). Work rep: +10% pay per 4 shifts (max +50%); 3 in a row = $50 bonus. Save key
  mg-oddjobs-v1. Debug window.__G.oddjobs.
- QA: suite 28-hoastory (scenario tools/qa/scenarios/hoastory.cjs, also takes shots).

## 2026-11-28: drivable fire engine, ambulance and tractor; ambulance dispatch after run-overs (on main, test page only)
- diet: "make the tractor drivable with enhanced graphics? same for the fire truck and emergency medical vehicle at the
  hospital ... when we run over pedestrians, there should be some random ambulance dispatches with stretchers and emts".
  (Fire station and hospital interiors are a separate thread.)
- Models (tools/vehicles): the Tracebench VFD Engine 1 (`pumper12`) and Maple Grove EMS ambulance (`ambulance15`) are baked
  for the game (bake.cjs `GAME.service`), plus a new Greenacre 5045 utility tractor (`v-tractor.js`: open station, roll
  bar, sun canopy, front weights, lugged tyres via vkit `lugs`). Dual rear wheels export as wheel.json `duals` and the
  tractor's big rears as `rear` (the game scales the front wheel mesh), so every wheel spins on the merged wheel rig.
  Emergency lamps below the roof line flash too (`BAR_Y`). About 150-170 KB each.
- src/js/ems.js: the engine parks on the fire station apron in front of the open bay, the ambulance under the ER canopy,
  the tractor behind the farmhouse on Lake Rd. Each comes back to its spot when wrecked or left far away, out of sight.
  Taking the engine or ambulance is a star. Horn (H) in either toggles the siren and the red/white bar. Long trucks get
  a third collision circle (game.js carCircles, cars over 6.5 m).
- Ambulance dispatch: half of the walkers you run over get an ambulance (one call at a time, 25 s cool-down). It
  spawns out of sight 60-260 m away by road (Dijkstra over the road graph), drives in with the siren on, two EMTs walk a
  stretcher round the ambulance to the casualty, load them, carry them back and the ambulance leaves in traffic and is
  removed out of sight. The casualty stays down until then. EMTs and the stretcher are built once and reused.
- House-fire call-outs (firestarter.js) use the same baked engine.
- Suite `ems` (26-ems.cjs). `window.__EMS.dispatch()` calls an ambulance for the nearest walker.
## 2026-11-28: mansion, fire station and hospital interiors (roomparts.js, mansions.js, civic.js)
- diet: interiors for the Estates mansions ("what typical high end households usually have"), the fire station and
  the hospital, with a lot of detail at low cost.
- src/js/roomparts.js: shared kit for big interiors. `plan()` builds a multi-room floor plan (walls, doorways, trim),
  `makeAtlas()` packs every sign, painting and label of a building into one canvas texture, `parts()` is a furniture
  library (about 60 pieces) that writes into the merged per-material room meshes, `zoneLights()` keeps a baked light
  inside its own room.
- src/js/mansions.js: all 13 Estates houses including Gary's Beaumont. Ten spaces each (foyer, great room, chef's
  kitchen with island, dining, home theater, office, wine room, bath, walk-in closet, primary suite), four themes,
  mirrored plans, seeded per house. Fridge heals, the safe and jewelry box can be looted once.
- src/js/civic.js: fire station (apparatus bay with Engine 1, gear lockers, pole, watch office, dayroom, bunk room;
  office door and open bay both enter) and hospital (lobby, gift shop and cafe, pharmacy, exam, patient rooms,
  nurses' station, X-ray, OR, ER; main entrance and ER doors; reception heals for $20).
- Cost: 40k to 92k triangles, 5 to 11 MB, 26 to 38 draw calls per building, light baked into vertex colours (0.3 to
  0.9 s once). interiors.js: rooms marked `unload` are freed when a third one is entered, `pack` stores normals and
  colours in 16 bits, the cat is lit by the nearest pool lights, door entries may land at `inside`.
- tools/qa/scenarios/bigroom.cjs: top-down and eye-level shots plus triangle, memory and draw call counts for a room.
## 2026-11-28: looser fast cornering, more steering, car dash (speedometer + radio buttons)
- diet: "less tire friction when turning at high speed", "turn more", a radio on/off and volume button, a speedometer.
- carphys.js (player car): sideways tyre grip fades between 12 and 28 m/s (front loses up to 22%, rear 34%), so fast
  turns slide and the tail steps out instead of sticking; low-speed handling is unchanged. More steering: lock 0.8 ->
  0.9 rad, lock shrinks less with speed (steerFall 650 -> 1100), front grip 1.12 -> 1.25, steering assist holds 0.24 rad
  of front slip (was 0.17). Sedan full lock for 1.5 s: heading change 92 -> 103 deg at 8 m/s, 51 -> 60 at 20 m/s; at
  26 m/s the car slides 23 deg and still recovers from a 28 m/s lane change.
- src/js/dash.js: while driving, a speedometer (MPH) and radio buttons ON/OFF, -, +, RADIO (next station). Desktop:
  bottom right, clickable; keys R station, Shift+R on/off, - / + volume (0-10, saved in localStorage `mg-radio`).
  Touch: in the touch layout block of style.css (portrait: right-edge column above GUN; landscape: a row under the
  minimap, the harmonica button moved beside BOO). Suite touchui checks `#dash` instead of the old RADIO tag.

## 2026-11-28: stutter log on the device, interiors warm up behind the door fade
- diet: stutter on the phone, also inside Hank's shop; "optimise all building interiors".
- src/js/hitchlog.js: Settings > Show FPS now also lists each long frame: its length, the game's own JS time in it,
  and what was uploaded or created (texture megapixels, vertex kB, shaders, people / cars spawned, house atlas swaps,
  room entries, render height changes). Headless software GL cannot show phone stutter, this can.
- Interiors are built on first entry and were uploaded piece by piece as the camera first turned to each thing (150
  to 350 vertex buffers and 20 to 30 textures per room). prewarm.js `warm(group)`, called from the interiors `enter`
  event, switches frustum culling off for two frames so the whole room goes up in the frame behind the door fade.
  Looking around a room afterwards uploads nothing (measured in all 13 rooms).
- The indoor floor plan (minimap canvas) was redrawn every frame, the second largest indoor cost after three's
  render; it now redraws only when the cat moves or turns. The terrain lift is skipped indoors (`TER.indoors`).
- Rooms were already one mesh per material (32 to 108 draw calls) with baked light, so nothing was merged further.

## 2026-11-27: house atlas swap fixed, world chunk vertex arrays freed
- Bug in the performance pass (it was live for a few hours): the full house atlas was swapped in by changing
  `texture.source`. three.js keeps one fixed-size GPU texture per Texture, so the 2048 upload into the 1024 texture
  failed (GL_INVALID_OPERATION) and Estates houses stayed half resolution up close, with a wasted 16 MB decode on
  every approach. Now the half atlas stays loaded for good and the full one is its own Texture; the house materials'
  `map` is switched (world.js registers them with `houseMat`). The full atlas is uploaded from an ImageBitmap made off
  the main thread (`MODE.bitmap`), and going back to half costs nothing. Suite `housetex` now watches texStorage2D for
  the 2048 upload and for GL errors (it fails on the old code).
- src/js/vfree.js (diet: "lets get the vertex freed"): the merged world chunks drop their vertex arrays right after
  upload, 54 MB in 485 arrays. Nothing reads them again (terrain lift and editor moves are done in the shader).
  The cost: three can no longer rebuild those buffers after a lost WebGL context, so a lost context now saves the
  game and reloads the page when the context comes back (before, it carried on in place). `?vfree=0` keeps the arrays.
  Suite `vfree`. Not freed: ground meshes (the terrain editor rewrites them), figures, cars, props.

## 2026-11-27: Goob's truck baked like the other cars (on main, test page only)
- diet asked to re-bake the truck. tools/vehicles/bake.cjs now bakes `goobtruck` (class `goob`, own livery) into
  src/models/vehicles/goobtruck.glb: one texture atlas, 33 draw calls -> 4, 373 KB instead of 1.36 MB of GLBs.
  For this one vehicle the near level is not simplified and textures are saved at full webp quality (at the usual 0.9
  the hood went blotchy and the headlights soft in close-up shots). Handling, lamps and size stay the hand-tuned
  CAR_TYPES.goobtruck numbers (vehicles.js). The old body/wheel GLBs stay for `?cars=old` and the decoder fallback.

## 2026-11-27: performance pass, same picture for less work (on main, test page only)
- diet: collision that scales to more objects, better data structures where it pays, smaller house textures, preload
  behind the title screen, slower minimap redraw, and "simplify without reducing graphical appearance".
- src/js/dyngrid.js: cars and pedestrians sit in an 8 m hash grid, refilled per update phase. Every dynamic pair loop
  (car x car, car x ped, cat x car, cat x ped, punches, explosions, traffic spacing, police) asks the grid, and results
  come back in list order so behaviour is identical. Suite `dyngrid`: candidates per car stay near 4 from 25 to 196 cars.
- src/js/scenecull.js: the scene stops walking matrices of hidden top-level objects; cars and people beyond the far
  plane leave the scene graph until they come back.
- world.js: distToPath uses a per-path segment grid, estate lot fitting prefilters; same world hash as before.
- src/js/houses.js: house atlases start as half-size copies (`*.half.webp`, tools/house-atlas-half.py) and the full
  atlas is swapped in within 85 m, back to half beyond 110 m. Decoded images are released after upload. Suite `housetex`.
- src/js/prewarm.js: shaders compile and textures upload behind the title screen under a per-frame budget.
- Minimap redraws at 10 Hz (20 Hz while the camera turns).
- src/js/rigmerge.js: a figure built from rigid pieces on pivots becomes a few rigidly skinned meshes (one pivot per
  vertex, colour folded into vertex colours). Walker 17 draws -> 5, raccoon 13 -> 5, shadow man 27 -> 2, car wheels
  4 -> 1 (a car is 4 draws). `staticMerge` for props that do not move (firepit 26 -> a few). Suite `rigmerge` builds each
  both ways (`window.__RIG.on`) and compares the frames pixel by pixel: 0 to 3 pixels differ.
- Geometry memory: merged figures share one copy of each surface class whatever they wear (24 MB -> 12 MB of buffers
  with 31 people out), colours and normals are 16-bit. src/js/geopack.js packs the merged world chunks the same way
  (10.6 MB less, in memory and on the GPU; largest pixel change in five comparison shots is 1/255).
- Cars: merged wheels follow the spin pivots, the emptied wheel LOD nodes are removed (31 updating nodes per car -> 14;
  cars were half of all per-frame matrix updates).
- Not done on purpose: freeing vertex arrays after upload (the game recovers from a lost WebGL context today, checked
  with WEBGL_lose_context, and would not without the arrays), baking the estate layout and woods relief at build time
  (world build is 2.9 s -> 1.9 s after the search fixes, the two together are now about 0.3 s, and a bake has to be
  re-run by every thread that touches the map), matrixAutoUpdate=false on static props (about 250 nodes, under 0.1 ms),
  tree wind (new GPU detail, trees do not move today).
- Left alone: world chunks, trees, poles, signs, fences (already one draw per material per chunk, breakables stay
  separate), otters and hens (already instanced), cave (62 draws in total), Goob's truck (20 body parts with 20
  different textures, needs a re-baked atlas in Tracebench), shop sign planes (one texture each).

## 2026-11-27: the Hollow Deep becomes a branching cave (on main, test page only)
- diet: "more cave detail and ground foliage, mist or smoke, ground water pools, spookier dwelling" and "right now it's
  more of a mining tunnel rather than an organic cave with multiple forks and other ways to get lost".
- src/js/cavegen.js: the tunnel is generated from a 2D distance field (passage splines + chamber blobs + rock noise,
  columns cut out). One main route to the rope pit, two loops, five dead ends, eleven chambers. Floor, walls and roof
  are one skin on a 0.7 m grid, cut into 14 m tiles that hide beyond 24 m. Collision and the camera probe use the same
  field (new `collide` / `solid` room hooks in interiors.js). Dressing per tile: boulders, stalagmites and stalactites,
  moss, ferns, glowing and plain mushrooms, crystal gardens with baked light, roots near the mouth, John's signs.
- Cues for the way down: ghost-blue wisps drift along the main route, the feather trail follows it, signs at the forks.
- src/js/cavefx.js: ground mist (one flat layer, noise in the shader), water pools (drip rings, paw ripples, torch glint),
  one billboard batch per room for wisps, candle flames, eyes that shut when the cat comes close, falling drips, smoke.
- src/js/cavedress.js: the dwelling (mist, pools under a moonlit shaft, candle shrines, cobwebs, embers, eyes in the
  corners, colder fog) and the cave mouth (ferns, moss, mushrooms, roots over the opening, puddle, mist, undergrowth and
  a feather trail along the approach from the trail). Quiet drip and hum sounds underground.
- Cost: cave 28k -> 9k triangles in view, frame time unchanged in `qa perf room:cave room:cavelair`.
  Views: `node tools/qa/qa.cjs run tools/qa/scenarios/cave-look.cjs`.

## Unreleased (2026-11-09): grey mannequin base (NOT published)
- diet: "make a new model: take the chest and hips out, genderless, grey, unclothed; use the boxy arms/legs/body principles"
  from a Legends reference picture. npcgen.js exports buildMannequin({height, color, name}): chamfered-box torso tapering
  to the waist into a pelvis block (no chest, no hip flare), square neck post, the D head left blank, square upper arms
  and forearms, thick mitten hands with a thumb wedge, square thighs/shins with a knee ring and a calf, oversized block
  feet with a sloped toe. 488 tris, one flat grey texel, baked tones, same 24-bone skeleton and clips as buildNPC.
  Renders npc/mannequin-idle.png, mannequin-wire.png (T-pose), mannequin-walk.png; npc/mannequin.glb.
- 04:36Z pass (diet's markup): shoulders raised and squared (torso rings at 1.37/1.415 m) with round-ish 8-sided shoulder
  caps over each arm joint; back of the skull curves in to the neck (chin rings pulled forward); thighs thinned (half
  width 0.054 at the top, legX 0.084) so their outer edge lines up with the pelvis block. 632 tris.
- 04:50Z pass: upper arm is ONE loft from inside the shoulder through a round-ish chamfered cap to a near-square arm
  (loft rings may now carry their own outline, rg.pts), forearm 8-sided to match; shoulders broader (armX 0.205, torso
  shoulder rings 0.2/0.19) so the cap tucks under the shoulder corner; pelvis stays a block down to 0.80 m and the thighs
  start inside it, so no seams show at the hips. 680 tris.

## Tracebench fix (2026-11-09, NOT published)
- diet: "I try selecting a point and it selects one that's in another direction". Cause: edit mode built its three-mesh-bvh
  tree with the default options, which REORDERS the triangle index, but click() maps hit.faceIndex through triFace[] in the
  original order, so every click landed on an unrelated face (old build: 0 of 271 points, 0 of 161 faces right on the
  mannequin). Fix in src/editMode.ts: computeBoundsTree({ indirect: true }); points and edges are now also picked where they
  are drawn on screen (nearest visible point within 14 px / edge within 10 px), box select shares the same helper.
  After: 271/271 points, 159/161 faces, 12/12 real mouse clicks. Tests: scripts/qa/pick-test.cjs, real-click.cjs.
  Tracebench.html rebuilt (old copy Tracebench.before-pick-fix.html); tsc clean, vitest 50/50.

## Unreleased (2026-11-09): average male head + fists (NOT published, diet reviews first)
- diet: "new hands and head for male" with a Legends fist reference and a D-profile head sketch. npcgen.js: head is now a
  5-ring loft on a D outline (flat face plane from the jaw ring to the brow ring, rounded chin, crown and back); the face
  quad covers only the flat part; the hair cap follows the new crown. Hands are closed fists (8-sided block along the arm,
  bigger at the knuckles, finger gaps / knuckle ridge / thumb / wrist crease painted on a 40x16 patch). Loft uvs now stay
  half a texel inside their atlas region (nearest filtering grabbed the neighbour on exact edges) and the jeans pockets
  were drawn below the leg region (they bled into whatever sat under it). Renders: npc/average-male-head-v2.png,
  average-male-fist.png, average-male-v2.png, hair-v2.png. dist/npc-creator.html rebuilt locally, creator artifact NOT republished.

## Unreleased (2026-11-09): Goobles' paws (artifact v61)
- diet: "make his hands thin. 4-fingered. still paw-like". The mitten hands of the Tracebench Goobles base were replaced by
  thin paws: a wedge palm from the forearm to a flat hand, four short blunt fingers (middle two longer, outer ones splayed),
  small dewclaw-thumb on the front edge; finger gaps use the shaded fur texel. Fur part 368 -> 480 tris, same 28 bones and
  clips. Done by tools/tracebench/scripts/goobles-paws.cjs on both the GLB and the .tracebench.json (originals kept in
  models/goobles-base/before-paws). src/models/goobles.glb replaced; game rebuilt, smoke + core + content tests green.
  Renders: npc/goobles-paws.png, npc/goobles-paws-wire.png. Tunic and suit Goobles still have mittens (same script applies).

## Unreleased (2026-11-08): NPC Creator
- New src/js/npcgen.js (art thread): parametric townspeople in the Tracebench/Legends look. One skinned mesh (~480-590 tris),
  one painted 256x256 atlas, baked front+top light in the vertex colours, unlit material, standard Tracebench skeleton
  (hips..head_end, shoulder/arm/forearm/hand _L/_R, thigh/shin/foot/toe _L/_R) and the worker's Idle/Walk/Run/Jump/Wave clips
  retargeted (src/js/npc-clips.js). Recipe: sex, build (average/built[male]/skinny/fat), face shape, nose, skin, hair style +
  colour, facial hair, shirt/pants/jacket style + colour, shoes, height. buildNPC(recipe) -> {root, clips, play, update}.
- New creator page tools/npc-creator (build: node tools/npc-creator/build.mjs -> dist/npc-creator.html, its own artifact):
  presets, chips/swatches, live turntable with the clips, random, library saved in the artifact db (collection npcs),
  Download GLB (downloads capability), copy/import recipe JSON. Review sheets in /mnt/project-files/cat-3d/npc/.
- 14:xx body rebuilt on the worker's construction (straight prisms: octagon head/torso, hex arms, box legs/hands/boots, prism
  nose), measured from Worker.tracebench.json; see docs/npc-design-principles.md. Average male reviewed next to the worker.
- Not yet in the game: spawnPed still uses makeHuman. Next step is a loader that builds saved recipes into peds.

## Unreleased (2026-11-08): Tracebench travel trailer

- diet asked to redesign the RV from a photo of a white tandem-axle travel trailer, built with Tracebench. New model at
  `tools/tracebench/models/rv` (RV.glb + RV.tracebench.json, built by `tools/tracebench/scripts/rv-build.cjs`), embedded as
  `src/models/rv.glb`. `makeRV()` in models.js now loads it (lit Lambert materials over the baked texture, nearest filtering) so
  day/night still works. Same 2.5 x 8.5 m footprint and the entry door is still at local (+1.27, -1.8) facing +X; the old side
  window is now painted at local z 1.0-2.0, y 1.95-2.6, the cabover and its windscreen are gone (hitch end is toward -Z),
  slide-out on the -X side, awning rolled.
- v56: the trailer body had been extruded half a width off centre (door and wheels floating); fixed. The save marker by the RV
  moved from places.rv.x + 1.4 to + 3.2 so it sits clear of the rear bumper (game.js line with `saveMark`).
- v57: diet asked for the trailer turned so the hitch faces the dirt road. world.js rotation is now -PI/2 + 0.1 (hitch east,
  door side facing +z across the lot). interiors.js E.rv door/window entries updated to the new world positions (door
  r.x-0.88, r.z+0.58 facing +z; window r.x-1.18, r.z+0.9). Save marker now at places.rv.x - 3.2, z + 4.5.
- v58: RV interior rebuilt from diet's floor plan (rooms.js buildRV, art thread with the engine thread's blessing pending).
  Room is now 8.2 x 3.0 m, long along x, door at x 1.3 on the +z wall. Facing in: queen bedroom to the right behind a
  partition (bed = 'Sleep (save)'), stove counter left of the door, corner sink right of it, fridge + TV cabinet, sofa and
  recliner on the slide side with the coffee table (bills), bathroom (tub, toilet, vanity) on the entrance side left of
  the living area with a corridor to the bunk room at the far end ('Nap on the bunk (save)', id 'nap'). Kibble bowls in
  front of the fridge. Same room contract (cols, spawn, exit, lights, interact, update).
- v59: RV kitchen rearranged per diet's markup: recliner removed, TV cabinet removed, fridge moved to the bathroom wall
  (x -1.2), a smaller two-burner stove counter beside it (x -0.5), the sink counter now directly left of the door
  (x 0.375, corner nook gone). Kibble bowls and fridge note follow the fridge; the room no longer needs an update().
- v60: hard hat shelf above the RV door removed (diet: "weird bell thing").

## Unreleased (2026-11-08): Goobles meows

- diet asked for meow sounds when Goobles puts effort into a jump, hops onto raised platforms, or swims. New `src/js/meows.js` (+ `tools/meows-hooks.mjs`) watches the player state, so the movement code is untouched; `Sfx.meow(kind, pitch, delay)` in sfx.js synthesizes them (sawtooth through two gliding formants, vibrato or a rolled "rrr", breath noise).
- Jump 'hup', double jump 'mew', triple jump 'yowl'; stepping up or landing on something higher 'mrrp'; falling in water splash + 'hiss', a grumble every 4-8 s while swimming, 'pff' climbing out. Preview: `goobles-meows.m4a`.

## Unreleased (2026-11-08): house fires

- diet asked to start a fire inside a house after gathering materials and tools. New `src/js/firestarter.js` (+ `tools/firestarter-hooks.mjs`).
- Fire kit = something to light it + tinder + accelerant. Lighter (Earl, $8, reusable) or Book of Matches (Rosie's menu, $1, 3 strikes);
  Old Newspapers (by the Donut Hole), Dry Kindling (the ruined cabin in Hollow Woods), Oily Rags (Feed & Seed); Lighter Fluid
  (Quik Stop menu, $5) or a Gas Can (by the farm water tower, spreads faster). Outdoor pickups glow with a little flame and come
  back 2 minutes after you use them. A FIRE KIT line under the belly meter shows what you have.
- Inside the Quik Stop, Rosie's Diner, the Donut Hole, Chapel Hill Church or Nana's house: E "Start a fire" -> pile, splash, light (FWOOSH). Not
  in the RV or the jail. Flames spread across the room over ~30 s, smoke fills it (screen haze, fog, orange light), standing in
  it or in the flames costs HP.
- After 14 s it breaks out: windows blow, flames out of every opening and the roof, smoke column, orange light over the block,
  bystanders run. If anyone sees the cat near it: ARSON!, 3+ stars (PD). The Maple Grove VFD truck rolls up the nearest road,
  the crew and the deck gun hose it down, then it smoulders and stays CONDEMNED (doors shut) for a few minutes and gets rebuilt
  once you are away.
- interiors.js gained small extension points: `addUse`, `addPrompt`, `close` / `isClosed`, an 'env' event after the indoor
  lights are set, and `INT.room`.
- New test `tools/test-fire.cjs` (18 checks).

## Unreleased (2026-11-08): your own map marker

- Click or tap the Tab town map (or tap the minimap to open it) to drop a violet marker; click it again or press C / Delete to remove it, click elsewhere to move it. The map draws a dashed line from you to it.
- The marker gets a violet light beam and pulsing ring in the world, a star HUD pointer with the distance (edge arrow when off-screen), and an "M" pin on the minimap. It clears itself when you arrive, and is kept across reloads (localStorage `maple-grove-offleash-mark`, cleared by NEW GAME).
- `updateWaypoint()` now drives two pointers (mission `G.check` and `G.mark`); interiors-hooks matches the new hide flag.

## v1.2.0 (2026-11-08): Tracebench Goobles

- The playable cat is now diet's Tracebench Goobles base (all-white unclothed cat, yellow eyes), loaded from `src/models/goobles.glb` (copy of `tools/tracebench/models/goobles-base/Goobles-base.glb`, embedded by esbuild's binary loader). Skinned, 28 bones, unlit baked-light textures with crisp pixels, scaled to 0.88 (about 0.98 m) to fit the cars and doors.
- Clips: Idle when standing, Walk when slow, Run at normal and sprint speed (sped up to match), Jump held mid-air, Walk while swimming, Wave when he talks to someone.
- `src/js/goobles.js` keeps the old rig contract (userData body/torso/head/arms/legs): poses other systems write (punch, cuffs, gun aim, fishing, eating, flips, knocked down) override the clip on the matching bone, and props go to sockets on the hand, head and hips, so the coonskin cap, paw gun, cuffs, fishing rod and Bart line up.
- Textures dim with the sky light at night. The old procedural cat is still in models.js: open the game with `?goobles=old` (or localStorage `mg.goobles` = `old`) to use it. Git tag `goobles-procedural` is the last commit before the swap.

## v1.1.1 (2026-11-07): road clutter fixes

- A Pine Hollow oak grew in the middle of the north-south road east of Pine Ct; moved it onto the verge.
- Signs and props that sat on asphalt after the roads were widened now get nudged off the road: the Fresh Eggs sign, the Welcome to Maple Grove sign, the Estates guard booth and the fire hydrants. Utility poles that landed on a crossing road and hedge pieces that poked onto the asphalt are skipped.
- `tree()` and `deadTree()` refuse to spawn on any graph road, and a new `offRoad()` helper in world.js nudges hand-placed props clear, so future placements can't regress.

## v1.1.0 (2026-11-07): gap-analysis improvement pass

Built from `docs/improvement-plan.md`. Baseline `v1.0.0` = artifact v42.

### Performance
| Metric (start of game, RV, 21:30, headless) | v1.0.0 | v1.1.0 |
|---|---|---|
| Visible drawables | 1653 | 687 |
| Unique geometries | 1344 | 184 |
| Unique materials | 284 | ~216 |
| JS heap after boot | 82 MB | 73 MB |

- Cars: one merged body geometry per type, shared wheel/glass/lamp/chrome materials, per-car paint clone disposed on removal (P1).
- Peds and raccoons: merged rig parts with cached geometry (7 drawables per human instead of ~25); walkers capped at 22 and despawned beyond 90 m; abandoned cars despawned beyond 110 m when more than 26 exist (P2).
- Particles and car light halos: two instanced billboard meshes instead of up to 120 meshes plus 4 sprites per car (P4).
- Pickup and marker geometries shared; officer textures cached; officer, HP bar, tracer, plane, contrail and waypoint shaders pre-compiled at startup so nothing stalls mid-chase (P3, P5, P17).
- Sky dome drawn after the town, so the fbm sky shader only runs on uncovered pixels (P7). Point-light pool 5 on touch, anisotropy 1 on touch (P8, P9).
- HUD writes only on change through `dom.js`; minimap layer redrawn at 20 Hz; police line of sight staggered over 3 frames and `cruisers()` cached per update; hot-loop array allocations removed (`carCircles`, `collide`, `updateCars`, siren distance); terrain lift skips invisible objects; rigid car parts no longer recompute matrices; weather code idles when off (P10-P15).
- Breakables toggle one collider instead of rebuilding them all (P18).

Verified with `tools/smoke.cjs` (0 page errors) and screenshots at the RV and Main St, day and night.

### Bugs fixed
- B1 HOA arrest at 3 stars never charged the fine and the evidence bag refunded it. HOA citations are now fine-only.
- B2 Saves happened before fines and knock-out penalties were deducted.
- B3 Respawn now aborts fishing and ends a jail visit; no knock-out while jailed.
- B4 Any arrest strips the pistol.
- B5 Officers no longer flip between engage and return every frame beyond 30 m.
- B6 HOA patrols retire into traffic at 0 stars instead of lingering.
- B7 M mutes police audio too.
- B8 Old Boot can be tossed from the bag. B9 Pelts are saved.
- B10 Race gives a 6 s grace to get back in the car. B11 Ricky's waypoint points at the nearest bag.
- B13 Nana's wagon returns to her drive at mission start. B14 Dropped cash expires; dead pickups are removed.
- B18 `P.lock` initialised. B20 Explosions damage through the bump invulnerability. B23 Tab no longer moves browser focus.
- B24 Earl is a real NPC ped.
- Car wash repair had two implementations after the merge; the shops.js one (E in the bay) is the only one now.

Verified by `tools/test-core.cjs` (16 checks) and `tools/test-content.cjs` (36 checks).

### Mechanics completed
- M1 One pursuit: stars 1-2 HOA carts with line of sight and fine-only citation; stars 3+ Maple Grove PD only, the only route to jail; a single `seenT` writer; Gary's mission stays HOA-only.
- M2 Save v2: position, yaw, clock, hp, pistol, jailbreaks; autosave every minute and on leaving a car; NEW GAME clears every game key (not the saved world or device settings).
- M3 Cash sinks: Quik Stop counter (tuna, slurpee, jerky, scratchers), Rosie's Diner (tuna melt, pie, coffee), Suds N Paws repair $30 and respray $20.
- M4 Car wash repair works at 0 stars. M5 Hiding indoors for 20 s loses the heat.
- M6 Story missions replayable for half pay with a race best time; side jobs Fish Order, Repo Man, Sign Language; post-game beat (THE RV STAYS, 24 h HOA truce, FOR SALE sign on Gary's lawn).
- M7 Belly meter fed by the RV kibble bowl, Nana's casserole, the diner and the Quik Stop.
- M8 Pause menu with controls help and settings, full town map, gamepad support, PAUSE and MAP touch buttons.
- M9 Weather can be switched on in Settings (persisted). B22 Dev tools hidden by default, toggle in Settings.

### Not in this pass (see the plan)
World chunking for frustum culling (P6), texture caching off the main thread (P16), RV upgrades, more missions, gamepad triggers and haptics.
