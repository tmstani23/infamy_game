# Gameplay and design

Status key: **Settled** = agreed. **Idea** = suggested, not agreed. **Open** = still to decide.

## Setting and goal (Settled)

- 1870s Japan, around the era of *The Last Samurai*: swords still on hips, old order breaking down.
- You rise from nobody to clan leader by building wealth, power and force.
- Tone: dark, lantern-lit nights in the city.

## Game shape (Settled)

- One shared, persistent city per server: **50 to 100 players** plus bot clans.
- Single player is the same game with the city filled by AI bot clans.
- **2-week seasons**: everything resets at the end of a season except cosmetics.
- Aimed at **20 to 40 minutes a day**; playing longer is allowed but pays off less.
- Anti-grind rules:
  - Raids need a **War Lantern**; cost and carry limit: [businesses and raids](business_raids_plan.md#4-raiding-a-rivals-business-war-lantern).
  - Diminishing returns on infamy and money after a daily share.
  - Crew caps come from property held, and each extra crew member costs more to hire.
  - Raids only in a fixed night window.
  - Heat, plus an **underdog bonus** against the leaders.

## Clans (Settled)

- A clan is **1 to 5 players** sharing territory and a treasury. The boss sets each member's cut.
- Bot clans fill empty territory.

## Starting paths (Settled)

The start menu selects Yakuza (inn), Kuroda (izakaya) or Shinobi (village) and the mode before the simulation starts (built 2026-10-22). The other two clans become rivals, using one fixed rival profile (difficulty choice removed 2026-12-01) without resource bonuses. Choices persist for New game within the browser session; test presets bypass the menu. Switch clans next season. All paths compete on the same infamy board.

- **Yakuza**: starts in town. Ronin hero, thugs and brutes. Strong at holding territory and income.
- **Kuroda** (built 2026-10-22): izakaya HQ, spear-and-shield leader and exclusive spearmen. [Hero kit](combat_spec.md#kuroda-leader-kit-tim-2026-10-22); [recruit rules](crew_recruiting_plan.md#kuroda-spearman-tim-2026-10-22).
- **Ninja clan**: starts in the ninja village in the forest. Ninja hero, cheap ninja crew. Strong stealth raids and assassinations, harder to hold big territory.
- **Gaijin gunrunner** (later): starts at the foreign docks. Mercenary hero, cheap riflemen and explosives.
- Non-ninja players can hire ninjas by earning the ninja village's favour through jobs.

Normal starts (Phase 3D, 2026-10-21): each clan has **200 ryo**, **one matching recruit** (one thug for Yakuza/Kuroda; one ninja for Shinobi), and **only its HQ owned**. The opening crew display is **1/3**; base capacity stays three. Clan selection and rich bot test setup: [test switches](test_params.md).

Ideas not taken up yet: Bakuto gambling gangs, a merchant house, a specific Western nation for the gunrunner (British, American, French or Dutch).

## The city (Settled)

- About **6 districts** of about **8 blocks** each. Districts contain blocks, blocks contain businesses.
- Buildings are enterable, in the spirit of Project Zomboid. Interiors come from **type templates**, so a large city does not need every room hand-built.
- **Businesses**: current purchasable roster and balance in [businesses and raids](business_raids_plan.md#1-owning-a-business).
- Own every business in a block for a **block bonus** and your clan banner; own a whole district for a bigger bonus.
- **Real estate**: houses, storehouses, shrines and abandoned lots are bought with money, not raided.
  - They pay rent and can each be searched once for random loot.
  - They can be converted into a safehouse, storage or a crew hideout.
  - Property in a rival's block gives a foothold and counts toward block control.
  - Prices rise in busy and contested areas.
- **Forest outskirts** ring the town: no police and no heat, bandit camps, smuggling routes, rare loot, and buildable secret hideouts. The ninja village is deep in the forest.

## Taking and holding businesses (Settled)

- Businesses are taken only by **night raid**.
- Held by stationing crew there. Stationed crew defend automatically while the owner is offline.
- A held business pays protection each cycle, plus a bonus when the hero visits.
- A business just taken stays **contested** for a counter-attack window.
- Lost when a rival raids at night and holds the back room.

## Fighting and heat (Settled)

- Fighting can happen any time: street fights, ambushes, hero duels.
- In daytime there are witnesses, heat rises fast and police arrive quickly.
- Only business capture is restricted to night raids.
- Police: heat tiers, arrests, bail and bribes; see `docs/police_spec.md`.

## Raids (Settled)

- A raid squad is the hero plus up to **about 6 crew** and needs a War Lantern.
- Scout first with a lookout.
- Defenders are stationed crew plus guards. AI runs them if the owner is offline; the owner can join live.
- **Win**: hold the back room for 30 seconds. **Lose**: hero knocked out, or time runs out.
- Crew at 0 HP go down; executed = dead (rehire), otherwise carried to the hospital (`docs/combat_spec.md` H, 2026-10-17). The hero is knocked out, not killed.

## Controls (Settled)

- WASD hero, Q/E/R/F abilities toward the mouse, RTS mouse control for crew. Every key: `docs/controls.md`.

## Weapons (Settled)

Noise versus power is a choice on every raid.

- **Swords, clubs**: melee.
- **Knives**: fast, silent, throwable.
- **Bows**: silent ranged, no heat.
- **Revolvers, rifles**: strong, slow to reload, loud (heat).
- **Explosives**: black powder bombs and early dynamite. Breach walls, area damage, huge heat, friendly fire.

## Hero and crew (Settled)

- You control one hero with **4 abilities**, roaming the city GTA-style, and command a crew RTS-style. Each crew member has **1 to 2 abilities**.
- Crew types: **Thug, Swordsman, Rifleman, Brute, Lookout, Archer, Demolitions, Ninja**. Knives come as a perk.
- **Ninja**: invisible until it strikes, climbs walls, smoke bombs, shuriken. Expensive and rare except for the Ninja clan.
- Crew are RTS units, not named characters, with no upkeep (decided 2026-10-16). Hiring venues and rules: [crew recruiting](crew_recruiting_plan.md#hiring-venues-phase-1-tim-2026-10-21).

## Hero abilities

- **Ronin** (Settled, built 2026-10-16): Iaido Dash, Intimidate, Rally, Red Lantern (ultimate). Numbers: `docs/combat_spec.md`, section F.
- **Ninja hero** (Settled 2026-10-15; ninja_leader concept):
  - Q **Smoke Step**: a short dash in a puff of smoke, then invisible for up to 5s; attacking or taking damage breaks it.
  - E **Sleep Dart**: a silent shot (no heat) that puts one enemy to sleep for 10s (3s on heroes); any damage wakes them.
  - R **Shadow Mark**: marks one enemy; your crew focuses it and it takes 20% more damage.
  - F **Thousand Cuts** (ultimate): blink between up to 5 nearby enemies and slash each.
- Rule for all hero abilities: they must not need new map or game systems. Numbers get tuned in playtests.
- **Gunrunner mercenary hero** (Open).

## Economy (Settled)

- One currency: **ryo**.
- Earned from protection, rent, loot and smuggling.
- Spent on hiring and replacing crew, property, unit-type upgrades (weapons, training), and police bribes. No upkeep.
- Upgrades for businesses and properties: guards, more income, escape routes.

## Inventory and loot (Settled)

- Built personal inventory: **24 carried slots**, separate from a **24-slot HQ stash** (2026-12-01, was 12 and 12 from 2026-11-01; old saves grow, nothing moves). Loot that does not fit a full bag falls at the hero's feet as a bundle (outdoors), and keepsakes wait at the shop (2026-12-01, replaces the 2026-11-01 rule). Three hero equipment slots are weapon, armor and accessory. `I` or `J` opens the character panel with carried items and equipment only; right-click or activate a carried item to equip, or equipped gear to remove it. Field swaps are allowed and multiplayer does not pause. At your own HQ, `H` opens the hire menu with a separate HQ stash window for item transfers. The authoritative sim rejects full, malformed or incapacitated actions and transfers outside your HQ without losing or duplicating items; storage/equipment survives hero recovery.
- Heroes start with an empty bag (2026-11-01): gear is bought or looted. The blacksmith sells grey commons; green "Fine" items are loot only (camps, rival heroes, raids, bodies). Gear changes actual combat/movement through the shared stat evaluator; crew base stats are unaffected.
- Gear definitions are centralized in `game/src/sim/gear_catalog.js`: live starter gear, six shop items/prices, green bonus scaling, loot rates/eligibility and consumable definitions. The outdoor neutral blacksmith shop (−53, −10) sells and buys gear for all clans. Green loot and bounded pending reward claims use those catalog rates; overflow can be sold automatically. Field bandages cost 25 ryo, carry two, heal 25% max HP over six seconds, interrupt on damage/movement/attack and cool down for 60 seconds. War Lantern supplies reuse existing raid commands and `clan.lanterns` price/carry rules; Shinobi cannot buy them. Fleetfoot tea and Warding incense remain inactive proposals. Gear accents show only while equipped and preserve hero/clan identity; no physical sprite variants were added.
- Loot notice (2026-11-01): gear put in the hero's bag (drops, body loot, claimed rewards; not shop buys) shows a "Looted" toast above the Inventory button (green name for Fine items) and the item icon arcs from the hero into the button, which pulses.
- Usable-item slot (2026-11-01): one action-bar slot right of F (key B) shows the first usable item carried. **Every future usable item shares this one slot and behaves the same way**: add it to `USABLE_ITEMS` in `game/src/action_bar.js`. The character page Bandage button stays.
- Each item kind has its own hero effect (2026-11-01; `render/gear_fx.js`, chosen by `item.visual.kind` in `sim/gear_catalog.js`): edge glint = common weapons, embers = green weapons, rim sheen = armor, afterimage = wraps, spirit motes = Focus charm, ground wind wisps = Traveler's charm. Greens use the same effect bigger and brighter (visualStrength 1.4): noticeable, not overpowering, never bigger than the hero's own weapon effects. Bandages and the War Lantern have no hero visual. Item descriptions state the effect. The character page shows an animated front hero preview with the real effects (`render/hero_preview.js`); hovering an equipped slot pulses its effect.
- Money is banked automatically, so it is not lost to carrying limits.
- Bulky goods have to be hauled by crew or by cart.
- The HQ stash stores items; a **fence** can sell stolen goods under later item rules.
- The blacksmith is a separate neutral, outdoor shop so all clans retain access; it cannot be bought, captured or raided. It has no interior. A Shop tag sits above its nameplate; the detail pane is a fixed size (no jitter). The shopkeeper has his own name on the unit frame, 60 HP, can't be attacked and is never scared.
- **Documents** can be looted and used as leverage (blackmail, deeds, debts).
- Dropped items (2026-11-26): drop outdoors (city street or island); a cloth bundle lies 15 minutes, then is gone. Anyone takes it with Space or a right-click on it (the hero walks over); rival bot heroes take it when they pass it. Not indoors, aboard or while down.
- Frontier merchant (2026-11-26): a market stall with a keeper on the nearest free town cell (never a building, road or site) beside the hall of each founded player town (castle too), day and night. Sells the six plain shop items and bandages at blacksmith prices (no Fine gear, no War Lantern, no frontier gear). Buys bag items at half the shop buy price (Fine items: their plain item's price), never less than the blacksmith pays (wolf and bear gear keep 90 / 120). Heirlooms never sold. Money: clan treasury. Gone while the town is ruined or empty; rival bots have none.
- Numbers live in game/src/sim/gear_catalog.js (GROUND_ITEMS, FRONTIER_MERCHANT, merchantSpot).

## Infamy (Settled)

- One clan score, **Infamy**, on a city leaderboard. There is no Prestige stat.
- Raised by territory, raids and intimidation.
- High infamy makes you a target: raiding a high-infamy clan pays more and steals some of its infamy.

## Night bandits (Settled, built 2026-10-17)

Neutral bandits roam the streets at night; their bodies carry ryo that any clan can loot. Rules: `docs/combat_spec.md`, section I.

## Future ideas

- Night bandits drop loot once inventory exists.

## Open questions

- Gunrunner hero abilities.
- Money: free hobby project, or something people pay for later.
