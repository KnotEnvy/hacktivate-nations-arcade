# Asteroids: how to play

Turn with Left/Right or A/D, thrust with Up or W, fire with Space. Nothing slows
the ship but your own engine. Shift (or K) warps to the clearest spot, then has
to cool down.

Rocks split twice. Clear a sector and choose one of three refits.

Sectors run in a cycle of ten: two rock fields, a meteor stream, a saucer
patrol, the monolith, crystal rocks, a minefield, a gravity well, a gravel
swarm and the mothership. Each sector is announced on an empty field, and
chevrons at the edge warn of anything about to come through it.

A run always ends. The first lap is one hazard at a time. The second mixes in
another and brings elite rocks: volatile ones leave a live charge, hunting ones
steer for you. Later laps mix two, saucers lead their shots more exactly and
fire volleys, breathers shrink, and the warp, deflector and shield recharge more
slowly. From sector 45 nothing levels off.

Keep flying. From sector 4, sitting in one place, creeping, or holding a turn
and spraying brings ringed saucers that fire a fan, one more each time. Turning
for too long without letting go also jams the guns until you do. Quick aiming
left and right is fine.

Saucers: the drifter sprays, the hunter leads its shots and dodges, the thief
carries off power-ups (shoot it to get them back).

Power-ups: **R** rapid fire, **S** spread shot, **O** shield, **+** extra ship,
**B** nova bomb.

## Balance

`data/threat.ts` holds the whole difficulty curve. `testing/bot.ts` holds the
pilots it was tuned against (beginner, casual, strong).
