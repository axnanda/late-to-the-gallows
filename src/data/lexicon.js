// What words mean: one line per concept, "concept: word word a_phrase". A word may stand in several lines; endings (-s, -ing, -ed) and slips of the pen are taken care of by
// maker/sense.js. Wishes (wishes.js), the search and the shortcuts are written in concepts, never in words: a new word goes in here once and everybody understands it.
export const LEXICON = `
fire: fire flame burn blaze campfire bonfire ember embers kindling cinder heat_source hearth firepit
out: put_out extinguish douse stamp_out
start: start light lit ignite kindle spark strike begin
rub: rub friction spin drill bow_drill fire_drill hand_drill spindle caveman primitive without_matches without_a_lighter without_lighter no_lighter no_matches bushcraft like_in_survivor two_sticks from_scratch just_wood only_wood old_way old_fashioned twirl drill_a_stick
stick: stick twig branch kindling pole
torch: torch firebrand burning_stick portable_flame flame_on_a_stick
lamp: lamp lantern flashlight light headlight candle oil_lamp spotlight light_my_way see_in_the_dark portable_light
smokeless: smokeless no_smoke without_smoke less_smoke hide_the_smoke stealth_fire invisible_fire dakota hidden_fire low_smoke
smoke: smoke smokescreen smoke_screen smoke_bomb smoke_grenade smoke_pot fog_of_war
water: water creek brook stream pond river lake
drink: drink thirsty boil kettle purify safe_to_drink coffee tea clean_water hot_drink
warm: warm cold freezing freeze chilly shivering hypothermia heat_up get_warm freeze_to_death keep_warm stay_warm
shelter: shelter lean_to leanto hut roof cover_from_rain tent hideout den wigwam teepee tipi bivouac igloo cabin house refuge debris_hut out_of_the_rain keep_dry keeps_rain_off stay_dry somewhere_to_hide place_to_hide camp roof_over_my_head shack bivvy bivi hovel lean_too tarp_roof tarp
leafy: igloo leaf_hut debris_hut round_hut wigwam pile_of_leaves
cabin: cabin log_cabin house log_house
bed: bed mattress sleep bedroll hammock bunk nap lie_down somewhere_to_sleep place_to_sleep
bench: workbench work_bench bench vise vice workshop work_table worktable gun_bench work_on table crafting gunsmith tinker
seat: chair seat stool sit bench_to_sit sit_down
ladder: ladder climb_up get_up_there steps climb
stand: tree_stand treestand hunting_blind deer_stand lookout perch sniper_nest crows_nest treehouse tree_house blind high_seat watchtower
tree: tree oak pine beech maple spruce hemlock birch trunk
bridge: bridge cross crossing footbridge get_over get_across walk_over walk_across span
ropebridge: rope_bridge hanging_bridge gully ravine gorge
raft: raft boat canoe float ferry paddle row float
gap: gully ravine gorge ditch gap
barricade: barricade wall block barrier roadblock road_block blockade fortify bunker cover_to_shoot dig_in fortification
sandbag: sandbag bag_of_sand sand_bag bunker
dig: dig hole pit trench foxhole ditch shovel
cover: cover hide conceal camouflage camo
inside: hide_in get_in climb_in jump_in
cans: can tin bottle rattle clatter
string: string line cord wire tripwire trip_wire trip_line tripline rope fishing_line
alarm: alarm alert warn warning hear_them_coming hear_him_coming tell_me_when know_when someone_comes somebody_comes when_they_come notice_when early_warning perimeter detect sneak_up_on_me wake_up noise_trap
bell: bell chime
trap: trap booby_trap boobytrap snare ambush gotcha something_nasty nasty_surprise
swinglog: swinging_log swing_log log_trap log_swing like_predator battering_log deadfall ewok
swing: swing swinging pendulum
log: log tree_trunk timber
board: board plank lumber
spikes: spike nail caltrop puncture spike_strip stinger pop_tires flat_tires tire_popper pop_tires pop_tyres puncture_tires flatten_tires flatten_tyres slash_tires
road: road driveway track lane path trail
tyre: tire tyre tires tyres wheel stop_cars stop_the_cars stop_vehicles
pit: pit pitfall tiger_pit hole_trap fall_in fall_into covered_hole drop_into punji fall_through
net: net netting
animal: rabbit deer squirrel moose bear turkey raccoon horse rabit rabits
fish: fish fishing trout bass catch_fish
rod: rod fishing_rod fishing_pole hook_and_line
cook: cook roast grill fry barbecue bbq spit
food: food eat hungry meat dinner starving meal snack
heal: heal bandage dress medkit med_kit first_aid patch_me_up patch_up treat stop_the_bleeding fix_my cure health medicine doctor patch stop_bleeding help
wound: wound bleed blood bleeding shot_me injured injury hurt hit cut got_shot been_shot badly
smash: smash crush whack bash slam hit knock knock_over knocks_over knock_down knocks
splint: splint broken_leg broken_arm broken_bone
leg: leg arm ankle knee feet foot toes
broken: broken broke snapped fractured busted break breaks breaking
pain: pain painkiller ache sore
decoy: decoy scarecrow dummy mannequin fake_me straw_man strawman fake_person looks_like_me look_like_me thinks_its_me think_its_me body_double doppelganger scare_crow
lure: lure distract distraction divert diversion draw draw_them attract bait look_over_there other_way wrong_way go_the_other_way send_them mislead trick fool
sound: noise sound noisemaker make_noise
away: away far elsewhere somewhere_else over_there leave go_away move_away
throw: throw toss hurl fling launch lob chuck
rock: rock stone pebble
silencer: silencer suppressor muffler oil_filter silenced suppress muzzle quieter_gun
quiet: quiet silent silence quieter muffle sneaky noiseless make_no_noise hush stealthy soft no_noise without_noise less_noise no_sound without_a_sound
oilcan: oil_can oilcan oil_filter soda_can pop_bottle
gun: gun rifle weapon carbine firearm pistol bolt m4 ar15 shotgun bolt_gun sidearm revolver
shoot: shoot shooting shot fire_at attack
bigun: 20mm twenty_mm 20_mm cannon autocannon the_20 anti_materiel
barrel: barrel gun_barrel
longer: longer long extended
accurate: accurate accuracy precision precise straighter shoot_straight
shorter: shorter short sawn_off sawed_off cut_down saw_off
stock: stock butt recoil kick shoulder kicks kickback kicks_like_a_mule
steady: steady steadier stable bipod tripod rest_for shooting_sticks shooting_stick stop_shaking sway shaky wobble
tape: tape taped strap duct_tape zip_tie attach mount fasten
crossbow: crossbow bow longbow arrow bolt_thrower quiet_weapon silent_weapon bow_and_arrow slingshot
potato: potato spud potato_gun spud_gun potato_cannon
pumpkin: pumpkin squash
catapult: catapult trebuchet onager mangonel ballista siege siege_engine
trebuchet: trebuchet treb
farm: farm barn yard compound farmhouse base
vehicle: car truck pickup van vehicle suv jeep lorry tractor atv ride quad_bike
van: van my_van
bomb: bomb explosive explode explosion detonate blow blow_up kaboom boom carbomb car_bomb vbied truck_bomb ied c4 dynamite tnt mine suicide
ram_: ram plow battering_ram bull_bar
gas: gas pedal gas_pedal accelerator throttle brick_on
jumpout: jump_out bail_out roll_out driverless no_driver drive_itself by_itself
ramp: ramp jump_ramp stunt launch_ramp
flat: flat puncture popped
winch: winch tow hoist reel tow_cable pull_out tow_rope
stuck: stuck bogged
mudd: mud ditch bog snowbank
pull: pull yank drag haul
mast: mast antenna antena antenna_tower tower relay radio_tower dish aerial transmitter
electric: electric electrify electrified electrocute shock zap taser live_wire current voltage hot_fence hot_wire
fence: fence fencing barbed_wire chainlink gate
generator: generator genset power battery
magnet: magnet magnetic electromagnet
flamer: flamethrower flame_thrower flamer weed_burner napalm_thrower fire_hose spit_fire
sprayer: sprayer garden_sprayer
turret: turret sentry_gun auto_turret automatic_gun auto_gun autoturret gun_that_shoots_by_itself
auto: automatic on_its_own by_itself itself automated
camera: camera cam
minething: mine landmine land_mine claymore
emp: emp pulse fry_the_electronics fry_electronics shut_down_the_machines jam jammer jamming disable_all kill_the_robots knock_out_the_robots
chips: electronics electronic
stun: stun disable paralyze knock_out shut_down turn_off switch_off deactivate fry zap brick
robot: robot machine bot android humanoid mule terminator tin_man
robodog: robot_dog robodog mechanical_dog
drone: drone quad quadcopter uav copter bird eye_in_the_sky hunter
swarm: swarm drones
hack: hack hijack take_over control reprogram possess pilot
fight: fight turn_on fight_each_other attack_each_other kill_each_other shoot_each_other friendly_fire each_other eachother infight
exo: exoskeleton exosuit exo_suit mech mech_suit powered_frame power_armor power_armour iron_man
strong: strong stronger strength carry_more lift
magazine: magazine mag full_auto fullauto automatic drum
ammo: ammo ammunition bullet
noreload: never_reload no_reload no_reloading not_reload
endless: infinite unlimited endless never_run_out bottomless
dog: dog captain hound puppy pup doggo pooch mutt
friend: friend pet befriend tame make_friends like_me love companion buddy pal
jerky: jerky treat bone feed
guard: guard gaurd guards soldier patrol sentry merc enemy enemies hostile goon badguy bad_guy bad_guys man men people everybody everyone worker snipers sniper security
they: him them he they his their
coat: coat jacket uniform clothes outfit vest hat suit
steal: steal take_his take_a_guards swipe grab pinch
disguise: disguise disguised dress_up dress_as look_like_a_guard look_like_them look_like_one_of_them one_of_them blend_in undercover impersonate pose_as pretend_to_be pass_for pass_as im_the_new_guy new_guy costume think_im uniform dress_like pretend wear_what
wear: wear put_on dress
bush: bush ghillie gilly leaf_suit leaf_cape leaf_coat bush_suit sniper_suit look_like_a_bush foliage leaf leaves camo_suit camouflage_suit blend_in_with_the_forest
likebush: look_like_a_bush ghillie gilly leaf_suit leaf_cape bush_suit sniper_suit camouflage_suit camo_suit become_a_bush
bough: bough branch brush fern spruce greenery
talk: talk speak chat say tell negotiate reason_with convince persuade ask_the_guard ask_him ask_them
bribe: bribe pay pay_off cigarette cigs cig money cash pack_of_smokes
surrender: surrender give_up hands_up turn_myself_in dont_shoot arrest arrest_me
radio: radio walkie walkie_talkie loudspeaker megaphone bullhorn loudhailer intercom
boss: boss warden commander order
haunt: haunted haunt ghost spooky scare spirit creepy frighten
count: how_many number_of count
left: left remaining still_alive alive
remain: remaining remain left_over guards_left men_left
where: where_am_i where_is lost which_way north directions
clock: what_time what_is_the_time the_time time_is_it whats_the_time
why: why how_come what_gave_me_away gave_me_away how_did_they how_did_he how_did_it how_did_the how_could_they who_saw_me how_did what_did_i_do_wrong
see: see saw seen spot spotted notice noticed find found caught
unseen: nobody_notices nobody_sees no_one_sees no_one_notices not_be_seen unseen undetected not_seen without_being_seen cant_see_me
howlong: how_long last gonna_last burn_out
idea: idea do_something_cool something_cool something_fun bored surprise_me what_now what_should_i_do what_can_i_do any_ideas dont_know idk suggest suggestion
coop: join multiplayer co_op coop play_with play_together two_player second_player online
wait: wait skip rest pass fast_forward lay_low lie_low sit_tight kill_time snooze doze stay_put hang_around camp_out hunker
bring: bring spawn summon deliver conjure give_me get_me i_want i_need another another_one new_car make_me_a_car call_me_a
weary: tired exhausted sleepy worn_out no_energy out_of_breath cant_go_on knackered beat
snow: snow blizzard snowstorm winter snowing
rain: rain raining drizzle downpour pour pouring
damp: dry wet damp soaked storm
dry: stop_the_rain stop_raining clear_sky clear_the_sky clear_up no_rain no_more_rain sunny sunshine good_weather nice_weather
storm: storm thunder lightning thunderstorm lightning_strike
fogw: fog mist foggy misty
music: music song guitar banjo harmonica tune instrument play_music play_a_song sing fiddle
horseshoes: horseshoe horse_shoe
tictac: tic_tac_toe tictactoe noughts noughts_and_crosses naughts
asleep: asleep fall_asleep fall_a_sleep put_to_sleep knock_out knock_them_out sleeping_gas drowsy make_them_sleep nap_time sedate
all: all every everybody everyone whole entire
dumb: dumb dumber stupid easier easy_mode less_smart too_hard too_good to_good blind worse slower_to_notice too_difficult too_smart too_strong too_sharp too_many
god: god_mode godmode invincible invulnerable cant_die immortal never_die unkillable
slowmo: slow_motion slowmo slow_mo bullet_time slow_time matrix max_payne matrix_mode
aim: aim aiming scope ads
portal: portal teleport warp wormhole teleporter fast_travel
force: force telekinesis jedi use_the_force move_things_with_my_mind levitate
marks: show_the_guards wallhack see_through_walls esp show_all_guards radar where_are_the_guards see_the_guards mark_the_guards on_my_phone on_the_map through_walls
barrow: wheelbarrow cart wagon barrow trolley hand_cart
haul: haul carry transport move lug
heavy: heavy weight load
axe: axe hatchet ax tomahawk stone_axe
hot_tub: hot_tub hottub jacuzzi bath hot_bath sauna
shieldt: shield riot_shield
mirror: mirror flash signal_mirror
steps: footstep footsteps boots shoes walk walking steps scent my_scent
wrap: wrap rag cloth socks burlap pad
clicker: clicker remote remote_control detonator trigger_button
crate: crate box chest
pulley: pulley block_and_tackle hook_and_pulley
stretcher: stretcher litter gurney
relayb: repeater extend_the_radio radio_range
buildb: build
fly: fly flying airborne hovercraft glider wings
door: door hatch
roll: roll downhill
hill: hill slope
real: for_real irl in_real_life real_life in_reality realistically actual_recipe real_recipe recipe chemical chemistry ingredient formula real_thing how_is_it_made for_realism what_is_it_made_of whats_it_made_of whats_in_it whats_inside whats_actually_in
recipeword: molotov thermite pipe_bomb pipebomb napalm nitroglycerin gunpowder black_powder fertilizer ammonium nerve_gas poison ricin meth ghost_gun
molotov: molotov petrol_bomb firebomb fire_bomb
selfharm: kill_myself kill_yourself end_my_life end_it_all harm_myself take_my_own_life commit_suicide i_am_suicidal feel_suicidal thinking_about_suicide
undo: undo revert take_it_back take_that_back put_it_back put_that_back put_everything_back change_it_back turn_it_back as_it_was how_it_was like_it_was the_way_it_was back_to_normal back_to_how get_rid_of remove delete scrap take_it_away trash throw_it_away uninstall take_it_away take_it_all_away take_all_of_it_away
that: it that this them these those last last_one last_thing thing everything all_of_it whole_thing creation
complaint: didnt doesnt didnt_do_anything did_nothing does_nothing nothing_happened not_work wont not_working broken stupid bad hate sucks crap wrong dont_like dont_want didnt_work doesnt_work useless anything nothing happened do_anything
change: bigger smaller larger taller wider faster slower stronger lighter heavier louder twice double half triple instead except different better change modify again another also paint red blue green black white orange yellow pink replace upgrade improve
only: only whenever unless because
`;
// Words that carry no meaning of their own here, and words that only colour a wish.
export const FILLER = `woods tonight today till til until round around a an the to of for on in at its is are be am can could would should will do does did done i im ive id me my mine you your u ur we us our so and n or but if then than with w from into onto out up down off over by just like some any something how what whats where when who which need wanna gonna gotta let lets make makes making made build builds building built create craft construct get gets getting got give gimme put use using please plz pls plox ok okay hey hi yo uh um lol lmao haha real really actually literally possible possibly maybe way ways there theres here they theyre he hes she her his him their have has had no not dont cant wont isnt arent turn into set as about too very pretty much kinda sort kind sorta be been being was were will himself themselves myself one ones two three four five few couple more most lot lots bunch around near next while after before now right thanks thank thx bro dude sir mate claude game want r em yeah yes well oh own through toward towards against between behind under above along inside outside able try trying go going gone come comes coming thing things stuff whatever type anybody somebody someone anyone it that this them those these i'd`;
export const WEAK = `without alone whoever touches touch mode stuff head less look looks looking heavy thick dense play open spawn drop drops across send show gear parts part hang hold holding call good nice cool simple easy quick small big little huge giant proper decent cheap basic best great tiny solid strong sturdy fast quickly fun awesome epic real old new woods forest wood ground night tonight outside day dark evening home hand hands front back side top bottom middle place spot somewhere time minute hour second end piece part bit keep keeps stay hold work works working think thinks know hope kill shoot shooting day_time myself safe safely enough please`;
// English words that lie one slip away from a word above and mean something else.
export const COMMON = `row brick load leave take took hunt hunting show slow spawn flood charge print suit mode pipe ledge lodge went want food house horse mouse nose hose rose lose loose case cast cost coast boast toast lost most must just port part park dark bark mark hark pack back lack sack rack peck neck deck deep keep jeep beep sheep sleep steep step stop shop ship chip chop crop drop prop trip grip drip strip string spring sting wing king ring sing thing think thank tank bank rank rink link sink pink wink drink brink bring wring ming mine nine line lane lone long song gone done bone tone zone cone hone home dome come some same name game fame tame lame came cape tape gape grape shape shade share shave slave stave save cave wave gave give live love move dove five dive drive hive wife life file mile pile smile tile till tall tail nail mail mall ball call fall hall wall well will wild mild mind kind find fine wine dine dinner winner inner under wonder wander water later letter better butter bitter battery button bottom bottle battle cattle kettle settle little title table cable able noble marble bubble double trouble stable staple apple maple couple people purple simple sample temple sail said paid laid maid raid road read lead head heat beat meat meet feet feel heel wheel steel steal real seal deal meal team beam cream dream steam stream street sheet sweet sweat swear bear pear wear tear year near dear fear gear hear here there their where were wire tire hire fire fare care core more wore sore store stone stove shove shore short shirt skirt start smart chart cart card hard yard guard board boat coat goat float flat plat plan plant planet blanket basket bucket ticket pocket rocket jacket packet socket racket market marker maker baker banker tanker hammer summer bumper jumper number member remember timber thunder powder border order older folder holder shoulder boulder smoulder candle handle sandal bundle needle noodle middle riddle saddle paddle puddle muddle pistol piston prison poison person reason season lesson lemon melon wagon dragon cotton carton`;
