#include "yard.h"
#include "mission.h"
#include "../cars/cars.h"
#include "../farm/extra.h"
#include "../farm/farm.h"
#include "../fx/fx.h"
#include "../game/events.h"
#include "../guns/guns.h"
#include "../matter/matter.h"
#include "../land/land.h"
#include "../mind/mind.h"
#include "../player/player.h"
#include "../robots/robots.h"
#include "../render/draw.h"
#include "../snd/snd.h"
#include "../tales/tales.h"
#include "../ui/ui.h"
#include <bit>
#include <cstring>
#include <string_view>
namespace yard {
namespace {
struct Find { const char* id; const char* verb; f32 seconds; const char* got; /* one line on the screen and in the notebook */ };
// what lies there and matters. What each one does stands in take()
constexpr Find FIND[] = {
    {"silokey", "Take the key", 1, "A brass key on a chip of silo tin. The lid in the floor of the grain silo."},
    {"coldkey_spare", "Take the key", 1, "Spare key, tag: COLD, BACK DOOR AND FLOOR. Somebody was afraid of being shut in."},
    {"guardcard", "Take the card", 1, "A store card on a lanyard. Motor pool, west end."},
    {"wardenkey", "Take the key", 1.5f, "A round key, taped under the shelf where the officer thinks nobody looks. It lifts the shutter before the drive."},
    {"truckkey", "Take the keys", 1, "Truck keys, and a small one for the strongbox in the gate container."},
    {"tankbag", "Look into the bag", 1.5f, "A lunch bag at ten metres: a hand lamp, a sandwich from another year, and the best view of the road there is."},
    {"aid_tent", "Take dressings", 1.5f, "Clean dressings, real ones, still in their paper. Four of them."},
    {"sleepers", "Take the chart", 2, "The sleep chart of the tent. It says when each of them has the night shift, and when they nod off. You know their rounds a little better now."},
    {"millcash", "Lift the drawer", 2, "Under the drawer of the saw table: a pair of good pliers and a coil of cord. Nobody has sawn here since the spring."},
    {"millpass", "Dig in the sawdust", 2.5f, "Somebody buried a tobacco tin in the sawdust: reflecting strips, and a note: FOR THE NIGHT I LEAVE."},
    {"icebox", "Open the crate", 2, "Smoked venison between two blocks of ice, wrapped in a newspaper from 2029. It smells right."},
    {"gravetin", "Look under the bucket", 1.5f, "Under the bucket on the small grave: a dog whistle and a handful of rounds. Keller's grandson hid things here, and never stopped."},
    {"battery", "Take the cells", 1.5f, "Fresh cells out of the charger, still warm."},
    {"fuse_box", "Take the fuses", 1, "Two big fuses, wrong size for everything here except the drone racks. That is the interesting part."},
    {"dronecards", "Pull the cards", 3, "The memory cards of the small drones. Until somebody notices, they fly without a picture of you."},
    {"master1", "Copy the code", 2, "Half of a stop code, pencilled inside the switch box: 7 - 1 - 1 - _ - _ - _"},
    {"master2", "Read the box", 1.5f, "The red box in the workshop stops every machine that walks. It wants six digits."},
    {"hangar_stash", "Search the bed", 2, "Under the bedroll in the loft: dressings, and rounds in a sock."},
    {"silo_card", "Take the strips", 1, "Reflecting strips, a roll of them. They show machines a wall where there is none."},
    {"marksman", "Take the rounds", 1.5f, "A box of rounds from the tower, half full. He counted them, twice."},
    {"plates", "Take the rig", 3, "A chest rig off the shelf, someone else's name inked out."},
    {"hoses", "Take the pliers", 1, "Long pliers, red grips. Fence, cable, guy wire."},
    {"dogwhistle", "Take the whistle", 1, "A dog whistle. The machines have the ears for it too."},
    {"scrambler", "Take the box", 1.5f, "A box that makes noise on their channel. The bench label says: DO NOT TEST INDOORS."},
    {"codebook", "Read the codes", 3, "The radio code book, this week's page. Now you know what the word is, and the other half of the stop code: 4 - 0 - 9."},
    {"campmap", "Copy the map", 3, "The table map: every post, every round, and pencil crosses where they lost sight of things."},
    {"chapelsafe", "Try the drawer", 4, "In the bottom drawer: cells, a small speaker that whispers, and a list of who gets paid to say nothing."},
    {"orderdesk", "Sit at the desk", 1.5f, "The desk that gives the orders. Without the word nobody listens."},
    {"belfry_box", "Open the box", 3, "An old hunting rifle in oilcloth, laid up here by somebody who meant to come back for it."},
    {"pillow_pistol", "Look under it", 1, "A pistol under the pillow. He sleeps badly, then."},
    {"aid_bunk", "Take dressings", 1.5f, "The good dressings, from the mess cupboard."},
    {"washkey", "Take the jacket", 3, "One of their jackets, from an open locker. It smells of somebody's soap."},
    {"kennelremote", "Take the remote", 1, "The kennel remote. One button. The dogs lie down for it."},
    {"meat", "Take the meat", 1, "Dried meat, a whole bag. For real dogs. There are none left."},
    {"greenstash", "Feel under it", 2, "Behind the crate under the last bench: a listening stone and a tag that pretends to be a man."},
    {"herbs", "Pick some", 1.5f, "Apples from the windowsill of the greenhouse, a sackful. Deer like them more than people do."},
    {"gatebox", "Try the box", 1, "Plates, in a strongbox, never issued. The list says they were."},
    {"junkradio", "Take the phone", 2, "A wire telephone out of a dead truck. It needs no air to talk."},
    {"junkstash", "Look in the cab", 2, "Behind the seat: a fuel can and a roll of cord."},
    {"ductbag", "Open the bag", 1.5f, "Somebody crawled in here before you and left his bag: foil, cells, half a sandwich from August."},
    {"hayloft", "Feel in the hay", 2, "Under the hay: a coil of cord, a lamp, and the dent where somebody slept for a week."},
    {"keller_tin", "Open the tin", 2, "The Kellers' button tin. Under the buttons: cells for the lamp, and forty dollars you leave where they are."},
    {"shed_shelf", "Take the foil", 1.5f, "A roll of rescue foil, half used. Machines that look for warmth look through you."},
    {"cellar_jars", "Look behind", 2, "Behind the jars: dressings, and a bottle nobody has touched since spring."},
    {"woodaxe", "Take the axe", 1, "The axe from the chopping block."},
};
struct Paper { const char* id; const char* what; const char* text; };
constexpr Paper PAPER[] = {
    {"drone_count", "tally sheet", "Drones, evening count. 24 out, 23 back. 24 out, 22 back. Someone has written underneath: they are not lost, they are sent."},
    {"hangar_rule", "notice", "HANGAR. No smoking. No talking to the big one. If it says your name, write down the time."},
    {"loft_bed", "scrap of paper", "I sleep up here because it is the only place where nothing looks at me. If you found this, I moved. D."},
    {"heavy_ticket", "work ticket", "Heavy lifter, arm 3: will not hold with a load. Cause: it carried something it was not told to carry. See orders. There are no orders."},
    {"silo_log", "log sheet", "Pit under the silo pumped dry again. The lid stays LOCKED from now on. Key goes to the workshop bench, where I can see it."},
    {"silo_wall", "pencil on tin", "Pencil on the tin, years of it: 1961 good corn. 1974 good corn. 1988 mice. 2031 they told us to stop writing here."},
    {"tower_book", "watch book", "02:10 nothing. 02:20 nothing. 02:30 light in the chapel. 02:31 asked. Was told there is no light in the chapel. 02:40 nothing."},
    {"tower_tally", "scratches", "Forty-one strokes and a word: SNOW? They have bets on who is still here for it."},
    {"motor_board", "blackboard", "BAY 1 brakes. BAY 2 leave it alone. BAY 3 they look off but they are only waiting. Do not stand in front of the tall one."},
    {"covered_note", "note", "Under the wiper, under the cover: This car belongs to the farm. Its owner is coming back for it. Please do not take the wheels. Thank you."},
    {"robot_tags", "tags on a hook", "Tags of the spare machines. BISCUIT, bad knee. MAPLE, hears too well. HAND 12, waves at people. Nobody taught it to."},
    {"repair_queue", "chalkboard", "TODAY: hunter, left ear. TOMORROW: dog, says it is raining when it is not. NEVER: whatever that was on Tuesday."},
    {"hunter_fault", "fault sheet", "Fault: flies to the same rock behind the south wall every night at four and waits there. No part is broken. Returned to service."},
    {"radio_repair", "bench note", "The hand radios only work off the mast. Without it a man has his voice and his legs. I told them. They said the mast does not fall over."},
    {"cold_log", "log book", "Heat out of these racks would warm the whole village, if there were one. The apples never minded. Fans on the west side, stay out of the draught, it shows on every camera."},
    {"hatch_warning", "stencil on floor", "COLD LINES BELOW. Magnet lock: holds as long as the power does. Do not go down alone. Do not go down because it asked."},
    {"apple_ledger", "ledger", "October 1958, 412 bushels, Northern Spy and Baldwin. Paid the pickers in cash and pie. The house was built to keep the cold in. It still does."},
    {"order_board", "chalkboard", "Three doors to the halls: under the farmhouse, under the silo, under the cold house. Two men at none of them. WHY? The answer is in another hand: Nobody would go down there."},
    {"minister_letter", "letter", "To whoever keeps this house next: the third step creaks, the bell needs oil, and the people here will lie to you only out of kindness. Be good to them."},
    {"village_photo", "photograph", "Forty people before the meeting house, summer, squinting. On the back every name. Six of them are on the list of who sold last spring."},
    {"bell_rope", "tag on a rope", "The bell is not to be rung. They hear it in the valley, and then they come up and ask."},
    {"hymn_board", "hymn board", "The numbers of the last hymns are still up: 214, 88, 409. Under them, smaller, in marker: good enough for a code."},
    {"meeting_minutes", "minutes", "Item 1: the count reaches a thousand hours tonight. Item 2: what happens then? Item 3: moved to next meeting. There is no next meeting in the book."},
    {"card_score", "score sheet", "Cards. Reese 340, Thib 310, Micah minus 90. The hand was laid down in the middle. Micah's was good for once."},
    {"letter_home", "letter", "...the food is fine, the hills are pretty, I cannot say what we guard. It says good night to us by name. I am not sleeping well. Kiss the baby. Do not come up."},
    {"duty_roster", "duty roster", "Night shift: gate two, hangar one, cold house one, south wall two. Kennel one, until the dogs learn to be alone. Relief at six. Coffee is not a relief."},
    {"kids_drawing", "drawing", "A child's drawing: a house, a man, and a very tall thing with one eye beside him, holding his hand. TO PAPA AND HIS FRIEND."},
    {"stew_note", "note on stove", "STEW. Not for the day shift. If it is empty, you wash the pot. This means you, Thib."},
    {"diary", "diary", "Day 40. It asked me what I am afraid of. I said nothing. It said: that is what the others said too. Which others? We were the first."},
    {"mirror_note", "note on mirror", "Smile. It counts."},
    {"dog_names", "feeding list", "Runs 1 to 4. TOAST eats nothing but likes the bowl to be there. Do not take the bowl away. We tried."},
    {"old_collar", "collar", "A real collar, real leather, a brass tag: JUNIPER, KELLER FARM. Hung where the machines can see it, or where he can."},
    {"garden_book", "garden book", "Tomatoes, second sowing. The purple lamps are on all night, so nobody asks why there is light here. Good place to be alone. Good place to put something."},
    {"stash_hint", "slip of paper", "Last bench on the left, behind the crate. Not for the officer. If we have to walk out, we walk out with something."},
    {"gate_log", "gate book", "In: 6 trucks. Out: 5. In: 11 people. Out: 0. The booth man has drawn a small house on every page."},
    {"drain_note", "chalk on stone", "Chalk in the pipe: STILL OPEN. An arrow, and a date from last week. Somebody else uses this way."},
    {"junk_tag", "tag on a wreck", "Scrap, 3 cars, 1 truck. Owners: moved away. Owners' phones: still ringing in the glove boxes when we stacked them."},
    {"kitchen_list", "list on the fridge", "Milk. Yeast. Call the lawyer. Nails, 3 inch. Do NOT sign anything. The last line is underlined three times."},
    {"stove_note", "note", "To whoever lives in my kitchen now: the left burner sticks. The cat comes at six. If you hurt the barn I will know."},
    {"upstairs_box", "box lid", "Baby clothes, Ruth. Winter 1987. Somebody has gone through the box, folded everything again, and put it back better than it was."},
    {"cellar_shelf", "label", "Behind this shelf the wall is new. It says so nowhere. But the mortar is still dark, and the air that comes through it is warm."},
    {"ell_calendar", "calendar", "October. The 14th has a circle: THOUSAND. All days after it are cut off, neatly, with scissors."},
    {"milk_card", "tank card", "Tank empty since May. Somebody goes on writing the temperature down every morning. Same hand, same pen, no milk."},
    {"shed_bench", "work slip", "Six hands wanted by Friday. Four hands delivered. Two walked here by themselves."},
    {"tractor_log", "log book", "Hours 11,204. Runs. Keller's note: she starts when you talk to her. New note below: confirmed."},
    {"camp_table", "page", "Day 3. I count eleven men and I do not count the others. At night a light goes round on the tower. It rests on nothing, it only wants you to think so."},
    {"sugar_book", "sap book", "1980 to 2030, gallons of syrup, every March. The last line, 2031: they asked how I know when it is done. I said you look at it. They wrote that down."},
    {"tank_carving", "carving", "Cut into the rail: E.K. + R., 1986. Below, much later, with a finer blade: E.K. alone, 2019."},
    {"tank_count", "tally", "Trucks counted from up here, in pencil. The last page says: they count us counting. Stop coming up."},
    {"patient_chart", "bed card", "Bed 3. Complaint: hears his own voice on the radio, saying things he has not said yet. Treatment: radio removed. Voice: still there."},
    {"nurse_note", "note", "They are not sick. They are tired, and it does not know what that is. It asked me for the dose that makes tired stop. I wrote: sleep. It asked for another word."},
    {"eye_test", "test card", "An eye test, but the letters get larger downwards. In the corner: for the ones on four legs. All passed."},
    {"mill_order", "order slip", "120 boards, 2 inch, for lining a shaft. Deliver to: COLD HOUSE, at night. Paid in full, in cash, twice."},
    {"mill_beam", "writing on a post", "Seven Kellers have written their height on this post. Beside the last one stands a line at two metres thirty, with no name."},
    {"ice_book", "ice book", "Blocks in, February: 210. Blocks out: 0. Weight on the hook, October: 74 kilos. The word DEER is crossed out."},
    {"ice_label", "tag on a hand", "Left hand, unit 31. Keep cold. It went on opening and closing for nine days after we took it off. Do not leave it near the door."},
    {"grave_new", "new stone", "A clean new stone with no name on it. Only a date is cut into it, very neatly. It is tonight's."},
    {"grave_ruth", "gravestone", "RUTH KELLER, 1958 to 2019. SHE KNEW WHEN IT WAS DONE. There are fresh flowers. No one here will say who brings them."},
    {"duct_tag", "tag on a cable", "Power and light for the cold house. Lids lie loose, crews were in a hurry. INSPECT WEEKLY. Last inspection: June."},
};
enum Switch : u8 { Racks, Cold, Tower, Kennels, Bell, Radio, Mill, Switches }; constexpr const char* SWITCH[] = {"yard.rackpower", "yard.coldpower", "yard.towerlight", "yard.kennel", "yard.bell", "yard.towerradio", "yard.mill"};
// the first time he sets foot in a place it gets a line in the notebook
struct Spot_ { const char *house, *name, *line; }; constexpr Spot_ PLACE[] = {
    {"hangar", "Hangar", "THE HANGAR. A barn that learned to fly. Racks along the wall, a loft above, a lid in the roof."}, {"silo_a", "Silo", "THE SILO. Corn went in at the top once. Now something goes in at the bottom."}, {"tower_n", "Watch tower", "THE TOWER. From here they see everything except what stands right under it."}, {"motorpool", "Motor pool", "THE MOTOR POOL. Four bays, one lift, and machines that wait with their eyes closed."}, {"workshop", "Workshop", "THE WORKSHOP. Where they mend what comes back with something missing."}, {"coldhouse", "Cold house", "THE COLD HOUSE. Built for apples. It hums now, and the floor is warm."},
    {"chapel", "Meeting house", "THE MEETING HOUSE. Pews against the wall, a map where the bread stood. The orders come from here."}, {"bunkhouse", "Bunkhouse", "THE BUNKHOUSE. Eleven beds, nine used. Somebody was winning at cards."}, {"kennel", "Kennel", "THE KENNEL. Four runs, four bowls, no hair anywhere."}, {"greenhouse", "Greenhouse", "THE GREENHOUSE. Purple light, wet air, tomatoes in October."},
    {"watertank", "Water tower", "THE WATER TOWER. Highest thing in the north field. You see the road from here, and the road sees you."}, {"infirmary", "Hospital tent", "THE TENT. Seven cots, and a corner behind a sheet where people speak quietly."}, {"sawmill", "Sawmill", "THE SAWMILL. The log is cut half through. They went to lunch in April."}, {"icehouse", "Ice house", "THE ICE HOUSE. Thick walls, sawdust, blue blocks. Something hangs on the hook."}, {"y-graves_1", "Burial ground", "THE BURIAL GROUND. Seven old stones and one that is new."}}; // what people in the valley say about it: rings on the map, four of them each evening
struct Lead { const char *key, *say, *find; }; constexpr Lead LEAD[] = {{"y.silo", "They pump water out of the old silo at night. Nobody pumps water out of a silo.", "silokey"}, {"y.bell", "The minister left something in the belfry, wrapped in oilcloth.", "belfry_box"}, {"y.word", "The word of the week lies open in the meeting house, if you can read it there.", "codebook"}, {"y.racks", "All their small drones sleep in one barn. One wrong fuse.", "fuse_box"}, {"y.dogs", "The kennel man has a remote, one button, and a bad memory.", "kennelremote"},
    {"y.green", "Somebody hides things under the tomatoes, last bench.", "greenstash"}, {"y.duct", "The cable trench from the north line has loose lids. A thin man fits.", "ductbag"}, {"y.code", "The machines have a stop code. Half of it is written where the drones charge.", "master1"},
    {"y.tent", "The nurse writes down when every guard falls asleep. The chart is in her tent.", "sleepers"}, {"y.mill", "A man who wanted to walk away buried his tin in the sawdust.", "millpass"}, {"y.grave", "There is a new stone among the Kellers. Look at the date.", "gravetin"}}; constexpr u32 LEADS = (u32)std::size(LEAD);
constexpr u32 PLACES = (u32)std::size(PLACE); constexpr u32 TANK = [] { for (u32 i = 0; i < PLACES; i++) if (std::string_view(PLACE[i].house) == "watertank") return i; return 0u; }();
constexpr u32 FINDS = (u32)std::size(FIND), PAPERS = (u32)std::size(PAPER); static_assert(FINDS <= 64 && PAPERS <= 64);
struct Place { V3 at; bool there = false; }; i32 houseAt[PLACES]; Place findAt[FINDS], paperAt[PAPERS], switchAt[Switches], plume[3]; fx::Source steam[3];
struct State { u64 taken = 0, read = 0; u32 has = 0; f32 cards = 0 /* s the small drones see nothing */; u32 seen = 0 /* places */; f32 bell = 0 /* s it still swings */, radioRest = 0, bellRest = 0; f32 water = 2.5f /* m in the tank */; struct Hole { f32 a = 0, y = 0; } holes[8]; u32 nHoles = 0; bool burst = false; f32 mill = 0 /* s the saw still runs */; }; State S; std::vector<Id> locked;   // the pickup and the big one: their keys lie somewhere
// the searchlight on the tower: it wanders over the yard, and goes where they think he is. It is a lamp like others: in it he is seen (sky::lightAt), and it can be shot out, switched off, starved of current, or felled with its tower
struct Beam { draw::Lamp lamp; f32 yaw = 0, pitch = -.22f, lit = 0, t = 0; bool dead = false; } beam; V3 ahead_(f32 yaw, f32 pitch) { f32 c = std::cos(pitch); return {-std::sin(yaw) * c, std::sin(pitch), -std::cos(yaw) * c}; }
void beamStep() {
    auto& at = switchAt[Tower]; if (!at.there) return; V3 p = at.at + V3{0, .55f, 0}; ev::each<Hit>([&](const Hit& h) { if (dist(h.at, p) < .4f) beam.dead = true; }); ev::each<Broke>([&](const Broke& b) { if (b.mass > 6 && dist(b.at, p) < 1.5f) beam.dead = true; }); ev::each<Blast>([&](const Blast& b) { if (dist(b.at, p) < 3 + 5 * std::cbrt(b.kg)) beam.dead = true; });
    bool on = !beam.dead && !(S.has & TowerDark) && farm::power(farm::Feed::Line) && W.sunLux + W.skyLux < 400; beam.lit = toward(beam.lit, on ? 1.f : 0.f, W.dt * 1.2f); if (beam.lit <= 0) return; beam.t += W.dt;
    f32 want = 2.9f + 1.25f * std::sin(beam.t * .13f) + .35f * std::sin(beam.t * .31f), low = -.21f + .07f * std::sin(beam.t * .19f), speed = .16f; V3 g; f32 r = 0; if (W.alarm >= Alarm::Look && mind::searching(g, r) > 0) { V3 d = g - p; f32 q = beam.t * .5f; d.x += std::cos(q) * r * .4f; d.z += std::sin(q * 1.3f) * r * .4f; want = std::atan2(-d.x, -d.z); low = std::atan2(d.y, std::max(4.f, std::sqrt(d.x * d.x + d.z * d.z))); speed = .5f; }
    f32 turn = std::remainder(want - beam.yaw, TAU); beam.yaw += clampf(turn, -speed * W.dt, speed * W.dt); beam.pitch = toward(beam.pitch, clampf(low, -1.2f, .1f), speed * .6f * W.dt);
}
void word(const char* t, V3 at, f32 seconds = 6) { ui::note(t, seconds); tales::note(t, 2, at); }
void open(const char* door) { if (i32 d = farm::door(door); d >= 0) farm::lockDoor((u32)d, false); }
void lampsOf(std::string_view start, bool on) { auto& L = farm::lights(); for (u32 i = 0; i < L.size(); i++) if (std::string_view(L[i].name).substr(0, start.size()) == start) farm::lightSwitch(i, on); }
void rounds(V3 at) { auto* h = guns::held(); bool ok = false; if (h && h->mag) ok = guns::more(h->key, h->mag * 2); if (!ok) ok = guns::more("m4", 40) || guns::more("bolt", 12) || guns::more("pistol", 24); if (!ok) matter::add("nails", {at, {}}); }
u32 stopMachines(V3 at, f32 r, bool dogsOnly, f32 seconds) { // seconds 0 = for good
    static std::vector<Id> list; list.clear(); for (auto& m : robots::all()) { bool walks = m.type == robots::Type::Hand || m.type == robots::Type::Dog || m.type == robots::Type::Mule || m.type == robots::Type::Sentry; if (dogsOnly ? m.type != robots::Type::Dog : !walks) continue; if (m.does == robots::Does::Out || dist(m.p, at) > r || m.drive == robots::Drive::Player) continue; list.push_back(m.id); }
    for (Id i : list) if (seconds > 0) robots::jam(i, seconds); else robots::switchOff(i); return (u32)list.size(); }
void unlockCars() { for (Id i : locked) if (auto* c = cars::find(i)) c->locked = false; }
void take(const player::Offer& o) {
    u32 i = o.code; if (i >= FINDS || S.taken >> i & 1) return; auto& f = FIND[i]; std::string_view k = f.id; V3 at = o.at; bool gone = true; const char* say = f.got;
    auto give = [&](const char* key, u32 n) { mission::give(key, n); };
    if (k == "silokey") { S.has |= SiloKey; open("silohatch"); } else if (k == "coldkey_spare") { S.has |= ColdKey; open("coldhatch"); open("coldback"); } else if (k == "guardcard") { S.has |= StoreKey; open("motorstore"); } else if (k == "wardenkey") mission::foundKey(); else if (k == "truckkey") { S.has |= BoxKey; unlockCars(); }
    else if (k == "battery") give("cells", 2); else if (k == "fuse_box") S.has |= Fuses; else if (k == "dronecards") { S.has |= DroneCards; S.cards = 240; }
    else if (k == "master1") { S.has |= CodeA; if (S.has & CodeB) say = "The other half of the stop code. Now you have all six: the red box in the workshop."; }
    else if (k == "master2") { gone = false; if ((S.has & (CodeA | CodeB)) == (CodeA | CodeB) && !(S.has & Stood)) { u32 n = stopMachines(at, 260, false, 0); S.has |= Stood; gone = true; say = n ? "Six digits. All over the yard, legs stop. It is very quiet." : "Six digits. Nothing out there was walking anyway."; tales::tell("You stopped the walking machines from their own workshop", at, true); ev::send(Noise{W.player, at, 60, Noise::Machine}); } }
    else if (k == "hangar_stash") { give("dressings", 2); rounds(at); } else if (k == "silo_card") give("strips", 2); else if (k == "marksman") rounds(at); else if (k == "plates") mission::wear(mission::loadout(), "rig"); else if (k == "hoses") give("pliers", 1); else if (k == "dogwhistle") give("whistle", 1); else if (k == "scrambler") give("noisebox", 1);
    else if (k == "codebook") { S.has |= Words | CodeB; tales::learn("word"); } else if (k == "campmap") { S.has |= Map; for (auto& p : PLACE) mission::placeFound(p.house); tales::learn("rounds"); static std::vector<std::string> keys; keys.clear(); for (auto& r : tales::rumours()) if (r.live && !r.done && !r.sure && keys.size() < 6) keys.push_back(r.key); for (auto& q : keys) tales::confirm(q); }
    else if (k == "chapelsafe") { give("cells", 1); give("whisper", 1); tales::tell("You have the list of who was paid to say nothing", at, true); }
    else if (k == "orderdesk") { if (!(S.has & Words)) gone = false; else if (W.alarm >= Alarm::Hunt) { gone = false; say = "Too late for that. They are shouting over each other, nobody hears the desk."; } else { S.has |= Drill; mind::standDown(); say = "You say the word, and that tonight is a drill. A pause. Then the whole hill relaxes."; tales::tell("You gave WARDEN's people an order in their own words", at, true); } }
    else if (k == "belfry_box") { auto& g = mission::loadout().gun; if (g[0].empty()) { guns::give("bolt", 0); g[0] = "bolt"; } else if (!guns::more("bolt", 12)) { matter::add("coat", {at + V3{0, .2f, 0}, {}}); rounds(at); say = "An old hunting rifle in oilcloth. You have your own; you take the rounds that fit."; } }
    else if (k == "pillow_pistol") { auto& g = mission::loadout().gun; if (g[1].empty()) { guns::give("pistol", 1); g[1] = "pistol"; } else rounds(at); } else if (k == "aid_bunk") give("dressings", 3); else if (k == "washkey") mission::wear(mission::loadout(), "theirjacket"); else if (k == "kennelremote") S.has |= DogRemote; else if (k == "meat") matter::give("jerky", 2);
    else if (k == "greenstash") { give("earstone", 1); give("ghosttag", 1); } else if (k == "herbs") give("apples", 1); else if (k == "gatebox") { if (S.has & BoxKey) mission::wear(mission::loadout(), "plates"); else { gone = false; say = "A strongbox, bolted down. It wants a small key. Whoever drives the trucks has it."; } }
    else if (k == "tankbag") give("lamp", 1); else if (k == "aid_tent") give("dressings", 4); else if (k == "sleepers") tales::learn("rounds"); else if (k == "millcash") { give("pliers", 1); give("cord", 1); } else if (k == "millpass") give("strips", 2); else if (k == "icebox") matter::give("jerky", 3); else if (k == "gravetin") { give("whistle", 1); rounds(at); }
    else if (k == "junkradio") give("wirephone", 1); else if (k == "junkstash") { matter::add("fuelcan", {at + V3{.4f, .2f, 0}, {}}); give("cord", 1); } else if (k == "hayloft") { give("cord", 1); give("lamp", 1); } else if (k == "keller_tin") give("cells", 1); else if (k == "shed_shelf") give("foil", 1); else if (k == "cellar_jars") give("dressings", 2); else if (k == "ductbag") { give("foil", 1); give("cells", 1); } else if (k == "woodaxe") { if (!matter::give("axe")) matter::add("axe", {at + V3{0, .2f, 0}, {}}); }
    if (gone) { S.taken |= 1ull << i; for (auto& l : LEAD) if (k == l.find) tales::leadDone(l.key); ev::send(Took{W.player, o.on}); } word(say, at);
}
void look(const player::Offer& o) { u32 i = o.code; if (i >= PAPERS) return; auto& p = PAPER[i]; f32 n = (f32)strlen(p.text); ui::note(p.text, clampf(2 + n / 17, 4, 12)); if (!(S.read >> i & 1)) { S.read |= 1ull << i; tales::note(p.text, 2, o.at); if (!strcmp(p.id, "order_board")) tales::tell("Three ways lead down into the halls: farmhouse, silo, cold house", o.at, true); if (!strcmp(p.id, "hymn_board") && !(S.has & CodeB)) { S.has |= CodeB; ui::note("409. The other half of the stop code was on the wall all the time.", 6); } } }
void flip(const player::Offer& o) {
    V3 at = o.at; auto spark = [&](V3 p) { fx::burst({fx::Sparks, p, {0, .3f, 1}, 1.4f}); ev::send(Noise{W.player, p, 18, Noise::Metal}); };
    switch (o.code) {
        case Racks: if (S.has & RacksOut) return; S.has |= RacksOut; for (auto& p : robots::pads()) if (p.place != 2) p.works = false; lampsOf("hangar.", false);
            if (S.has & Fuses) { for (int k = 0; k < 5; k++) { V3 q = at + V3{-.6f, .4f, -2.5f * f32(k) - 2.4f}; spark(q); fx::burst({fx::Smoke, q, {0, 1, 0}, 1.2f}); } ev::send(Noise{W.player, at, 90, Noise::Machine}); static std::vector<Id> off; off.clear(); for (auto& m : robots::all()) if ((m.type == robots::Type::Hunter || m.type == robots::Type::Hornet) && (m.does == robots::Does::Charge || m.does == robots::Does::Rack || m.does == robots::Does::Dock)) off.push_back(m.id); for (Id i : off) robots::switchOff(i); word("The wrong fuse, and every rack lights up once and never again. What was charging stays where it is.", at); tales::tell("You burned out the racks the drones charge on", at, true); }
            else word("The racks go dark. Whatever comes home tonight finds no current.", at); break;
        case Cold: if (S.has & ColdOut) return; S.has |= ColdOut; lampsOf("coldhouse.", false); open("coldhatch"); spark(at); { u32 n = stopMachines(at, 300, false, 45); (void)n; } for (auto& s : steam) { fx::stop(s); s = {}; } ev::send(Noise{W.player, at, 45, Noise::Machine}); word("The fans run down. The magnet in the floor lets go, and for a minute the machines wait for somebody to think.", at, 7); tales::tell("You switched off the cold house", at, true); break;
        case Tower: S.has ^= TowerDark; lampsOf("tower_n", !(S.has & TowerDark)); lampsOf("y-floodtower", !(S.has & TowerDark)); ev::send(Noise{W.player, at, 6, Noise::Metal}); ui::note(S.has & TowerDark ? "The tower is dark. From up here nobody down there has a face." : "The light comes back on.", 4); break;
        case Bell: if (S.bellRest > 0) { ui::note("It still hums. Once more and they come for the bell itself.", 4); return; } S.bell = 14; S.bellRest = 420; word("The bell goes out over the whole valley. Everybody will look at the steeple. Do not be under it.", at); tales::tell("You rang the meeting house bell", at, true); break;
        case Radio: { if (!(S.has & Words)) { ui::note("A radio on the watch channel. They ask for the word of the week. You do not have it.", 5); return; } if (S.radioRest > 0) { ui::note("Not twice in a row. Even they would notice.", 4); return; } S.radioRest = 300; mind::Claim c{}; c.teller = NONE; for (auto& m : mind::men()) if (m.alive && !m.down && m.node != NONE) { c.teller = m.node; break; } if (c.teller == NONE) { ui::note("Nobody answers.", 3); return; }
            V3 far_ = len(V2{at.x + 112, at.z - 444}) > 60 ? V3{-112, land::height(-112, 444), 444} : V3{4, land::height(4, 400), 400}; c.says = mind::Says::Person; c.at = far_; c.radius = 14; c.sure = .9f; c.time = W.time; c.lie = true; mind::tell(c); { snd::Play q; q.at = at; snd::play("radio_chat", q); } word("\"Tower. One man, south, by the wrecks.\" You say the word at the end. They believe you.", at); tales::tell("You sent them to the wrecks from their own tower", at, true); break; }
        case Mill: if (S.mill > 0) { S.mill = std::min(S.mill, .1f); ui::note("It coughs, and the hill is quiet again.", 3); return; } S.mill = 75; word("Six months, and it starts on the second pull. The whole hill hears a saw. Somebody will come to see who is sawing.", at); tales::tell("You started the old saw, to have them look the other way", at, true); break;
        case Kennels: { if (!(S.has & DogRemote)) { ui::note("A cradle for a remote. The remote is not in it.", 4); return; } u32 n = stopMachines(at, 320, true, 300); S.has &= ~DogRemote; word(n ? "One button. Out on the hill the dogs lie down, all of them, for five minutes." : "One button. Nothing out there lies down any more.", at); break; }
    }
}
}
bool has(Has h) { return S.has & h; } u32 found() { return (u32)std::popcount(S.taken); } u32 read() { return (u32)std::popcount(S.read); } u32 finds() { u32 n = 0; for (auto& f : findAt) n += f.there; return n; } u32 papers() { u32 n = 0; for (auto& p : paperAt) n += p.there; return n; }
void start() {
    if (beam.lamp) draw::drop(beam.lamp); beam = {}; S = {}; auto put = [](Place& p, const std::string& n) { auto* s = farm::spot(n); p = {}; if (s) p = {s->at, true}; }; for (u32 i = 0; i < FINDS; i++) put(findAt[i], std::string("find.") + FIND[i].id); for (u32 i = 0; i < PAPERS; i++) put(paperAt[i], std::string("read.") + PAPER[i].id); for (u32 i = 0; i < Switches; i++) put(switchAt[i], SWITCH[i]);
    locked.clear(); for (auto& w : farm::parked()) { cars::Type t = w.model == "car/atv" ? cars::Type::Atv : w.model == "car/suv" ? cars::Type::Suv : w.model == "car/trailer" ? cars::Type::Trailer : cars::Type::Pickup; Id c = cars::add(t, {w.at.p + V3{0, .12f, 0}, w.at.q}); if (auto* q = cars::find(c); q && (t == cars::Type::Suv || t == cars::Type::Pickup)) { q->locked = true; locked.push_back(c); } }
    for (u32 i = 0; i < PLACES; i++) { houseAt[i] = farm::structure(PLACE[i].house); if (houseAt[i] >= 0) { auto& b = farm::structures()[(u32)houseAt[i]].box; mission::placeAdd(PLACE[i].house, PLACE[i].name, b.mid(), std::max(b.half().x, b.half().z) + 1); } }
    if (finds()) { Rng r(W.seed * 613 + 11); u32 live = 0; while (std::popcount(live) < 4) live |= 1u << r.below(LEADS); for (u32 l = 0; l < LEADS; l++) for (u32 i = 0; i < FINDS; i++) if (findAt[i].there && !strcmp(FIND[i].id, LEAD[l].find)) tales::lead(LEAD[l].key, LEAD[l].say, findAt[i].at, live >> l & 1); }
    for (u32 i = 0; i < 3; i++) { fx::stop(steam[i]); steam[i] = {}; put(plume[i], "yard.plume" + std::to_string(i)); } if (finds()) LOG("compound: %u things to find, %u to read", finds(), papers());
}
// the water tower: a round through the staves and a stream stands out of the hole until the water is below it; the staves broken, and it all comes down at once: whatever burns below goes out
void tankStep() {
    static f32 due = 0; if (houseAt[TANK] < 0 || S.burst) return; Pose q = farm::structures()[(u32)houseAt[TANK]].at; constexpr f32 FLOOR = 9.02f, R = 1.76f; Pose in = inverse(q);
    ev::each<Hit>([&](const Hit& h) { V3 l = in * h.at; f32 r = std::hypot(l.x, l.z), y = l.y - FLOOR; if (r < R - .25f || r > R + .25f || y < .05f || y > 3.1f || h.joule < 60 || S.nHoles >= std::size(S.holes)) return; S.holes[S.nHoles++] = {std::atan2(l.z, l.x), y}; });
    f32 torn = 0; auto inside = [&](V3 p) { V3 l = in * p; return std::hypot(l.x, l.z) < R + .5f && l.y > FLOOR - .6f && l.y < FLOOR + 3.4f; }; ev::each<Broke>([&](const Broke& b) { if (inside(b.at)) torn += b.mass; }); ev::each<Blast>([&](const Blast& b) { if (dist(b.at, q * V3{0, FLOOR + 1.3f, 0}) < 2.4f + 2.2f * std::cbrt(b.kg)) torn += 200; });
    if (torn > 45 && S.water > .3f) {
        V3 mid = q * V3{0, FLOOR + .6f, 0}, foot = {mid.x, land::height(mid.x, mid.z), mid.z}; f32 much = S.water / 2.5f; for (u32 k = 0; k < 10; k++) { f32 a = k * .628f, r = 1.f + .4f * (k % 3); fx::burst({fx::Splash, mid + V3{std::cos(a) * r, -.5f * (k % 4), std::sin(a) * r}, {std::cos(a) * .6f, .1f, std::sin(a) * .6f}, 1.6f * much + .4f}); fx::burst({fx::Splash, foot + V3{std::cos(a) * r * 1.8f, .1f, std::sin(a) * r * 1.8f}, {std::cos(a), .7f, std::sin(a)}, 1.8f * much + .4f}); }
        for (u32 k = 0; k < 6; k++) { f32 a = k * 1.047f; V3 p{foot.x + std::cos(a) * 2.6f, 0, foot.z + std::sin(a) * 2.6f}; p.y = land::height(p.x, p.z); fx::mark(fx::WetSpot, p, land::normal(p.x, p.z), 2.6f * much + .5f); } matter::douse(foot, 9 * much); ev::send(Noise{{}, foot, 160, Noise::Splash}); tales::tell("Twenty tons of water came down on the north field", foot, true); S.burst = true; S.water = 0; return;
    }
    V3 eye = player::me().p; f32 out = 0; due += W.dt; bool each = due > .5f; if (each) due = 0;
    for (u32 k = 0; k < S.nHoles && k < std::size(S.holes); k++) {
        auto& h = S.holes[k]; f32 head = S.water - h.y; if (head < .01f) continue; f32 v = .97f * std::sqrt(19.6f * head); out += v * .00012f; V3 d = rot(q.q, V3{std::cos(h.a), 0, std::sin(h.a)}), p = q * V3{std::cos(h.a) * (R + .05f), FLOOR + h.y, std::sin(h.a) * (R + .05f)}; if (dist2(p, eye) < 90 * 90) fx::jet(p, d * v, false, .009f);
        if (each) { f32 g = land::height(p.x, p.z), s = std::sqrt(2 * std::max(.1f, p.y - g) / 9.8f); V3 to = p + d * (v * s); to.y = land::height(to.x, to.z); fx::mark(fx::WetSpot, to, land::normal(to.x, to.z), .5f + .1f * (k % 3)); matter::douse(to, .9f); }
    }
    S.water = std::max(0.f, S.water - out * W.dt * 8);   // eight times as fast as it would be: an evening is short
}
// the old saw: an engine that drowns every step near it and brings whoever hears it; sawdust stands in the light
void millStep() {
    static snd::Voice run; static f32 due = 0; if (!switchAt[Mill].there || S.mill <= 0) { if (run) { snd::stop(run, .6f); run = {}; } return; } V3 at = switchAt[Mill].at; S.mill = std::max(0.f, S.mill - W.dt); if (!run || !snd::playing(run)) { snd::Play p; p.at = at; p.near_ = 4; p.vary = 0; p.fade = .5f; run = snd::play("synth.tractor", p); }
    ev::each<Blast>([&](const Blast& b) { if (dist(b.at, at) < 2 + 3 * std::cbrt(b.kg)) S.mill = 0; }); f32 t = 75 - S.mill, up = clampf(t / 3), low = clampf(S.mill / 2), bite = .55f + .35f * std::sin(t * .9f) * std::sin(t * .37f); snd::tune(run, 0, (700 + 1100 * up * low) * (1 - .12f * bite), bite);
    due += W.dt; if (due < 1) return; due = 0; ev::send(Noise{{}, at, 240, Noise::Machine}); if (dist2(at, player::me().p) < 80 * 80) { fx::burst({fx::Dust, at + V3{-1.8f, 0, .7f}, {.3f, .6f, .8f}, .7f, 0, {.78f, .62f, .4f, .5f}}); fx::burst({fx::Exhaust, at + V3{.3f, 2.4f, 1.f}, {0, 1, 0}, 1.2f}); }
}
void step() {
    beamStep(); tankStep(); millStep(); if (!(S.has & ColdOut)) for (u32 i = 0; i < 3; i++) if (plume[i].there && !steam[i]) steam[i] = fx::source({fx::Steam, plume[i].at, i < 2 ? V3{0, 1, 0} : V3{-1, .2f, 0}, i < 2 ? 1.6f : 1.f, 0, {.8f, .82f, .85f, .22f}}, i < 2 ? 9.f : 6.f);
    for (u32 i = 0; i < PLACES; i++) if (houseAt[i] >= 0 && !(S.seen >> i & 1)) { auto& b = farm::structures()[(u32)houseAt[i]].box; V3 q = player::me().p; if (q.x > b.lo.x + .8f && q.x < b.hi.x - .8f && q.z > b.lo.z + .8f && q.z < b.hi.z - .8f && q.y < b.hi.y + 1 && (farm::room(q + V3{0, 1, 0}) || PLACE[i].house[1] == '-' || PLACE[i].house[0] == 'w')) { S.seen |= 1u << i; mission::placeFound(PLACE[i].house); word(PLACE[i].line, q, 6); } }
    S.radioRest = std::max(0.f, S.radioRest - W.dt); S.bellRest = std::max(0.f, S.bellRest - W.dt); if (S.bell > 0 && switchAt[Bell].there) { f32 was = S.bell; S.bell -= W.dt; if (std::floor(was / 1.75f) != std::floor(S.bell / 1.75f)) { V3 up = switchAt[Bell].at + V3{0, 9, 0}; ev::send(Noise{{}, up, 520, Noise::Horn}); for (f32 pitch : {.21f, .34f, .52f}) { snd::Play p; p.at = up; p.gain = 1.4f; p.near_ = 26; p.pitch = pitch; p.vary = .004f; snd::play("hit_metal", p); } } }
    if (S.cards > 0) { bool first = S.cards >= 240; S.cards -= W.dt; bool last = S.cards <= 0; if (first || last || (u32)(S.cards * 60) % 300 == 0) { static std::vector<Id> eyes; eyes.clear(); for (auto& m : robots::all()) if (m.type == robots::Type::Hunter) eyes.push_back(m.id); for (Id i : eyes) robots::blind(i, !last); } if (last) ui::note("Overhead something finds its picture again.", 4); }
    const auto& P = player::me(); if (P.dead || P.down || P.inCar) return; V3 p = P.p; auto near_ = [&](V3 at, f32 r) { return std::abs(at.y - p.y - .8f) < 1.7f && sq(at.x - p.x) + sq(at.z - p.z) < r * r; };
    auto offer = [&](const char* verb, const char* what, V3 at, f32 secs, u32 index, u32 code, void (*act)(const player::Offer&)) { player::Offer o; o.verb = verb; o.what = what; o.on = makeId(Kind::Structure, 0xf000 + index, 0x701); o.at = at; o.seconds = secs; o.code = code; player::offer(o, act); };
    for (u32 i = 0; i < FINDS; i++) if (findAt[i].there && !(S.taken >> i & 1) && near_(findAt[i].at, 1.35f)) offer(!strcmp(FIND[i].id, "master2") && (S.has & 3) == 3 ? "Enter the code" : !strcmp(FIND[i].id, "orderdesk") && S.has & Words ? "Call a drill" : FIND[i].verb, "", findAt[i].at, FIND[i].seconds, i, i, take);
    for (u32 i = 0; i < PAPERS; i++) if (paperAt[i].there && near_(paperAt[i].at, 1.25f)) offer(S.read >> i & 1 ? "Read again" : "Read", "", paperAt[i].at, .3f, 0x100 + i, i, look);
    constexpr const char* DO[] = {"Cut the racks", "Stop the fans", "Tower light", "Call dogs off", "Pull the rope", "Report a man", "The saw engine"}; for (u32 i = 0; i < Switches; i++) if (switchAt[i].there && near_(switchAt[i].at, 1.4f) && !(i == Racks && S.has & RacksOut) && !(i == Cold && S.has & ColdOut)) offer(i == Racks && S.has & Fuses ? "Swap the fuse" : DO[i], "", switchAt[i].at, i == Tower ? .5f : 2.f, 0x200 + i, i, flip);
}
void show(f32) {
    if (beam.lit <= .001f || !switchAt[Tower].there) { if (beam.lamp) { draw::drop(beam.lamp); beam.lamp = {}; } return; } draw::Light d; d.dir = ahead_(beam.yaw, beam.pitch); d.p = switchAt[Tower].at + V3{0, .55f, 0} + d.dir * .3f; d.range = 120; d.color = V3{1, .93f, .8f} * (52000.f * beam.lit); d.radius = .12f; d.cosIn = .9965f; d.cosOut = .988f; d.shadow = true; d.fog = 2.2f; if (!beam.lamp) beam.lamp = draw::lamp(d); else draw::set(beam.lamp, d);
}
void save(Out& o) { o.put(beam.dead); o.put(beam.yaw); o.put(beam.t); o.put(S); }
void load(In& i) { beam.dead = i.get<bool>(); beam.yaw = i.get<f32>(); beam.t = i.get<f32>(); S = i.get<State>(); for (u32 k = 0; k < PLACES; k++) if (S.has & Map || S.seen >> k & 1) mission::placeFound(PLACE[k].house); if (S.has & ColdOut) for (auto& s : steam) { fx::stop(s); s = {}; } if (S.has & RacksOut) for (auto& p : robots::pads()) if (p.place != 2) p.works = false; }
}
