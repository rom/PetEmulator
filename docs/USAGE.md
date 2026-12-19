# Playing PetEmulator

Open the game in a browser (for example `http://localhost:8080/` once the
server runs, see [INSTALL.md](INSTALL.md)). Click or press a key once so the
browser lets the game play sound.

## Starting a run

1. **Play** → choose your animal, a difficulty and a starting level.
   You can start on any level that this pet has unlocked. You unlock a level
   by winning the level before it, separately for each pet and on any
   difficulty.
2. Read the **briefing**: the level name, the world, its objectives and any
   active mutators (such as *Raining Fish*).
3. Complete every objective before the timer runs out without losing all of
   your hearts. When you win, the next level starts and your score carries
   over.
4. Failing a level costs a **continue** (three per run). If you retry, you
   keep your run's total score but lose the points from that level. When no
   continues are left, or you quit, the run ends and you can enter your name
   for the **top 10** list of that difficulty.

Progress (XP, stamina, strength, wins, unlocked levels) and settings are
stored in the browser (`localStorage`). The top 10 lists are kept on the
server.

## Controls

All keys can be remapped in **Settings → Controls** (two keys per action).

| Action | Keyboard / mouse | Gamepad |
| --- | --- | --- |
| Move | `W A S D` / arrow keys | left stick |
| Look / turn camera | mouse (click the game to lock the pointer) | right stick |
| Sprint (uses stamina) | `Shift` | RB / RT |
| Jump (double jump in the air) | `Space` | A |
| Attack | `J` / left click | B |
| Special ability | `Q` / right click | X |
| Talk / use / give | `E` | Y |
| Lick, grab, carry and throw | `F` | LB |
| Trick (beg, roll over, dance) | `T` | LT |
| Ragdoll (flop dramatically) | `R` | L3 (left stick click) |
| Switch camera (follow / FPV) | `V` | Back/Select |
| Quiz answers | `1` – `4` | d-pad up, right, down, left |
| Pause | `Esc` / `P` | Start |

On **phones and tablets** a virtual joystick appears on the left. Drag on the
right half of the screen to look around, and use the round buttons for jump,
attack, special, talk, grab, trick, ragdoll and camera. Set touch controls to
*on*, *off* or *auto* in Settings → Gameplay.

On a menu, use the arrow keys or d-pad to move between buttons, and press
`Enter` or A to choose. `Esc` or B goes back.

## The pets

| Pet | Style of adventure | Attack | Special |
| --- | --- | --- | --- |
| **Gary** the Goat | Suburban vandalism with a side of tin cans | Headbutt | Rocket Ram (charged dash that sends things flying) |
| **Shirley** the Sheep | Escaping the farm, one bounce at a time | Fluff Bump | Wool Ball Roll (roll over everything); floaty jumps |
| **Mr. Whiskers** the Cat | Heists, high places and stolen fish | Claw Swipe | Pounce (long leap); jumps very high |
| **Pickles** the Kitten | Being adorable at people until they give up | Tiny Swipe | Cute Overload (humans nearby melt and stop chasing) |
| **Sir Barksalot** the Dog | Fetch quests, mail carriers and the eternal squirrel | Tackle | MEGA BARK (shockwave that scatters people and props) |
| **Biscuit** the Puppy | Zoomies, socks and finding a forever home | Puppy Pounce | Zoomies (several seconds of crazy speed) |
| **Sir Hops-a-Lot** the Frog | Ponds, flies and very, very high places | Tongue Lash | Mega Hop (an enormous leap); not slowed by water |

Each pet has its own speed, jump, power and hearts. A special ability uses
stamina. Each pet also has its own favourite food, friends, shelter and home,
so the same kind of mission reads and plays differently for every animal.

## Missions

Each level has one to four objectives. The waypoint chevron around your pet
and the yellow dot on the minimap point to the current target.

* **Find food**: collect the pet's food (tin cans, clover, fish, milk,
  bones, sausages, flies) around the map.
* **Beg for pet candy**: find the kid with the candy and do cute tricks
  (`T`) near them until they share. Candy gives a sugar rush.
* **Find a friend**: round up escaped friends and lead them to a meeting
  point. They follow you once you get close.
* **Find shelter / find a home**: reach the doghouse, the cardboard box,
  the pond, the bed or the animal shelter.
* **Escape animal control**: an officer with a net hunts you. Survive or
  reach safety without being caught. A net slows you to a crawl for a moment
  and costs a heart.
