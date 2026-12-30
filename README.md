# Untitled stealth sandbox

A Three.js learning project: retrieve an archive from a small residence and escape, with first-person gunplay, an overhead view, and layered interior-wall destruction. The larger vision is a configurable planning and execution sandbox. The public name is undecided; **Door Kickers is already an existing tactical game**.

Project reference: [technical stack](tech_stack.md), [lessons learned](lessons_learned.md), and [design direction](docs/DESIGN.md).

![Loadout and planning](docs/loadout-planning.png)

## Run it

Install Node.js 22.12+ (Node 24 works), then open a terminal in this folder:

```sh
npm install
npm run dev -- --port 5179 --strictPort
```

Open http://127.0.0.1:5179. Use a desktop keyboard and a WebGL2-capable browser. This prototype has no touch controls.

```sh
npm test
npm run build
```

The production build is in `dist/`. No backend, accounts, paid services, API keys, or AI connection are needed. The game makes no external network requests once served.

### Graphics and performance

Open **Settings → Graphics**. Medium remains the default. Low, Medium and High render at 65%, 85% and 100% of the device pixel ratio, capped at DPR 2. **Performance** starts at 65%, caps the 3D buffer at 1280 × 720, turns off sun shadows and post-processing, and reduces rain and decorative impacts. At 1080p DPR 1 it starts at 1248 × 702, the same size as Low.

**Automatic resolution** defaults to Off. Target 30 or 60 FPS adjusts the 3D image during active first-person play. The target never caps FPS. The HUD stays at native size. If lowering resolution repeatedly has little effect, the controller restores detail and temporarily holds further reductions.

**Advanced graphics** controls render size, shadows, bloom, SMAA, ambient occlusion, rain and particles independently. Switching presets clears overrides. Reset graphics overrides also turns automatic resolution off. The browser saves these preferences, exposure and the stats switch locally. Only a change to WebGL context anti-aliasing requires a reload, as indicated by the settings notice. SMAA changes immediately.

Turn on **Show performance** to see recent drawn FPS, frame-time percentiles and hitches, CPU simulation and render-submission time, GPU time when supported, draw calls, submitted triangles and actual buffer size. CPU and GPU timings overlap; do not add them together. The readout clears while gameplay is paused or not visible. See [performance results and benchmark commands](docs/PERFORMANCE_RESULTS.md) for the validation workflow.

## Play

**Floorplan map:** choose **Harlow House → Custom mission** on the first screen. Start outside on **Main**, descend the central return stairs to **Foundation**, retrieve the storage archive, and return to the front walk. You can also go outside: the side yards slope down to the lake-level walk-out, and the rear deck has stairs to the patio. **M** opens the map and **F** cycles floors. Dimensions and furnishings are approximate.

Player health is the large bordered panel at the bottom left, with a thick bar and a numeric value out of 100. It turns amber at 50 health and red at 25, with explicit low-health warnings.

