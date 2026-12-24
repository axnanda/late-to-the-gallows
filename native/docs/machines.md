# Machines that fight (src/robots)

| kind | what it carries | how it attacks | what tells you | what stops it |
|---|---|---|---|---|
| Hand | some have a carbine (3 / 7 / 10 / 12 by difficulty), 30 rounds, three more magazines | looks for a place that sees you, with a trunk beside it, stands still, bursts of three; after a hit all machines wait 3.2 / 2.4 / 1 / .4 s | red lamp for 1.7 / 1.1 / .8 / .6 s, the gun comes up | shoot the right arm or the head; when it is empty it walks back to its rack |
| Sentry | the heavy gun, 200 rounds | speaks, then long bursts | it warns for 5 to 2.5 s | gun, battery, mud on its glass, its slow turret |
| Hunter | some have a light gun under them, 40 rounds | circles, stops, hangs still, burst of four | red lamp, it stops | it cannot fire while it moves; anything that hits it |
| Dog | nothing, or two cans of smoke | circles, crouches, leaps, holds you down for 2 to 4 s | crouches with a red lamp | a step to the side while it is in the air, a trunk, tearing loose |
| Hornet | one charge | flies to your last place, searches, stops, screams, flies into you | rising whine and a red lamp, 2.6 to 1.2 s | shot, net, trunk, wall, shut door, a step to the side, leaves; without a link it finds nothing |
| the other Hands | nothing | take hold of you: a ridden one at any alarm, one that WARDEN steers only once weapons are free, for 2 to 4 s | red lamp first | step away, tear loose, push it over |
| Mule, Thread, Bird, the other Dogs and Hunters | nothing (a Dog without cans leaps all the same) | look, mark, stand in the way | | |

Weapons are free (`F.free`, arms.cpp) once you have fired or hurt somebody, once the people say so (`mind::drawn()`), or once the alarm has stood at Hunt for 7 / 4 / 2 / 1 s.
What one of them sees all know while the mast carries it (`Field F`, wits.cpp): last place, last way, for 150 to 600 s. Each takes a side of its own, the ring closes for all at once.
A machine without a link ends its last order with the gun down, looks round, goes home.
The hornets hang in a rack in the yard and can be broken there. Try things: `--drill=line`, `--drill=hand|dog|sentry|pod|hornet,METRES,HOW MANY`.
The models of hornet, light gun, smoke tube and rack are made in tools/cook_arms.py from boxes and turned parts: our own work.