* **Run from the angry neighbour**: you have upset someone and they want a
  word. Stay ahead until they give up.
* **Deliver**: pick up an item from one NPC (`E`) and bring it to another,
  such as the mailman's letter, the chef's pie or the astronaut's helmet.
* **Push**: shove a ball, a melon or a present into a target area.
* **Chaos**: break, topple, explode and launch things to reach a chaos score.
  Quick chains of mayhem build a **combo** multiplier of up to ×5.5.
* **Quiz**: find Professor Quizzleworth and answer questions with `1` – `4`.
  The questions are about animals, food and general nonsense.

## Bosses

| Level | Boss |
| --- | --- |
| 10 | **Chief Netterson & the Catch-o-Matic**, head of Animal Control. Throws nets. |
| 20 | **Farmer Fergus's MUNCHINATOR**, a combine harvester with anger issues. Throws hay bales and calls in minions. |
| 30 | **Mayor Pompadour's Mecha-Mower 9000**, a lawn mower with a re-election campaign. Fires grass clippings. |
| 40 | **THE VACUUM OVERLORD**, the megaboss. Three phases, suction, dust clouds and minions. |

Bosses charge at you. Dodge a charge so the boss hits a wall or a TNT crate
and is left stunned or tired, then attack it while it is stunned or tired.
TNT and explosive props near a boss hurt it as well.

## Scoring and progression

* Points come from objectives, chaos (with combos), tricks and ragdoll
  flips, licks and throws, and boss hits.
* When you win a level, you also get a **time bonus** (10 points per second
  left) and a **heart bonus** (250 per heart left).
* The difficulty multiplies all points: Super Easy ×0.5, Easy ×0.75,
  Normal ×1, Hard ×1.5, Super Hard ×2, Insane ×3.
* Every level you win gives your pet **XP**, more **stamina** (sprint and
  specials last longer) and more **strength** (harder hits, further throws).
  XP gives ranks from *Fresh Hatchling* up to *G.O.A.T.*.

## Difficulties

| Difficulty | Description |
| --- | --- |
| Super Easy | Slow humans, double time, three extra hearts, half damage |
| Easy | Slower humans, 1.5× time, one extra heart |
| Normal | The intended balance |
| Hard | Faster enemies, more damage, less time |
| Super Hard | Even faster, one heart fewer, tougher bosses |
| Insane | One heart, 60 % time, double damage and boss health, ×3 points |

## Mutators

From level 4 onwards, levels can have mutators (more of them in later worlds): *Low Gravity Tuesday*,
*Everything Is Bouncy*, *Raining Fish*, *Cows From Above*, *Mega Pet*,
*Pocket Pet*, *Disco Inferno*, *Butter Day* (slippery), *Explosive Melons*
and *Sugar Rush* (everyone is faster).

## Language

The game is available in **English** and **Swedish** (svenska). On first start it
uses your browser's language: Swedish if your browser prefers Swedish,
otherwise English. Change it with the flag buttons in the top-right corner of
the title screen, or in **Settings → Gameplay → Language**, where *Automatic*
goes back to following the browser. Menus change at once. Text inside a level
that is already running (objectives, people's lines) changes from the next
level.

The server operator can set the default for players who haven't chosen a
language (`-default-language sv`), and a link can force one with `?lang=sv` or
`?lang=en`.

## Settings

* **Controls**: remap any action (click a slot, press a key or mouse button,
  `Esc` cancels), restore the defaults, and change mouse sensitivity and
  invert-Y.
* **Look**: colour themes (Sunny, Midnight, Bubblegum, Retro, Carrot,
  High contrast), fur tint, UI scale, minimap and FPS counter.
* **Sound**: music and sound effects on or off, and their volumes.
* **Graphics**: quality preset (auto, low, medium, high, ultra), shadows,
  field of view and camera shake.
* **Gameplay**: language, default camera (follow or FPV), touch controls and
  player name.

*Auto* quality starts from the device's capabilities and then adjusts the
render resolution to keep the frame rate smooth. On 4K screens the
resolution is capped to keep the game fluid, and the UI scales up so it is
readable from the sofa.

## In the arcade launcher

Inside [arcadelauncher](https://github.com/rom/arcadelauncher) the menus have
an **Exit to arcade** button. Holding `Esc` (or Select+Start) also returns to
the launcher. Scores you submit show up in the launcher's hall of fame.