- First person is the default. Click the aim button to capture the mouse; Escape releases it and pauses. Click the aim button again to resume. If capture is unavailable, hold right mouse and drag to look, or use IJKL.
- WASD / arrows: move relative to the first-person facing direction; overhead movement uses world axes.
- Shift: hold to run; release to walk. Running is disabled while the M134 minigun is equipped. Hold Ctrl to creep; C toggles crouching. Both override running and reduce detection, with creeping the stealthier choice.
- V: switch first person / overhead. M: open/close a top-down tactical map; the map pauses simulation and returns to your previous play view. Scroll or use **+ / −** to zoom, drag the map to pan, use **Overview** to fit the whole playable area, or **Center on me** to find your position. In Larkwater, Harlow House is marked in amber and the **Target house** button jumps to its floor plan; the map opens at neighborhood scale when you're outside the house lot. Use **Viewing floor** to select a story or **Next floor (F)** to cycle floors (keyboard F also works).
- Left mouse: use the equipped weapon/item. Hold for automatic assault rifle or M134 fire; other weapons fire once per click. First person aims at the crosshair; overhead aims toward the cursor at eye height.
- Hold ` (the key above Tab): show everything at once: goal, compass, health, ammunition, kit and all the keys. The rest of the time the screen stays nearly empty and each part appears when it changes or matters. The top-right minimap follows you and shows your facing, current floor or street, and the known objective or extraction direction and distance. It automatically switches from the neighborhood layout to the house plan at Larkwater. **Settings → Interface** has an always-on HUD, its size, and switches for the minimap, noticing marks and the goal on the compass.
- Tab: open/close inventory (or your kit, once a map is chosen). E: open/close a nearby door, collect the archive, or free a captive (then face them and press E to have them wait or follow). Shift+Tab remains available for backward keyboard focus navigation in menus.
- 1–5: equip assault rifle, pistol, shotgun, sniper rifle, M134 minigun respectively, if carried. 6–8: grenade, flashbang, det cord, if any are left.
- Mouse wheel (first person): cycle through slots 1–8, skipping anything not carried or used up. Wheel down is next.
- H: holster to empty hands; press again to draw your last firearm.
- R: reload. Each weapon has a separate magazine, firing cadence, damage, and reload time. Reserve ammunition is unlimited; magazine consumption is configurable.
- Z, or right click while mouse is captured: toggle aim. The sniper has a scope; scroll while scoped adjusts 2×–8× zoom instead of switching weapons. Without mouse capture, right-drag still looks around; Z aims.
- **Q: take / leave cover. Hold X: peek; release X: duck back immediately.** Face a wall, crate, table or planter within 1.6 metres and press Q. Low cover allows popping up; near a tall wall's edge you lean around it. A cover banner shows whether you are hidden, peeking or blocked. Move closer to an edge if no safe peek is available. WASD, C or E leaves the stance. Tucked players cannot fire firearms. Walls and solid props provide protection through collision; flanking enemies and foliage concealment still leave you vulnerable. Map, inventory, pause, blur and lost mouse capture drop the peek. Cover does not grant damage immunity. The [player-cover preview](http://127.0.0.1:5179/scripts/player-cover-preview.html) demonstrates low and tall cover with the live camera and enemy AI.
- Left-click fires while aiming or scoped, including the first click before mouse capture succeeds. Head hits instantly eliminate a guard with every weapon, suppressor, velocity, and projectile choice. Body hits retain configured damage and wall obstruction still applies.
- Right and left mouse buttons are handled independently: keep right held while clicking left to fire a pistol or another single-shot weapon. Releasing right does not cancel held left-button rifle fire.
- B: detonate placed charges while the mission is running.
- Return to the green ring to extract.
- **Middle-click** or press **O** to strike with the equipped firearm. You can rebind **Melee strike** in Controls. Mouse 4 also works if your browser allows it. In first person a rifle swings stock-first at close range or in empty space. The player jabs with the muzzle when the nearest surface under the crosshair is more than 1.12 m away and within the 1.6 m reach. Keep the target under the crosshair until contact. Both moves take 0.65 seconds and use no ammunition.
- For practice, enable **God Mode** above **Start the mission** when choosing your kit. Guards still react and shoot, but you take no damage and cannot be arrested. Other objectives still apply. This uses the saved **Ignore player damage** rule and marks the run as assisted.
- Space jumps. P pauses or resumes. Changing browser focus automatically pauses.
- Scroll over the overhead scene: zoom.
- Intel pulse: open the map with **M**, then spend $250 from its controls to reveal every guard for ten mission seconds across all floors. Its timer pauses while the map is open; an active pulse cannot be purchased again until it expires.
- Sandbox rules: change the simulation live. They are in **Settings → Sandbox**; those marked ↻ apply from the next mission. Everything else is chosen on the way into a mission: goal, guards and **Difficulty** (Easy, Normal, Hard, or each part under Advanced) on Choose objective; way in, weather, teammate, challenges, support funds and map intel on Plan operation; cheats on Choose kit.
- Rules persist in browser storage, with validated JSON import/export for sharing.

Wall breaching is part of the regular retrieval mission, with guards on patrol. Deploy normally and enter through the courtyard door, then breach the pale partition dividing the West Gallery from the Archive. Alternatively, choose **Way in → West Gallery infiltration** on the Plan operation screen to start beside that partition in the same mission; this changes only your starting position, not guards, ammo, or difficulty. Shoot a patch to strip its front drywall, expose timber, break the framing, and clear the rear drywall. Sweep the opening wider and lower to make a walkable breach. A hole at eye height allows sight and shots but leaves lower collision intact. After bullets, tools, or blasts break wall pieces, any pieces or clusters disconnected from the floor and solid structure take full damage and disappear. Side or top connections can still support a piece; corner-only contact does not. New deployment rebuilds all walls and resets guard health. The former Breach lab preset and launch buttons have been removed; its unchanged saved settings migrate back to Recommended on reload.

Every visible setting is connected to this prototype. In overhead/map views, normal guard visibility requires proximity and line of sight; live tracking reveals positions through walls, and patrol-route intel is independent. First-person guards use normal 3D wall occlusion; use the map for tracking intel. Floor-plan intel currently controls the reference grid and room labels; overhead geometry remains visible. Fog reduces guard sight to 60%, rain to 85%. Damage immunity prevents health loss without removing suspicion. Walking through walls still respects map boundaries. Gunfire alerts nearby living guards for five mission seconds, turning them toward the shot source. Once suspicion fills, guards with sight of the player fire back. Damage and self-damage from equipment are configurable.

## Loadout and equipment (0.3)

Choose **Day**, **Dusk** or **Night** under **Custom mission → Time of day** before deploying; the designed missions set their own. Electric fixtures light interior rooms. Daylight fades with distance from windows and is blocked by walls; sunny days add directional patches of sunlight through window openings. At night, window light is faint. Open **M → Cut building power** to extinguish all building electric lights for that deployment. Sunlight and battery-powered goggles continue working; a new deployment restores power. The tactical map remains readable during a blackout.

Darkness reduces guard detection range according to the player's local lighting, while nearby targets remain detectable. Your worn optics do not improve the guards' vision.

**Night vision goggles** and **Thermal goggles** are carried equipment with one worn vision slot. Select a starting device in planning, use their **Put on / Take off** inventory buttons, or press **N** for night vision and **T** for thermals. Activating one replaces the other while keeping your firearm and ammunition ready. Night vision amplifies dark areas in green; thermals show visible warm bodies against a cool environment, with ordinary wall occlusion. Goggles are reusable. The [lighting development preview](http://127.0.0.1:5179/scripts/lighting-preview.html) compares a window room and a windowless room under sun, night, power cuts and both optics. Lighting uses an architectural light-field approximation rather than full global illumination; structural light-field geometry is generated on scene creation.

### Guard communication and response

Guards now use articulated procedural bodies with separate head, chest, stomach, left/right arm, and left/right leg hit capsules. The visible pose drives firearm and melee targeting, including wounded guards on the ground. Headshots remain lethal; chest hits depend on the gun, the ammunition and the guard's armor (see [Ammunition and armor](#ammunition-and-armor)).

When guards engage you, they face you, raise their arms and aim a visible pistol at your current eye height, including crouching and different floors. Arms stay raised between shots; recoil, muzzle flashes and tracers come from the held weapon. One wounded arm leaves the healthy arm firing alone. Losing sight, holstering, stun or incapacitation ends the aiming pose. The NPC reaction preview also has an **Aim / fire preview** toggle.

Mobile guards who survive a hit retreat toward nearby reachable cover, preferring solid protection over foliage. They crouch while hiding, occasionally rise or lean out to return fire, then duck back. Their exposed head, torso and arms remain hittable. Wounds increase shot spread, with greater damage and arm injuries worsening accuracy; missed shots no longer automatically damage the player. Planters offer visual concealment above their solid base, while walls and solid props stop incoming fire. Guards re-evaluate broken cover and newly seen threat positions. With no usable cover they retreat away; incapacitated chest/stomach casualties retain their downed behavior. New deployments clear wounds and cover state. See the [live wounded-cover development preview](http://127.0.0.1:5179/scripts/cover-preview.html) to watch the actual behavior, freeze a peek, or break its cover.

- A surviving leg hit causes a persistent limp and reduces movement to 48%; both legs injured reduce it to 25%.
- A surviving arm hit bends the wounded arm and brings the opposite hand across to support it. Firing slows from 0.8 to 1.8 seconds between shots; two wounded arms prevent firing.
- A surviving stomach hit drops the guard, who curls and rolls onto a side. A chest hit staggers the guard, and once enough damage adds up they drop into a ragdoll. The Guards rule **Graded chest wounds** turns this off, so one unprotected torso hit always drops a guard. Being dropped incapacitates for the rest of the deployment and does not count as a kill by itself.
- **Heavy rounds** (50 damage or more on arrival: the 8.6 Blackout, full-size rifle rounds, slugs) put anyone down with one hit that gets into the torso, except with solid core. They cannot shoot, and they bleed out 12 to 30 seconds later, which does count as a kill. When armor stops a heavy round, or a solid core passes clean through, the guard drops to a knee, winded, and cannot shoot for 2.5 to 4 seconds.
- An arm held in front of the chest or head does not stop a round: it carries on into the body behind, unless armor there stops it.
- A headshot drops the guard near the hit location: the legs give way within about half a second and the body topples, partly the way it was hit and partly by its own balance. Any other lethal damage also produces a ragdoll. Surviving incapacitated guards remain damageable and discoverable by teammates.

Ragdolls use a fixed-step particle/joint solver with gravity, distance/bend constraints, knees that bend only forwards, contact friction, and collisions against remaining walls, floors, closed doors, intact glass, props, and map boundaries. They fall when floor support is destroyed. Pause freezes bodies; a new deployment clears injuries. This is a lightweight procedural foundation: bodies do not collide with each other or the player, and there are no production skinned models, directional joint limits, or recovery animations yet.

For development, open [NPC reaction preview](http://127.0.0.1:5179/scripts/npc-preview.html) while the Vite dev server is running. **Apply hits** compares healthy, leg, arm, stomach, chest, and head reactions; **Reset bodies** repeats it. The preview uses the same body solver and meshes as the mission.

**H holsters your held item into empty hands; H again draws your last firearm.** Inventory also has **Holster · empty hands**. Carried weapons alone do not count as brandished: guards react to the item currently in your hands. Firearms, melee tools, and explosives count as armed; a med kit or door picking gun does not.

Guards recognise you faster the closer you are, and faster still when they are already searching. Bumping into a guard gives you away even from behind, though you can creep close enough to use a knife. **Guards recognise you faster up close** under Difficulty → Advanced sets the strength; 0 turns all of this off.

Once a guard identifies you through normal sight and suspicion, it radios your observed location to all living guards. Guards pursue that last reported position, route around walls, open authorized doors, and use stairs between stories. Losing sight does not give them your live position: they search the reported area and eventually resume patrols. Gunfire draws nearby guards to investigate its source when gunshot alerts are enabled.

An armed player is pursued and fired on when visible through a clear line of sight. For an unarmed player, a nearby guard stops and initiates **detention**. Other guards approach the detaining guard at 45% of patrol speed. Guards sprint after an unarmed player, though never as fast as you can run. **A guard who holds you for about two seconds arrests you, and the mission ends.** While held you move slower and cannot push through that guard, and a bar on the warning fills up. To break free, run early, draw a weapon, or stun the guard; the hold then wears off over a few seconds. Turn off **Guards can arrest you** under Difficulty → Advanced for the older detention that never ends a mission (players in God Mode cannot be arrested either way). The debrief's **Retry** replays the same guards with your current kit. A visible weapon immediately changes the response to armed pursuit. Hiding a weapon again changes the current response back to unarmed pursuit/detention.

Guards visually discover incapacitated teammates (including stunned guards) and damage to walls, floors, windows, and doors. Discoveries require visibility and trigger backup/investigation at that location, rather than revealing where the player is. A guard surviving damage immediately radios for backup even with gunshot-noise alerts disabled. Dead or stunned guards cannot transmit. Radio calls appear above the controls; a separate banner identifies active detention. Sight cones use red for pursuit, amber for detention, blue for gathering backup, and purple for investigation/search.

### Missions

The game asks for the building first, then what to do there, then your kit. The Harlow House has three designed missions; every building can have a custom one:

1. **The Ledger** (dusk, 3 guards): take a ledger from the bedroom wing.
2. **The Guest** (night, 4 guards): bring a captive out of the lower level to the lakeside lawn.
3. **Closing Time** (day, 8 guards, two in rifle plates): clear the house and leave by the front door.

Each sets its own goal, guards, armor and time of day. The way in, your kit, the weather and the challenges are yours. The guards the briefing describes are always there; the rest change every time. **Custom mission** is the open sandbox: any goal and guards, in the building you chose. Buildings without designed missions go straight to it.

### Goals, challenges and results

In a custom mission, pick a **Goal** on the briefing or planning screen:

- **Retrieve the archive:** take it and get out.
- **Rescue the captive:** they are held in one of the rooms ringed on the plan. Free them and lead them to extraction. They walk the path you walked, stoop when you creep or crouch, and draw guards who see them. Your bullets, blasts and fire can hurt them; if they die, the mission is over. Guards never shoot them.
- **Clear the building:** every guard down or surrendered, then get out.

**Challenges** are optional: kill nobody, never be identified, or a time limit. Breaking one is noted, but never ends the mission.

A finished mission shows each result beside your best for the same map, goal and number of guards. There is no overall score. Bests are kept in this browser, separately if you used a setting that takes the guards out of the game ("Ignore player damage", "Walk through walls", or suspicion, patrol speed or incoming damage at 0).

### Drawing a route

Click the floor plan on the briefing to draw a route from your way in. It follows doors and stairs, and carries on when you switch floors. Click a point to choose it, drag it to move it, and pick what to do there: move, wait, breach or flashbang. After a breach the line goes straight on, because you are making your own way. Red dashes mean there is no open way through.

In play, the tactical map (**M**) and the overhead view show the route and your next point. It is a guide: you still do the walking, and **Skip this point** moves on. The results show your plan in pink and the way you really went in white. Each mission keeps its own route in this browser.

### Bringing a teammate

Set **Team** on the briefing to bring one person. **Holds fire** means they stay quiet until you shoot or somebody is found, and hide when a guard is about to see them. **Shoots on sight** means they open fire on any guard they see. Guards look for them as they look for you, and can wound or kill them. That does not end the mission. Guards they kill count as yours, also for the "kill nobody" challenge.

A second tab beside "Your route" draws their route. At a point marked wait, breach or flashbang they stop until you say so. Without a route they come with you.

| Key | Order |
| --- | --- |
| **G** | Go on to the next stop, or hold where they are |
| **Y** | Follow me, or stay |

Both work with the map open. The corner panel shows what they are doing. They pick locks, carry two flashbangs and a sidearm set up like yours, and don't shoot through you. If you are being arrested while they follow you, they come to help. At the exit the mission waits for them, unless they are down or can't get to you.

### Ammunition and armor

Each named gun fires a real cartridge. `src/calibers.js` holds one published load per cartridge, with a link to its source, and barrel length adjusts its speed. `src/ballistics.js` turns that energy into damage. How many hits a guard takes is **game balance, not medical or ballistic fact**.

- **Guns:** guards carry a pistol, or a submachine gun fired in short bursts; armored ones more often have the latter. Each submachine gun round does less harm than a pistol's. Set **Their guns** on the custom mission screen to choose.
- **Armor:** one guard wears armor by default, a vest in some missions and plates in others; the briefing says what to expect. Change **Armored enemies** and **Armor worn** in planning. A slim vest (bare head) stops handgun rounds. Rifle plates (helmet and pouches) stop most rifle rounds, but not standard .338, .300 Norma, .50 or 6.8x51. Armor wears out as it is hit, and never covers the head or limbs.
- **Ammunition:** solid core beats armor one level up, for less damage. Hollow-point does more damage but loses a level. Standard sits between.
- **Subsonic** is quieter and weaker. .300 Blackout and 8.6 Blackout have heavy subsonic loads made for it, so they lose the least. The 8.6 load also opens up wide, so one to the chest still drops an unarmored guard.
- Every weapon card in planning shows the chest hits needed against each kind of armor, for the model and ammunition chosen.

### Maps and penetration

Set **Guards (0–8)** for a custom mission on the Choose objective screen. The selected count applies when you deploy and is saved with the sandbox rules. The current maps each supply eight patrol routes.

**Meridian Lodge** adds two stories, twelve rooms plus stair halls, central and cross hallways, glass windows, locked doors, and an upstairs archive. Choose it on the first screen. **West stair hall · inside** starts beside the stairs; **Front approach · locked entry** starts outside. Walk up the west stairs, turn east along the north landing, and enter the upper central hall to reach the locked archive. F opens the tactical map and switches its displayed floor; M returns to play. The ordinary guard count is preserved, with guards distributed across stories.

**Fenwick House** is a ranch house over a walk-out basement. Choose it on the first screen. Start on the front walk and climb to the foyer, or start in the back yard and go down through the sunken patio under the deck. The archive is in storage on **Foundation**.

**Larkwater** is a lake neighborhood with Harlow House in it. Choose it on the first screen, then a goal, as for any building. On the plan screen, pick where to start from the list or by clicking a mark on the neighborhood map. Every arrival (including the front walk) is also an extraction point: finish your objectives and leave through any of them. The tactical map marks all exits; the minimap and compass guide you toward the nearest available exit after the objectives are complete. If guards see you outside, some come after you and the rest hold the house. The ones who went turn back after a while and stand watch. The other houses are closed, and a teammate cannot come along yet. For a stroll with nobody about, choose **Goal → Look around**, and pause to leave.

**C toggles crouching. Ctrl holds creeping.** Both use the creep-speed setting. Crouching lowers the camera and collision body, allows low breaches, reduces suspicion gain to half of walking, and reduces detection range to 80%. Creeping reduces suspicion gain to a quarter of walking and range to 65%; you can creep while crouched. Running cannot override either posture. Standing is refused if there is not enough headroom.

Shoot a pane or strike it within reach with an axe or crowbar to shatter it. Grenades, flashbangs, and Molotovs can be thrown through intact glass: the pane shatters and the item keeps flying. Glass alone does not trigger the item's explosion, flash, or fire. Walls, closed doors, and the window sill/frame still obstruct throws. Intact glass permits vision, blocks character movement, and does not protect against blasts. After breaking a window, approach and press **E** to climb through the opening. Upper-story windows can lead to a fall. Windows and their actual wall openings exist on both floors.

Buildings now have physical ceiling panels, including roof caps and lower-floor ceilings with open stair shafts. They block sight, shots and body clearance, and can be breached. Ceiling panels hide in overhead/tactical cutaways so rooms remain visible. E selects the nearest visible door/window with a facing preference; window traversal checks lateral alignment, clearance above the sill, the entire vault path and a safe standing/crouched landing. Upper windows warn when the ground outside is lower. Harlow's stairwell window has no level landing and directs you to the nearby front door. The [Harlow window preview](http://127.0.0.1:5179/scripts/window-preview.html) lets you inspect each opening and the real ceilings. The primary-bath window (over the tub deck) and the great-room east window (behind the sectional) are not climbable either. The other 13 windows are checked in both directions, standing/crouched and slightly off center; level landings are also tested repeatedly with physics running.

Equip **Door picking gun** in Tab inventory, close inventory, aim at a nearby locked door, then left-click. This reusable placeholder immediately unlocks and opens the door without damage or a noise alert. E opens unlocked doors normally. Existing saved kits gain the new tool automatically.

The upper floor has independently damageable particleboard sheet panels (24 health) over much larger trusses (80 health), compared with 1-health drywall and 4-health wall studs. Floors stop sight, shots, movement, and blasts between stories until breached. A floor opening removes foot support, so characters fall through when neither a panel nor a truss remains underfoot. Explosives can now breach exterior masonry on every map; bullets, axes, and crowbars cannot directly damage it. The normal destruction toggle controls walls and floors. Damage and support checking remain abstract game rules rather than a structural simulation.

On the first screen, choose **The quiet house** or **The long house**. The long house adds three successive drywall-and-timber partitions, an inspection corridor around their south ends, and the regular archive retrieval objective with guards. Map selection persists separately from rules and applies when you deploy.

For a direct comparison, choose **The long house** as the location, then **Way in → West Gallery · face three partitions** on the Plan operation screen. You start facing east through all three walls. Select your firearm and projectile, deploy, and shoot. The message reports how many interior walls were hit; press M for the top-down map or walk around the south ends to inspect the exit-side damage. Tab changes ammunition in the field. Use **Sandbox rules → New deployment** between comparisons to restore intact walls. You can set patrol speed to zero for repeatable guard positions; guards and other settings remain configurable.

How far a round goes depends on the gun, the ammunition and what it meets. Each gun has a penetration budget (`src/kit.js`), and each material takes some of it per centimetre (`src/materials.js`). Damage falls smoothly as the budget is used up. **Solid core goes furthest and hollow-point least**, and subsonic rounds go a little less far. Drywall barely slows a round, studs and people slow it a lot, and masonry stops all but a .50. Existing holes offer no resistance.

Furniture is made of the parts you see (`src/furniture-makeup.js`), so a shot between table legs passes. A nightstand stops pistol rounds, a full bookcase stops everything but a .50, and a washing machine stops pistols and light rifles. Sofas, beds and open tables hide you but do not protect you, and guards' rounds follow the same rules through furniture. The figures are estimates: published tests exist for drywall, not for furniture.

### Moving things

- **Kick a door:** face a shut door and press **U**. It flies open, hurts whoever is behind it, and is loud. A lock takes three kicks.
- **Push furniture:** face a loose piece and hold **U**. Heavy pieces move slowly, and walking backward drags them. Built-in and very heavy pieces stay put.
- **Tip a table or bookcase:** tap **U**.
- A fallen body or shoved furniture behind a door holds it shut for a while. Guards push past in the end.
- Grenades bounce and roll, so they can be banked round a corner. Furniture shields you from a blast according to what it is made of.

The page opens on the first of four steps: **Choose location**, **Choose objective** (a designed mission, or your own), **Plan operation**, **Choose kit**. **Start the mission** is on the kit screen. The top of each screen shows where you are.

On the Plan operation screen, **Choose kit** opens a bench with everything you carry laid out on it. Click a thing, or its name, to set how many you bring; click a gun to set its ammunition, speed and suppressor, and **Swap weapon** on its mat to compare it with the others in the armoury. Way in, weather, teammate and challenges are on the Plan operation screen; **Custom mission** has the goal, time of day, guards and armor. Your planned kit is saved in browser storage separately from the sandbox rules. Gear is already owned and does not consume support funds. Guards remain part of the same mission.

During play, **Tab** opens and closes the carried inventory. Equip an item or weapon, adjust its suppressor and ammunition, then close inventory and left-click to use it. **E** interacts with the world. Inventory pauses by default; a sandbox rule can keep the mission running. Opening inventory preserves consumables and magazines. Press **Refill equipment and cash (debug)** to refill all equipment to maximum quantities and restore support cash to **$10,000**, as often as you like. This is a temporary debug aid. Restock does not refill firearm magazines or change your saved deployment loadout. Planning a new deployment rebuilds the stage and restores the quantities you selected before it.

- **Assault rifle, pistol, shotgun, sniper rifle, M134 minigun:** distinct magazine sizes and firing behavior; a pistol fires as fast as you can click, and climbs more the faster you go; the shotgun fires multiple spread pellets. The sniper has adjustable scope zoom. Press **5** to equip the M134: hold left mouse for rapid automatic fire from its 300-round belt, with a 4.5-second reload. Its six-barrel model rotates while firing. You can walk and creep with it equipped, but cannot run; switching to another weapon restores held-Shift sprinting. These are prototype balance values.
- **Suppressor:** selectable on every weapon; reduces game alert distance and sound volume. Subsonic additionally reduces alert distance and damage. These are simplified hitscan modifiers, not a physical ballistics model.
- **Projectile types:** standard has medium penetration; hollow-point does the most body damage where there is no armor, but armor stops it more easily and it has the lowest wall and door damage; solid core trades body damage for beating armor and for the greatest penetration through drywall, timber, wooden doors, and multiple guards. Firearm and velocity also affect penetration. Masonry and props stop rounds. Live ammo changes preserve the remaining magazine count.
- **Med kit:** restores 50 health, capped at 100; kept if you are already healthy.
- **Knife:** equip in Tab inventory, close inventory, then left-click within melee range. An attack from behind kills silently without a noise alert or an injury call. Front attacks deal 55 damage and can trigger backup calls. The knife is reusable; the body can still be discovered visually.
- **Breaching axe / crowbar:** reusable close-range tools. Both can open doors and strike walls; the axe is stronger and louder.
- **Det cord:** an abstract placed breaching charge. Aim at a nearby wall, floor, or door to place it; B detonates placed charges. Clears nearby partition pieces and produces a local blast.
- **Claymore:** a directional, guard-triggered proximity trap with a short arming delay.
- **Grenade:** a thrown, fused blast with 220 base damage throughout the inner 1.5 game metres, falling to zero at 4 metres. At default blast strength, unshielded full-health guards within 2.5 metres die from one grenade. Blast strength still scales damage. It can also destroy nearby doors and partitions, and can hurt the player when self-damage is enabled. Walls and closed doors block damage from that blast, including a partition or door destroyed by the same explosion. Cover is checked at detonation, from the grenade to the character: open doorways and existing breaches let the blast through. Decorative concealment does not provide blast protection. Later explosions can pass through a newly destroyed wall.
- **Flashbang:** a thrown stun effect for guards with line of sight. Nearby players looking at the burst also get a brief visual flash.
- **Molotov cocktail:** creates a temporary fire patch that damages nearby guards and, when enabled, the player.

Explosives and fire can hurt the player; configure self damage in Settings → Sandbox, or turn on God Mode on the kit screen. Equipment effects are deliberately coarse game systems. There is no crafting, real-world deployment modelling, structural collapse, or supply economy yet.

Wooden doors have 120 durability by default. Bullet hits accumulate damage, darken and crack the door, then break it into temporary splinters. Destroyed doors stop blocking movement, vision, and bullets, and cannot be closed again. New deployment restores them. **Breakable doors** toggles damage; **Door durability** sets their health on the next deployment. Bullets that break a door still stop unless their ammo can penetrate. Axes damage doors, crowbars pry them open, and placed charges can destroy them. Door destruction currently removes the whole leaf rather than making local bullet holes.

## Learn by changing it

1. `src/scene.js`: scene, orthographic camera, lights, geometry, materials, shadows, and render loop output. Change a material color or the camera position first.
2. `src/maps/courtyard.js`, `src/maps/partitions.js`, `src/maps/lodge.js`: walls, doors, rooms, props, objective, extraction, and patrol paths in metres. Try moving a wall or adding a prop.
3. `src/simulation.js`: movement, collisions, vision, suspicion, mission state, and interaction. Pure JavaScript with no rendering dependencies.
4. `src/rules.js`: one schema for defaults, settings UI, difficulties, and imported-value validation.
5. `src/main.js`: interface, keyboard input, persistence, and connecting the simulation to rendering.
6. `src/destruction.js`: layered wall geometry and 3D ray/box intersection. The same piece state drives the visuals, bullets, collision, and sight.
7. `src/weapons.js`: firing, hit resolution, damage, noise alerts, ammunition, and reloads. `src/audio.js` synthesises the original gunfire sound.
8. `src/kit.js`: weapon/item catalog, loadout validation, carried inventory, and magazine preservation. `src/menus.js` builds the loadout bench, the armoury and the in-mission inventory; `src/kit-view.js` draws them in 3D, `src/bench-layout.js` decides where things lie, and `src/kit-stats.js` works out the figures shown.
9. `src/equipment.js`: tool use, charges, thrown items, traps, flash, and fire. `src/combat.js` shares damage, alerts, and obstruction checks.
10. `src/missions.js`: the designed missions, as plain data. Copy one to make your own. `src/objectives.js`: goals and challenges. `src/captive.js` is the person to rescue, and `src/records.js` keeps personal bests. A map lists the rooms a captive can be held in under `captives`.
    `src/route.js` holds drawn routes, `src/route-editor.js` the drawing, and `src/route-visual.js` shows them on the tactical map.
    `src/teammate.js` is the teammate: orders, fighting, hiding, breaching, and all their tuning at the top. `src/intruders.js` lists the people guards look for, and `src/walking.js` is the walk that guards and the teammate share.
11. `src/doors.js`: shared door damage and destruction state, used by gunfire, tools, and blasts.
12. `src/combat-input.js`: independent mouse-button press/release handling so firing works while the aim button is held.
13. `src/npc-body.js`: shared articulated poses, anatomical ray capsules, injury effects, and fixed-step ragdoll physics. `src/npc-shape.js` builds each guard's body from code (`src/guard-parts.js` is the person, `src/guard-suit.js` and `src/guard-gear.js` the clothes), and `src/npc-visual.js` draws it in those poses.

Art is procedural geometry created in this project. The rendering factories are the replacement boundary for future GLB assets; collision and mission data stay independent. No external models, fonts, textures, or sound files are included. No new dependencies were needed for the first-person/destruction milestone.

See `docs/DESIGN.md` for the vision, map-import path, and next milestones. Dependency licensing is recorded in `THIRD_PARTY_NOTICES.md`; original project code is not assigned an open-source license yet. Choose a license for your own game code before inviting reuse.

## Current limits

This is an early prototype, not the complete design. Guards patrol, share sightings, investigate damage and casualties, pursue last known positions, gather for detention, and use a coarse dynamic walking grid. They do not coordinate formations or model a complete arrest procedure. Interior partitions use coarse rectangular drywall tiles, segmented timber studs, and plates; they are a gameplay approximation. Exterior masonry resists bullets and tools but can be breached with explosives. Doors have whole-object damage, cracks, and break effects; they do not have localized holes or physical hinge simulation. No building collapse, armor, seasons, injuries persisting across deployments, teams, map editor, AI generation, saved campaigns, or gear economy yet. First-person movement supports crouched-height collision, stairs, outdoor slopes, jumping, window climbing, and falling through breaches. Assets and animations remain intentionally simple.
# DoorKickers

