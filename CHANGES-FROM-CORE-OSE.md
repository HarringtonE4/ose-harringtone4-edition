# Changes from Core OSE

Everything in Eric's homebrew Old-School Essentials system (Foundry VTT 14) that works differently from the official game. Claude updates this list whenever a change is made. Things agreed but not built yet are in [THINGS-TO-FIX-LATER.md](THINGS-TO-FIX-LATER.md).

- **System name in Foundry:** Old-School Essentials: HarringtonE4 Edition (ID `ose-harringtone4`)
- **Based on:** official OSE system 3.7.0 (NecroticGnome/ose-foundry-core)
- **Repository:** https://github.com/HarringtonE4/ose-harringtone4-edition
- **Last updated:** December 28, 2026

---

## Removed from core

- **Quick-Start adventure** (compendium, its images, and the character sheet tour that used it). Not used in this version; don't design around it.
- **Welcome screen** that advertised Necrotic Gnome's paid modules, with its cover pictures and product list.
- **Translations** into 11 other languages. English only.
- **"Recommended modules"** (the official paid content modules, which only work with the official system).
- **Files for the official project's own team:** contributor lists, changelog, bug-report forms, translation service settings, developer setup files, the documentation website, and the separate "types" package.
- **In-Foundry tests** (they needed the Quench developer add-on and tested the official rules). The game's main file is now about half the size.
- **Unused pictures** (a dragon icon and the token ring's source artwork).

## Hit points

- Characters' **maximum HP = CON score + CON modifier** (a negative modifier lowers it; never below 1). Example: CON 16 (+2) = 18 HP. The Physical Training feat adds 2.
- Characters have **no Hit Dice**: the HD box is gone from the character sheet, and adding a class or levelling up never rolls HP.
- Monsters still use Hit Dice as in core.

## Saving throws

| Core OSE | Homebrew | How it's rolled (characters) |
|---|---|---|
| Death / Poison | **Death** | 1d20 + 0 (only items or effects can add to it). **10 or higher succeeds** (the DM may call a different number) |
| Wands | **Removed** | — |
| Paralysis / Petrify | **Fort** | 1d20 + STR + CON modifiers. No target shown; the DM says the number |
| Breath Attacks | **Reflex** | 1d20 + DEX + WIS modifiers. No target shown; the DM says the number |
| Spells / Rods / Staves | **Will** | 1d20 + INT + CHA modifiers. No target shown; the DM says the number |

- The character sheet shows each save's bonus (e.g. +3). Death starts at +0 for everyone.
- **Items and effects can add to any save** through effects called "Death save bonus", "Fort save bonus" and so on (`system.saveBonus`).
- Class save tables no longer matter for characters.
- The "vs Magic" (adds WIS) and "vs Poison" buttons are gone from characters' save window, and the "Bonus vs Magic" box is gone from the sheet.
- Monsters keep core OSE saves: roll 1d20, equal or higher than their save number succeeds.
- **Generate Saves (monsters):** the button is on every monster's sheet. The Hit Dice box is filled in from the sheet automatically (e.g. "3d8" becomes "3"), and an **Archetype menu** can fill in the ability scores too (see Monster archetypes below).
- **Races add to saves:** Dwarf +4 Fort, Elf +4 Reflex, Human +4 Will, Halfling +2 Fort and +2 Reflex.

## Monster archetypes

Picked from a menu in the Generate Saves window. Saves and attack bonus still come from Hit Dice; the archetype sets all six ability scores. "None" leaves the scores alone.

| Archetype | STR | INT | WIS | DEX | CON | CHA |
|---|---|---|---|---|---|---|
| Soldier | 15 | 8 | 10 | 8 | 15 | 10 |
| Caster | 8 | 16 | 10 | 10 | 8 | 14 |

- Scores that aren't listed for an archetype are 10.
- To add more, copy a block in `src/module/homebrew/archetypes.js`.

## Races

In the "Homebrew Races & Classes" compendium. Drag one onto a character. Each part can be changed in the race's own window.

| Race | Speed | Slowed from | Can't move at | Save bonus | Abilities | Extra language |
|---|---|---|---|---|---|---|
| Human | 40 | 800 coins | 1,400 | +4 Will | Sense Magic | — |
| Dwarf | 30 | 1,200 coins | 1,600 | +4 Fort | Locate Secret Doors | Dwarvish |
| Elf | 50 | 400 coins | 1,200 | +4 Reflex | Light Step | Elvish |
| Halfling | 30 | 800 coins | 1,200 | +2 Fort, +2 Reflex | Small Creature, Light Step, Missile Attack Bonus | Halfling |

- **Encumbrance, the whole rule:** at your "slowed from" weight you lose 10 speed. Every 200 coins after that, you lose another 10. At 0 you can't move. A new race uses the human weights unless it says otherwise.
- **Sense Magic:** know whether an item you hold has a magical effect (doesn't identify it).
- **Locate Secret Doors:** spend 10 minutes to locate a secret door in line of sight.
- **Light Step:** never sets off floor traps and leaves no tracks, at any speed.
- **Small Creature:** can use a larger creature as cover, for +2 DEF against ranged attacks on top of the Missile Attack Bonus (added by hand). Moves freely through Large creatures' spaces, and has advantage on checks to move through Medium creatures. Can't use Tall weapons (shows a warning).
- **Missile Attack Bonus:** +2 to attacks with ranged weapons and +2 DEF against ranged attacks (both automatic).
- Every race can be any class, except the classes made for one race. No level limits, ability score changes or infravision.
- Items and effects can still change speed ("Move (before encumbrance)") and the weight where slowing starts ("Slowed from", `system.speed.slowedFrom`).

## Classes

In the same compendium. Based on OSE's classes, as a starting point to modify. (OSE's Dwarf, Elf and Halfling classes are left out because races are separate here.)

| Class | Who | Armor | Weapons | Abilities (level) |
|---|---|---|---|---|
| Cleric | Any race | Any | Any melee | Divine Magic, Turn Undead |
| Fighter | Any race | Any | Any | The Opportunity Attack feat, and a feat at every level |
| Magic-User | Any race | None | One-handed melee, or a staff | Arcane Magic, Magical Research |
| Thief | Any race | Leather, no shield | Any | Back-Stab, seven thief skills; Read Languages (4), Scroll Use (10) |
| Paladin | Any race | Any | Any | Smite Unholy, Sense Unholy; Disease Immunity (2), Lay on Hands (2) |
| Ranger | Any race | Leather, shields | Any | Tracking, Awareness, Foraging and Hunting, Pursuit, Limited Possessions; Nature Magic (8) |
| Spellblade | Elf only | Any | Any | Arcane Magic |
| Assassin | Halfling only | Leather, shields | Any | Assassination, Poison, Disguise, four thief skills |

- **Taken out of the game:** Stronghold, Followers and Assassins Guild. No class gets them.
- **Race-only classes:** the sheet refuses the class unless the character already has that race. Change this under "Only for races" in the class window.
- **Gaining a level changes nothing by itself** except the level number, plus the things that count it (what a rest gives back). Everything else comes from the class's own list of what it gets at each level. HP, mana and saves don't go up.
- **Feats and skill levels:** the levels below let the player choose a feat, or improve a skill. A button at the top of the Abilities tab shows what's still to choose, and no window opens by itself. The game counts the feats a character has, so one dragged on by hand uses up a choice.

| Class | A feat at levels | Improve a skill at levels |
|---|---|---|
| Fighter | 1 to 14, every level (Opportunity Attack is free on top) | — |
| Cleric | 2, 4, 6, 8, 10, 11, 12, 13, 14 (no new tier) | — |
| Magic-User | 2, 4, 6, 8, 10, 12, 13, 14 (no new tier) | — |
| Thief | 2, 4, 6, 8, 10, 12, 14 | 3, 5, 7, 9, 11, 13 |
| Spellblade | 2, 4, 6, 8, 10, 12, 13, 14 (no new tier) | — |
| Ranger | 6, 11 | — |
| Paladin, Assassin | Will get feats. The levels are to be decided later | — |

- **Skill Mastery** is the ability a Thief gets for each improved skill. That skill needs 2 less on the die. Each skill can be picked once.
- **No attack bonus from levels:** every class starts and stays at +0. Feats, items and effects can add to it. (Monsters still get theirs from Hit Dice.)
- **No prime requisites.** Ability scores don't change how much XP a character earns. (The class window still has an "XP Bonus %" box to type one in by hand.)
- **Clerics cast from level 1** (core OSE: level 2).
- **Arcane casters (Magic-User, Spellblade) read spells from a spell book.** Adding the class to a character adds a Spell Book (30 coins). It must be held in the off hand to cast.
- **Clerics and Paladins need a holy symbol equipped** (5 coins). Adding the class adds one. It's worn, so it doesn't use a hand. Without it Clerics can't cast spells, and Turn Undead, Smite Unholy, Sense Unholy, Lay on Hands and Disease Immunity don't work.
- **Turn Undead** uses 1d20 and no table (core OSE: 2d6 and a table). Compare the undead's Hit Dice with the Cleric's level: lower is always turned, and 4 or more lower is destroyed. The same needs 10 or higher, 1 above needs 15, 2 above needs 20, and any more can't be turned. Then 1d12 Hit Dice of undead are affected, weakest first, at least one creature. The chat card works the numbers out for the Cleric's level. Only undead in the Cleric's line of sight are affected. Turned undead gain 5 stacks of Fear (see Fear), which ends for any that get out of sight. The chat card has a button for the DM: select the turned undead, then press it.
- **Paladin:** a holy warrior with no spells, no Divine Magic and no Turn Undead. Same XP as the Cleric.
  - Sense Unholy: while concentrating, feel undead and demons within 60 feet. The DM says what they feel.
  - Smite Unholy: the first time each unholy target (undead or demon) is hit by an attack, it takes 1d6 holy damage. Not again on the same target for 24 hours.
  - Lay on Hands: once per day, heal one character up to your Charisma score, and cure their diseases and poisons.
- **Ranger:** OSE's Ranger, with no minimum ability scores and no chain armor (core OSE allows it). Casts druid spells with mana from level 8, and needs no item to do it.
- **Spellblade:** any armor and weapons, like a Fighter, and learns spells exactly like a Magic-User. Needs double the Fighter's XP (4,000 for level 2). Can cast in armor.
- **Assassin:** OSE's Assassin. Assassination makes the target save vs death or die, if they're up to the assassin's level or Hit Dice. Against anyone higher, it does double damage instead. The save isn't changed by the assassin's level.
  - Disguise: the DM rolls 1d20 for each person who interacts with the assassin, and again each day. On 1 or lower they see through it. Take 1 off the roll for each of these that changes: class, race or sex.
- **Thief, Assassin and Ranger skills roll 1d20, and rolling the number or higher succeeds** (core OSE: a low roll on 1d100, or 1d6). The Ranger's Tracking uses OSE's chances, rounded to the nearest 1 in 20.
  - These need the same number at every level (a Thief lowers them with Skill Mastery):

| Skill | Roll |
|---|---|
| Climb Sheer Surfaces | 4 or higher |
| Hear Noise | 11 or higher |
| Hide in Shadows | 11 or higher |
| Move Silently | 6 or higher |
| Find or Remove Treasure Traps | 5 or higher |
| Open Locks | 10 or higher |
| Pick Pockets | 10 or higher (+1 for each level the victim has above 5th) |
| Read Languages | 5 or higher |
| Ranger: foraging for food or water | 7 or higher |
| Ranger: hunting | 14 or higher |

  - Pick Pockets: the victim notices if the roll misses by 5 or more, or is a natural 1.
  - Scroll Use: roll 1d20 + INT modifier. The spell's tier or higher works; otherwise the scroll is lost.
- Armor and weapon limits show a warning but never block.
- The Hit Dice and save numbers inside the class windows don't affect characters in this version. For classes that use a spell table, the numbers under the spell tiers are how many spells the class knows.

## Feats

In the "Feats" folder of the same compendium. Choose one with the button on the Abilities tab, or drag one onto a character. Only Opportunity Attack, Deadly Weapon, Spell Study, Mana Training, Acumen (once for each save) and Multilingual are offered again to someone who has them.

| Feat | What it does | Automatic? |
|---|---|---|
| Armor Specialization (Plate, Chain or Leather) | That kind of armor weighs 25% less while worn | Yes |
| Dual Wield | +2 to the attack roll of a dual-wield attack | Yes |
| Counter Attack | When an enemy critically misses you (natural 1, or a total of 1 or less), use your reaction for a free attack or reload | Reminder |
| Deadly Critical | Critical hits roll twice as many extra dice | Yes |
| Overwatch | Hold an attack until someone enters your weapon's range. Lost if you take damage or are moved by force | No |
| Spring Attack | Move 5 feet and attack as a single action | No |
| Opportunity Attack | If a creature moves while in your range, use your reaction to make a free attack against it. Each extra time you have the feat gives one more reaction per round, just for this feat. Fighters get this at level 1 | No |
| Shield Bash | When an enemy critically misses you with a melee attack, use your reaction to bash them with your shield for 1d4 damage (no attack roll) | Reminder; click the feat to roll the damage |
| Shield Deflect | When an enemy critically misses you with a missile attack, use your reaction to deflect it into any creature next to you. It hits automatically for its normal damage | Reminder, with the damage |
| Reactive Shield | When you're attacked, use your reaction to raise your shield. It counts against that attack, and stays up until the start of your next turn | Reminder |
| Shield Grip | Use a weapon in both hands while holding a shield, with -2 to those attacks. Or carry something in the shield hand, without being able to attack with it | Yes |
| Shield Slam | A melee attack with your shield: 1d4 damage, and on a Hit or Critical the target makes a Fort save. A Hit gives it 1 stack of Slowed if it fails. A Critical always gives 1 stack of Slowed, and 1 stack of Stunned too if it fails. Can be part of a dual-wield attack (penalty of 4) | Yes. If the save fails, the DM presses a button on the attack card |
| Deadly Weapon | Attacks with one kind of weapon use a damage die one size bigger, up to a d12. The weapon is picked when the feat is added, and is in the feat's name | Yes |
| Keen Weapon | A natural 19 that hits is a critical. (A Graze stays a Graze) | Yes |
| Physical Training | Maximum HP is 2 higher. Once per character | Yes |
| Spell Study | Write a new spell in your spell book at no cost: any Magic-User spell of an unlocked tier. Can be taken more than once. Only offered to Magic-Users and Spellblades | Yes, it asks which spell |
| Mana Training | Maximum mana is 2 higher. Can be taken more than once. Only offered to characters whose class has spells, now or at a later level | Yes |
| Vicious Swing | Use both actions for one melee attack, with an extra weapon die of damage on a Graze, Hit or Critical | Yes, with a button under Attack |
| Brutish Shove | Use both actions for one melee attack. On a Hit, a target your size or smaller is pushed 5 feet, or 10 on a Critical | Reminder, with a button under Attack |
| Intimidating Strike | Use both actions for one melee attack. On a Hit or Critical, the target gains 1 stack of Panic | Yes, with a button under Attack, and one on the chat card for the DM |
| Intimidate | Use an action. The target makes a Will save, and has to roll your STR score or higher. On a failure it gains 1 stack of Panic | Yes, with a button under Attack. Target the creature first |
| Point-Blank Shot | +1 damage with ranged weapons at close range | Yes, with the "Close range" checkbox |
| Moving Reload | Move and reload as a single action | No |
| Dodge | Use your reaction to move 5 feet in any direction. Not in plate | No |
| Diehard | +2 to Death saves. Once per character | Yes |
| Acumen | +2 to Fort, Reflex or Will. Can be taken again for a different save | Yes, it asks which save |
| Multilingual | Learn one language. Can be taken more than once | Yes, it asks which language |
| Read Lips | Read the lips of people you can see, if you know the language | No |
| Moving Cast | You can move on the turn you start casting a spell, and while you're holding one. Only offered to characters whose class has spells, now or at a later level | No |

- **Reminders** show on the attacker's chat card after a critical miss, if the target has the feat (and a shield, for the shield feats) and was targeted. Reactive Shield's reminder shows on any attack where the 2 extra DEF would change the result, such as a Hit into a Graze. The player then presses Raise Shield.

## Fear

- **You can't do anything except move away from what frightened you** (Eric, December 28, 2026). It doesn't change DEF, and causes no morale check.
- **It ends when you break line of sight with what frightened you.** The players keep track of this and remove it themselves. The game only reminds them, with a note.
- **It starts at 5 stacks and loses 1 each round,** at the end of the frightened person's turn. Being frightened again puts it back up to 5.

- **Causes so far:** Turn Undead, and the Cause Fear spell. Both cards have a button that gives Fear to the selected token.
- **The game stops attacks and spells,** and says why. Everything else, such as moving the right way and not using a reaction, is up to the players.
- **The note** shows on the Effects tab, on the Fear icon in the token's list, and in the chat when someone gets Fear and at the start of each of their turns in a fight.
- **To remove it,** use the trash button on the Effects tab.
- **The DM can add it by hand:** right-click a token, open its status effects and find the Fear icon. The first left click gives 5 stacks. After that, left click adds a stack, and right click takes one off.
- A night's rest, or 10 minutes of game time, ends it too.

## Panic

What Fear used to be (Eric, December 28, 2026). Another stack is added each time something causes Panic, up to 3.

| Stacks | DEF | Morale check (monsters only) |
|---|---|---|
| 1 | -2 | No |
| 2 | -4 | No |
| 3 | -6 | Yes, with -5 on the roll |

- DEF can go below 0, which makes the target easier to hit than normal.
- **Causes so far:** the Intimidating Strike and Intimidate feats.
- **It loses 1 stack each round,** at the end of that person's turn, like the other statuses. A night's rest, or 10 minutes of game time, ends it.
- **The DM can add or remove it by hand:** left click its icon in the token's list to add a stack, and right click to take one off.
- **Monsters roll their morale check by themselves** when they reach 3 stacks (Eric, December 28, 2026). Players' characters never make morale checks, so Panic only lowers their DEF.
- **Reaching 3 stacks of Panic forces a Will save** (Eric, December 28, 2026). On a failure, they get Fear, with its 5 stacks, and the Panic ends. Monsters and characters get the same chat card, with a button to roll and one for the DM to give the Fear.
- **Intimidate against a monster:** it rolls a plain 1d20, because monsters' saves are a number to reach, not a bonus. Characters add their Will bonus.
- **To let 10 minutes pass,** the DM clicks the hourglass in the token tools beside the map. Moving Foundry's clock any other way works too. Everything that lasts for rounds ends, and the chat says for whom.

## Exhaustion

A status with 6 levels, and the levels add up. At level 3, someone has everything from levels 1, 2 and 3.

| Level | What it does |
|---|---|
| 1 | -2 on all saves |
| 2 | -2 DEF, and -2 on attack rolls |
| 3 | Speed is halved |
| 4 | Maximum HP is halved |
| 5 | Speed is 0 |
| 6 | Death |

- **The sheets change by themselves.** A monster's maximum HP and Move are locked while Exhaustion lowers them, and come back when it's gone.
- **Resting without food and water** adds 1 level. **Resting with both** removes them all. The Rest button does this for characters.
- **Anything else is by hand,** such as a night without sleep or a forced march: right-click a token, open its status effects and find the Exhaustion icon. **Left click adds a level, and right click takes one off.** The icon shows the level.
- **It doesn't wear off with time.**
- **At level 6** the game marks them dead and says so in the chat. There's no Save vs Death. Taking level 6 off again removes the dead mark.

## Conditions

Eric picked these from the Pathfinder 2 conditions on December 27, 2026. Persistent Damage became two: Bleeding and On Fire.

| Condition | What it does | How it ends |
|---|---|---|
| Blinded | No attacks, half speed, -2 DEF, and no spells at a target you'd need to see | 1 stack a round |
| Deafened | Listening always fails, and you don't hear warnings | 1 stack a round |
| Invisible | An enemy picks a square to attack. A wrong guess misses, and a right guess gets -4 | Attacking or casting a spell |
| Prone | Half speed and -2 on your attack rolls. Melee attacks against you get +2, ranged attacks get -2 | 1 action to stand |
| Immobilized | Speed 0 and -2 DEF. You can still attack | Whatever holds you ends |
| Grabbed | The same as Immobilized (the two don't add up) | 1 action and a Fort save |
| Encumbered | The weight rule: carrying too much lowers your speed | Carrying less |
| Quickened | 3 actions a turn instead of 2 | 1 stack a round |
| Slowed | 1 action a turn instead of 2 | 1 stack a round |
| Stunned | You lose your whole turn. No reaction until it's over | 1 stack a round |
| Paralyzed | Can't move or act. Melee attacks always hit | 1 stack a round |
| Petrified | A statue: can't move or act | Stone to Flesh |
| Unconscious | Can't move or act. Melee attacks always hit | Any healing, for a character at 0 HP |
| Sickened | -2 on attack rolls and saves, and no drinking potions | 1 stack a round, or 1 action and a Fort save |
| Bleeding | Lose 1 HP at the start of each turn | 1 stack a round, or any healing |
| On Fire | 1d4 fire damage at the start of each turn. Armor doesn't reduce it | 1 stack a round, or 1 action to put it out |
| Dying | At 0 HP, and hasn't survived a Save vs Death yet | A successful save, or healing |

**Stacks.** Eric's rule (December 28, 2026): statuses that last for rounds can be stacked, so that an ability can give several rounds of one. More stacks last longer. Only Panic and Exhaustion also get stronger with more.

- **Go down by themselves:** Blinded, Deafened, Quickened, Slowed, Stunned, Paralyzed, Sickened, Bleeding, On Fire, Fear and Panic lose 1 stack at the end of that person's turn. One they got during their own turn starts counting on their next one.
- **Simply on or off, until something ends them** (Eric, December 28)**:** Invisible, Prone, Immobilized, Grabbed, Petrified, Unconscious, Dying and Dead. Exhaustion stays too, but keeps its 6 levels.
- **The most** is 20 stacks, but 3 for Panic, and 6 levels of Exhaustion.
- **When 10 minutes pass, or after a night's rest,** everything that counts in rounds is over.

- **The token's list only shows what this game uses:** Dead, Dying, Fear, Panic, Exhaustion, and the conditions above (Encumbered works by itself, from the weight). Foundry's other statuses, which had no rules, are gone from the list.
- **The game does these by itself:** changes to DEF, saves, attack rolls and speed; stopping someone who can't attack or cast; ending Invisible, Bleeding and Stunned; and the damage from Bleeding and On Fire.
- **A chat message** says what a condition does when someone gets it, except at 0 HP. At the start of a turn in a fight, another says how many actions they have and what they can spend one on.
- **The players and DM do these:** counting actions, guessing the square of someone invisible, Fort saves to end a condition (the DM says the number), listening, potions, and picking spells while Blinded.
- **If an effect has its own time,** that's used instead of its stacks.
- **"Always hit"** means at least a Hit. The die is still rolled, because a Critical still counts.

## Effects tab

Characters and monsters have it. Eric asked for these on December 28, 2026.

- **+ and - buttons** add or take off 1 stack, or 1 round (or minute) of an effect with a set time. At 0 it's gone.
- **Temporary Effects** are the statuses that lose a stack each round, and effects with a set time. **Passive Effects** are everything else, such as Prone and Exhaustion. **Permanent Effects** never go away on their own: Dead is always there, and it's the place for lasting wounds.
- **The pin button** makes any effect permanent, or not any more. Time, healing and rest don't touch a permanent one. The trash button still removes it.
- **The + beside a list's name** makes a new effect in that list. A new temporary one starts with 1 round.
- **A token shows every status,** with the number of stacks on its picture.

## Ability score checks

- Clicking a score rolls 1d20 and adds that score's modifier. Example: STR 16 (+2) rolls 1d20 + 2. No pass/fail is shown; the DM sets the target number out loud.
- Core OSE: roll 1d20 equal or under the score.

## Exploration skills and movement

- The six OSE exploration skills (Listen, Open Doors, Find Secret Doors, Find Traps, Forage, Hunt) are **removed from the character sheet's Abilities tab** for now.
- The three movement boxes (Ex, En, Ov) are replaced by **one "Move" number** at the bottom of the black panel, the **distance per movement action** (40 to start with).
- **Speed comes from the race** (40 with no race). It isn't typed in: carried weight slows it down automatically, and the sheet shows the result. See Races for the weights.
- **Items and effects can change a character's base speed** through an effect called "Move (before encumbrance)" (`system.speed.base`).
- **Monsters' Move is typed in**, and encumbrance doesn't affect it.
- **Overland movement** is no longer shown; it will use separate, party-based rules.

## Character and monster sheets: the "Bold ink" look

- Both sheets are **black and white and wider**: a black panel on the left that always shows, and tabs on the right. (Characters open at 880 × 720, monsters at 820 × 720.)
- **Worn look:** the black and white areas have the speckled, worn texture of the old sheets.
- **The messages in chat match:** white worn paper, black title bars, square corners and the same lettering. Secret messages are grey. A success is a black strip and a failure a white one.
- **Shapes:** HP is a heart, mana a drop, DR a shield, DEF a pennant, a monster's Hit Dice a die, and ability scores are diamonds. The mana drop only shows for spellcasters.
- **Clicking:** click a diamond or a save to roll it. Click the number inside a diamond to change it.
- **Healing:** the cards for Cure Light Wounds, Cure Serious Wounds and Lay on Hands have a button that heals the targeted token (or the selected one). Lay on Hands heals up to the Paladin's Charisma score. A player can only heal characters they control; the DM can heal anyone.
- **Spell book and holy symbol:** their rows on the Combat tab have a badge that says "In hand" or "Not held" ("Worn" or "Not worn").
- **Combat tab (characters):** one **Attack** button, the weapons being held, rows for a shield (Raise Shield), spell book and holy symbol, and every spell with its mana cost. Click a spell to cast it; right-click a row for more choices.
- **Gear tab:** weapon traits are small pictures. Point at one to read what it does.
- **Combat tab (monsters):** click the picture, attack or damage to roll; click the name to read the description. The coloured strips (which attacks go together) are the only colour on the sheet.
- **Gear tab (monsters):** every monster has one. Weapons added to a monster show up on its Combat tab by themselves. Armor is put on as soon as it's added; the shirt symbol takes it off or puts it back on.
- **Monsters have all six ability scores**, starting at 10. Clicking one rolls 1d20 plus its modifier, like characters. The scores don't change a monster's attacks, saves or HP.
- **Morale has no button or number on the sheet** (see Morale and loyalty). A monster's **attack bonus** is at the top of its Combat tab.
- When melee and thrown/missile numbers are different, both show: melee first.
- The Gear tab shows **DR and Crit DR** for armor instead of Armor Class.
- **Lettering:** Barlow and Big Shoulders Display, two free fonts (licences in `assets/fonts`).

## Morale and loyalty

- **A morale check is a Will save.** A monster rolls 1d20 and needs its own Will number or higher to keep fighting. There's no Morale number any more. (Core OSE: 2d6, equal or under the Morale number.)
- **When:** when a group's leader is killed (if it has one), and when half of the group is down. Panic can cause a check too.
- **The Start of Round window asks the DM**, from round 2: "Do the monsters need to make a morale check?" The window says how many are down, and lists the monsters still standing. Untick any that don't need to check, then roll. One chat message shows who keeps fighting and who loses their nerve.
- The window doesn't count friendly tokens or anyone a player controls. It doesn't know who the leader is, so the DM decides that part. Once the group has checked for being half down, it says so in later rounds.
- **A monster with no Will number** on its sheet can't pass or fail, so the DM decides. Generate Saves fills it in.
- **Players' characters never make morale checks.**
- **Loyalty** (hirelings) is a Will save too. There's no Loyalty number any more. A hireling with a monster sheet needs its own Will number or higher. For one with a character sheet, the DM says the number.

## Start of Round

- **Every fight has a "Start of Round" entry** in the combat tracker, added by itself. It always goes first, and it never rolls.
- **On its turn, a window opens for the DM** with everything that happens at the start of a round:
  - **Lair actions and lasting effects.** The DM writes them in, with how many rounds each one has left. The number goes down by itself, and the window says when one has ended. Without a number, it stays for the whole fight.
  - **The morale question,** from round 2 (see Morale and loyalty).
- Both buttons save what was written and move on to the next turn. Closing the window with the X saves nothing.
- **To open it at any other time,** the DM clicks the book beside its name in the tracker.
- What's written stays with that fight, and only the DM sees the window. The game doesn't carry out the effects.
- Fights that were already in the tracker before this version don't have the entry.

## Actions each turn

- A player gets **2 actions and 1 reaction** each turn. (Core OSE: a move and an attack.)
- One of the actions can be a normal move. So a player can move twice, move and attack, or attack twice.
- The game doesn't count actions. The full list of actions and reactions is in the "Actions and Reactions" page of the Claude project.

## Turn order

- **Every character rolls 1d20**, plus any initiative bonus from items or effects. DEX doesn't add to it.
- **All the monsters share one d20** and act together. The DM can drag one to another place, or click the die beside a single monster to give it its own roll.
- The Start of Round entry always comes first.
- Rolled again every round, as before (Foundry's "Reroll initiative" setting changes this).
- Core OSE: each side rolls 1d6.

## Attacks

- Attack roll = d20 + any bonus from the weapon, feats, items or effects.
- **Ability scores don't change attack rolls or damage.** Items, feats and effects still can.
- **The Attack button** uses the weapons being held. With nothing in hand, it offers an **unarmed attack** (1 bludgeoning damage, 2 on a critical).
- A weapon that can be swung or thrown asks which one first.
- **The target's DEF is subtracted** from the attack total (see Defense below). DEF only counts when the target token is targeted before rolling; otherwise the chat card says DEF wasn't used.
- The target's Armor Class no longer matters. Armor reduces damage instead (see below).
- Results by total (after DEF). **A natural 20 is always a Critical**, whatever the total.

| Total | Result | Damage |
|---|---|---|
| 1 or less, or a natural 1 | Critical Miss | None |
| 2–6 | Miss | None |
| 7–12 | Graze | Half damage, rounded down, at least 1 |
| 13–19 | Hit | Normal damage |
| 20+, or a natural 20 | Critical | Damage dice rolled twice |

- **The attack window's checkboxes** (each one only shows when it applies):

| Checkbox | Shows for | What it does |
|---|---|---|
| Close range / Long range | Missile attacks | +1 / -1 to the attack. Neither ticked = medium. Both can be ticked |
| Dual-wield | A weapon in each hand | Starts ticked. Makes a dual-wield attack (see below). Untick it to use the main hand only |
| Use both hands | A versatile weapon held in both hands | Starts ticked. Untick it to do the one-handed damage |
| Use both actions for | Monsters with Vicious Swing, Brutish Shove or Intimidating Strike | A list to pick one of those feats from. Characters have buttons instead (see below) |
| Torch is lit | Torches | +1 fire damage, which armor doesn't reduce |
| Back-Stab | Anyone with that ability | +4 to the attack, and doubles the weapon damage |
| Assassination | Anyone with that ability | +4 to the attack. On a Hit or Critical, the card has a Save vs Death button, or doubles the damage if the target is a higher level or Hit Dice |

- **Small buttons under Attack,** on a character's Combat tab: Vicious Swing, Brutish Shove, Intimidating Strike, Intimidate and Turn Undead. Each one only shows for characters who have it. The first three make a melee attack with the held weapon.
- **Reminders:** the attack card shows a note for Chop, Cleave, Disengage and fire.
- The "Ascending AC" setting is on by default, so sheets show Attack Bonus instead of THAC0.

## Holding weapons

- A character has two hands. Each weapon on the **Gear tab** has buttons: **M** (main hand), **O** (off hand) and **2H** (both hands). Only the ones it can use are shown. Click the black one to put the weapon away.
- Holding something puts away whatever was in that hand. A shield or a spell book takes up the off hand.
- **Dual-wield attack:** a weapon in each hand counts as one weapon, used on one target.
  - One attack roll, with a penalty of 4, made 2 smaller by each Light weapon.
  - Both weapons' damage is added up into one total. Armor (DR) comes off that total once.
  - The attack has the traits of both weapons. Having the same trait twice doesn't make it stronger.
  - A Graze halves the total.
  - If either weapon has its own bonus (like a +1 sword), the better one goes on the attack roll, and both go on the damage.
  - Both weapons are swung, or both are thrown. If only one can be thrown, throwing uses just the main hand.
- **Reload:** weapons with this trait count their shots (the Crossbow has 1). Attacking when it's empty reminds the player to reload. The **Reload** button is on the Combat tab, and the number of shots is in the weapon's window. Arrows and bolts in the backpack aren't used up. Only for characters, not monsters.

## Armor and helmets

- Armor gives **Damage Reduction (DR)**, which is taken off each physical hit (Slashing, Piercing, Bludgeoning, or damage with no type).

| Armor | DR | Restrictions |
|---|---|---|
| Leather | 1 | — |
| Chain / Mail | 2 | Can't sneak or move silently |
| Plate | 3 | Can't sneak, move silently or dodge |

- Helmets give **Critical DR**, taken off only the extra dice of a critical hit.

| Helmet | Critical DR |
|---|---|
| Leather | 1 |
| Chain | 2 |
| Plate | 3 |

- Character sheet: the shield shows DR with Critical DR underneath, plus icons for "can't sneak or move silently" / "can't dodge".
- Monsters: they have their own **natural DR**, typed into the shield on the monster sheet (replacing AC). **Armor they wear adds to it.** Monsters have no Critical DR, so helmets do nothing for them.
- Damage is applied automatically minus DR when the GM clicks to apply damage; a pop-up says how much armor stopped.
- Shields give no DR. They give DEF instead (see below).

## Defense (DEF)

- **Characters:** DEF comes from a shield, and from being a halfling (ranged attacks only). Ability scores don't change it. Shown next to the DR shield.
- **Shields:** +1 DEF just for having one equipped. The **Raise Shield** button on the Combat tab gives 2 more (+3 in all) until the start of that character's next turn, when it switches off by itself during combat.
- **DEF against ranged attacks** shows separately when it's different (halflings).
- **Monsters:** DEF is typed into a box on the monster sheet (starts at 0).
- **Panic** takes away 2, 4 or 6 (see Panic).
- DEF is subtracted from attack rolls made against them.

## Damage types

- Weapons and spells have a Damage Type: Slashing, Piercing, Bludgeoning, Slashing or Piercing, Magic, Holy, Necrotic.
- Armor does **not** reduce Magic, Holy, Necrotic or Fire damage.

## 0 HP and wound charts

- **Monsters at 0 HP get the Dead status.** Healing them above 0 takes it off, except at level 6 of Exhaustion.
- **Characters at 0 HP get the Dying status.** It ends when their Save vs Death succeeds (they're Unconscious instead) or when they're healed above 0. After a failed save it stays until the DM changes it.
- When a character drops to 0 HP, a chat card asks for a **Save vs Death** (1d20, no modifiers, 10+).
- If the save succeeds, the character rolls on a wound chart based on the damage type:

| Damage type | Wound chart |
|---|---|
| Slashing | Slashing Wound Chart |
| Piercing | Piercing Wound Chart |
| Bludgeoning | Bludgeoning Wound Chart |
| Magic | Corruption Wound Chart |
| Holy | Madness Wound Chart |
| Necrotic | Disease Wound Chart |
| Fire | Corruption Wound Chart |

- **After a successful save they are unconscious until healed.** On a **natural 20** they are at 1 HP instead, with no wound, but still prone. A failed save is left to the DM. The card's save button sets this by itself, and healing wakes them up.
- The charts are in the **"Homebrew Wound Charts"** compendium, and the card's buttons roll on them. To change one, import it into the world and keep its name: the world's copy is used first.
- Slashing, Piercing, Bludgeoning, Madness and Disease roll 1d20, Corruption 1d32, Poison 1d50. The **Poison** chart is in the compendium, but no damage type uses it yet.
- Monsters at 0 HP don't get the save.

## Magic: mana instead of spell slots

- Characters have **mana** instead of spell slots. **Maximum mana = 1 + INT modifier** (never below 0), and it **doesn't go up with level**. Example: INT 15 (+1) = 2 mana. Each Mana Training feat adds 2. (Version 0.15.0 and earlier: level + INT modifier.)
- **Items and effects can change maximum mana** through an effect called "Maximum mana bonus" (`system.mana.bonus`).
- **Spell levels are called "tiers"**, so they aren't confused with character levels. A tier 2 spell is what the rulebook calls a 2nd level spell.
- Casters can cast **any spell they know**, as often as they have mana for, paying mana equal to the spell's tier. No daily preparing/memorizing.
- **Which spells a character has** depends on the class (see "Learning spells" below).
- **Cantrips are free.** They stay tier 1, but have "Free (cantrip)" ticked in the spell's window. Classes get theirs automatically:

| Class | Free spells |
|---|---|
| Magic-User, Spellblade (level 1) | Detect Magic, Light, Read Languages, Read Magic |
| Cleric (level 1) | Detect Evil, Read/Write Divine Magic, Remove Fear |
| Ranger (level 8) | Animal Friendship, Obscuring Mist (for Fog Cloud), Read/Write Primal Magic, Speak with Animals |

- A spell can be a cantrip for one class and not another: Light is free for a Magic-User, but costs a Cleric 1 mana. Reversed forms (Darkness, Cause Fear) are never free.
- **Monsters use the same mana system.** The DM types in their mana and maximum on the Combat tab and drags on their spells. Giving a monster a spell makes its Spells section appear.
- Design goal: spellcasters rely more on magic items (scrolls, wands, staves).

## Learning spells

| Class | Where its spells come from |
|---|---|
| Cleric | A deity grants every spell on their list, for each tier unlocked. The game adds them by itself |
| Magic-User | Only what's in their spell book. No limit on how many |
| Spellblade | The same as a Magic-User: only what's in their spell book, with no limit on how many |
| Ranger | The rulebook's spell table (saved for later) |

- **Clerics, Magic-Users and Spellblades have no spell tables.** They unlock a tier at every odd level: tier 1 at level 1, tier 2 at level 3, and so on. Mana is the only limit on casting.
- **Deities:** picked on the Spells tab. Changing deity or level adds and removes the spells to match.
  - **Saint Ygg (Lawful Good):** every Cleric spell except the reversed ones that do harm: Blight, Cause Disease, Cause Fear, Cause Light Wounds, Cause Serious Wounds, Continual Darkness, Curse and Darkness. (Claude's suggestion.)
- **Spells live in the spell book, not the character.** Give the book away, or lose it, and its spells go too. Anyone can carry a book, but only an arcane caster can read it, while holding it, and only up to the tier they've unlocked. Spells that can't be cast right now are greyed out, and pointing at one says why.
- **Cantrips** come with the class, so they aren't in any book. The caster still has to hold a spell book to cast them.
- **Starting out:** one spell of the player's choice at no cost, besides the cantrips. Every other spell has to be found, or transcribed by another caster for gold, a quest or a favor.
- **Transcribing:** drag a spell onto the character. It costs **100 gold and 1 day per tier** (confirmed by Eric, December 28, 2026). The game takes the gold, or "No cost" skips it. The days aren't tracked. A tier that isn't unlocked yet can't be written in.
- **Making a book to find as treasure:** drag spells into a Spell Book's own window in the Items list, then give the book to a character or monster.
- Any item with "Spell Book" in its name works, so books can have names like "Rival's Spell Book".

## Spells

- The **"Homebrew Spells"** compendium has a folder for each class, sorted by tier: 23 of the rulebook's 34 Cleric spells, 69 of its 72 Magic-User spells (also for Spellblades), and the 22 Druid spells of tiers 1 to 3 (for Rangers). Drag one onto a character. Descriptions are reworded; ranges, durations and dice come from the rulebooks.
- **Taken off the Cleric list:** Detect Magic, Find Traps, Finger of Death (Raise Dead's reversed form), Growth of Animal, Insect Plague, Locate Object, Resist Cold, Resist Fire, Snake Charm, Speak with Animals, Speak with Plants, Sticks to Snakes.
- **Taken off the Magic-User list:** Detect Evil, Protection from Evil, Protection from Evil 10' Radius.
- A spell taken off one class's list stays on the others'. Clerics lose removed spells by themselves the next time the DM opens the world. Copies in spell books stay until someone deletes them.
- **Saves:** Will, except **Reflex** for spells you dodge (Fire Ball, Lightning Bolt, Call Lightning, Entangle), **Fort** for Flesh to Stone, and **Death** for the ones that kill (Cloudkill, Death Spell, Disintegrate).
- **Reversed spells** that attack someone are separate entries (Cause Light Wounds, Darkness, Curse and so on), so each has its own dice and save button.
- Two new spells: **Read/Write Divine Magic** and **Read/Write Primal Magic**. Read Magic also lets the caster write arcane magic.
- Armor class doesn't exist here, so **Shield** gives +4 DEF against ranged attacks and +2 against others, and **Barkskin** gives +1 DEF. Added by hand.
- **Haste** gives 1 extra action each turn, instead of twice as many attacks. It still doubles speed. The extra action can't be used to cast a spell, or to use a wand or similar item.
- **Summoned creatures** have no DR or DEF for now.
- **Light, Darkness, Continual Light and Continual Darkness:** a caster can only have one of each active at a time, and casting it again ends the last one. Blindness lasts as long as the spell does. Light and Darkness last 1 hour.
- A turn is 10 minutes, as in the rulebooks.

## Rest, food and healing

- A **Rest** button on the character sheet asks whether the character ate food and drank water.
- **Every rest:** regain **1 HP and 1 mana per character level**.
- **With food and water:** also regain the **CON modifier in HP** and the **INT modifier in mana**, and lose **all Exhaustion**.
- **Without them:** gain 1 level of Exhaustion.
- Any rest ends Fear, Panic, and everything else that lasts for rounds.
- Nothing goes above the character's maximum.
- Players keep track of their own rations; the game doesn't use them up.
- Core OSE: 1d3 HP per full day of rest.

## Equipment compendium

The "Homebrew Items" compendium has four folders: Weapons, Armor, Adventuring Gear and Treasure. Costs are 0 for now, except coins. The gold rolled for a new character goes in as this compendium's Gold Coins. Each weapon's description lists its traits, one per line, with what each one does.

| Weapon | Hands | Damage | Type | Traits |
|---|---|---|---|---|
| Dagger | One | 1d4 | Piercing | Off-hand, Light, Puncture, Missile (10-20-30) |
| Short Sword | One | 1d6 | Slashing or Piercing | Off-hand |
| Axe | One | 1d8 | Slashing | Off-hand, Chop, Missile (10-20-30) |
| Mace | One | 1d8 | Bludgeoning | Off-hand, Crush |
| Torch | One | 1d4 | Bludgeoning | Off-hand, Flammable |
| Spear | One (main hand only) | 1d6 | Piercing | Reach, Missile (20-40-60) |
| Long Sword | One (main hand only) or two | 1d6 / 1d8 | Slashing or Piercing | Versatile |
| Staff | One (main hand only) or two | 1d4 / 1d6 | Bludgeoning | Versatile, Disengage |
| Great Sword | Two | 1d10 | Slashing | Two-handed, Cleave |
| Battle Axe | Two | 1d10 | Slashing | Two-handed, Chop |
| Maul | Two | 1d10 | Bludgeoning | Two-handed, Crush |
| Short Bow | Two | 1d6 | Piercing | Two-handed, Missile (40-80-120) |
| Long Bow | Two | 1d6 | Piercing | Two-handed, Tall, Missile (80-120-160) |
| Crossbow | Two | 1d10 | Piercing | Two-handed, Reload, Puncture, Penetrate, Missile (80-120-160) |

| Trait | What it does | Automatic? |
|---|---|---|
| Two-handed | Requires both hands; the character cannot use a shield | Yes |
| Off-hand | Can be held in the off hand for a dual-wield attack (penalty of 4) | Yes |
| Light | Reduces the penalty of a dual-wield attack by 2 (stacks) | Yes |
| Missile | Thrown or fired. Short range +1, long range -1 | With the checkboxes |
| Versatile | More damage in both hands | Yes |
| Reload | Takes an action to reload once its shots are used up | Counts shots and reminds |
| Disengage | On a successful attack, move back 5 feet instead of dealing damage | Reminder |
| Flammable | While lit, +1 fire damage and can ignite flammable objects | With the checkbox |
| Tall | Small creatures can't use it | Warning |
| Puncture | If it hits, DR can't reduce its damage below 1 | Yes |
| Penetrate | Ignores up to 2 points of the target's DR | Yes |
| Reach | Can hit enemies 10 feet away | No |
| Chop | +1 damage to targets with no DR, +2 for two-handed weapons | Yes, when damage is applied |
| Cleave | After downing a creature, use the same attack roll against a second creature in range | Reminder |
| Crush | A critical hit ignores the target's helmet | Yes |

Also includes Leather Armor, Chain Mail, Plate Mail, Leather / Chain / Plate Helmets, and a Shield.

### Weights (in coins)

- **Every item counts its own weight.** (Core OSE counts all adventuring gear together as 80 coins.) This is the "Complete" choice in the Encumbrance setting. OSE's "Basic" and "Detailed" choices are gone, because they ignore the weight of adventuring gear. A world that used one moves to "Complete" by itself.
- **Taken out of the game:** Garlic, Iron Rations, Sack (large), Stakes and Mallet, Wine, Wolfsbane.
- Weights can be changed in Eric's sheet: https://claude.ai/artifact/Jq5BrZPABXtx9TCkjjYuBS

| Item | Weight |
|---|---|
| Dagger | 10 |
| Short Sword | 30 |
| Axe | 30 |
| Mace | 30 |
| Torch | 10 |
| Spear | 30 |
| Long Sword | 60 |
| Staff | 40 |
| Great Sword | 100 |
| Battle Axe | 100 |
| Maul | 100 |
| Short Bow | 30 |
| Long Bow | 40 |
| Crossbow | 50 |
| Leather Armor | 200 |
| Chain Mail | 400 |
| Plate Mail | 500 |
| Shield | 100 |
| Leather Helmet | 10 |
| Chain Helmet | 30 |
| Plate Helmet | 50 |
| Arrows (20) | 0 |
| Crossbow Bolts (30) | 0 |
| Backpack | 0 |
| Spell Book | 30 |
| Crowbar | 30 |
| Grappling Hook | 20 |
| Hammer (small) | 10 |
| Holy Symbol | 5 |
| Holy Water (vial) | 5 |
| Iron Spikes (12) | 24 |
| Lantern | 30 |
| Mirror (small, steel) | 5 |
| Oil (1 flask) | 10 |
| Pole (10 feet) | 40 |
| Standard Rations (1 day) | 10 |
| Rope (50 feet) | 50 |
| Sack (small) | 0 |
| Thieves' Tools | 10 |
| Tinder Box | 5 |
| Waterskin | 20 |
| Coins (copper, silver, electrum, gold, platinum) | 1 |
| Gem | 1 |
| Jewelry (1 piece) | 10 |
| Potion | 10 |
| Scroll | 1 |
| Wand | 10 |
| Rod | 20 |

## Icons

- **New monsters start with a monster picture** (core OSE: Foundry's grey figure). Older monsters that still had the grey figure get it too, but tokens already on the map keep theirs.
- **Each monster gets a random color when it's placed on the map,** if it uses that picture. Colors aren't repeated until all 12 are used. A copied token gets a new one. Monsters with their own picture, or a tint the DM picked, are left alone.

- All homebrew weapons, armor, helmets, gear, treasure, races, classes, abilities and feats have their own **black and white icon** (white drawing on a black square) from https://game-icons.net.
- Brand-new items start with a matching black and white picture for their kind: weapon, armor, spell, item, container, ability, class, race.
- The full list, including what still needs an icon, is in [ITEM-ICONS-LIST.md](ITEM-ICONS-LIST.md). The artists are credited in `assets/icons/CREDITS.md`.

## Choices Claude made that Eric may want to revisit

Eric confirmed on December 28, 2026: the transcribing cost, Saint Ygg's list, Turn Undead's numbers, the melee feats, the Thief skill levels, maximum mana, and Physical Training and Mana Training. The same goes for how stacks wear off, Fear, Panic, Shield Slam's Fort save, Dying and the morale question.

- Vicious Swing, Brutish Shove and Intimidating Strike work with melee attacks only, and only one can be used at a time.
- Vicious Swing's extra die is rolled twice on a Critical, like the weapon's other dice, and is halved with the rest on a Graze. With two weapons, it's one of the main weapon's dice.
- Brutish Shove works with any melee weapon, not only two-handed ones.
- Damage can be reduced all the way to 0 by armor.
- A Graze always does at least 1 damage.
- Turn Undead's numbers (10, 15 and 20, destroying at 4 below, and 1d12). 2 Hit Dice undead with a special ability aren't harder to turn any more.
- Physical Training can be taken once per character. Mana Training can be taken again and again.
- Maximum mana starts from 1, which is what a level 1 character had before mana stopped rising with level.
- Each thief skill can be improved once, and the first skill level comes at level 3.
- Halved numbers are rounded down. If someone has more HP than the new maximum, they lose the difference, and don't get it back when the Exhaustion ends.
- Exhaustion's -2 counts for the Save vs Death as well, because it's on all saves.
- Exhaustion works for monsters too.
- Conditions add up with each other, and with Panic and Exhaustion. Being Prone and Blinded halves speed twice.
- Shield Slam's stack is added to any the target already has. A Critical with a failed save gives both Slowed and Stunned.
- Attacking a Petrified creature works like any other attack.
- Any rest without food and water counts as a day without them.
- A monster that fails its morale check is only named in the chat. The DM decides whether it runs, hides or gives up.
- Panic wears off by 1 each round, like the other statuses. Before it was split from Fear, a stack lasted 10 minutes.
- Intimidate causes Panic, like Intimidating Strike, because it used the same old rules.
- The Cause Fear spell gives 5 stacks of Fear instead of lasting 20 minutes.
- Great Sword damage type set to Slashing.
- A dual-wield attack uses the better of the two weapons' own bonuses on the attack roll.
- An unarmed critical does 2 damage.
- The main weapon's damage type decides the wound chart for a dual-wield attack.
- The torch's fire damage isn't doubled by Back-Stab or halved by a Graze.
- Back-Stab and Assassination ticked together still add only +4 to the attack.
- A shield only adds DEF for characters. Monsters' DEF is still typed in.
- A halfling behind cover gets +4 DEF against ranged attacks in all (2 always, 2 from cover).
- Spellblades can cast in any armor.
- A Graze doesn't trigger Assassination.
- A critical miss goes by the total after the target's DEF is taken off.
- Back-Stab can be ticked for melee and ranged attacks, doubles the whole damage total, and also doubles a critical hit's extra dice.
- A negative CON or INT modifier doesn't make a rest with food worse.
- Maximum HP is at least 1, even with a very low CON.
- For Assassination, only the main number of a monster's Hit Dice counts (4+1 is 4), and double damage happens on a Hit or Critical, not a Graze.
- Race save bonuses that name a condition ("Against") aren't added automatically.
- The "vs Poison" save button was removed along with "vs Magic", since Death has no modifiers.

---

## For Claude: where things live in the code

- Rule numbers (attack bands, graze, DR maths, mana, rest, max HP, save modifiers, Death target, monster HD count): `src/module/homebrew/rules.js` (tests in `src/module/homebrew/__tests__/rules.unit.test.ts`)
- Character saves: `rollHomebrewSave` in `src/module/actor/entity.js` (tests in `src/module/actor/__tests__/roll-save-options.unit.test.ts`); sheet boxes in `character-side-panel.html`
- Max HP, DEF, save bonuses for characters: `prepareDerivedData` in `src/module/actor/data-model-character.js`; monster DR/DEF/scores in `data-model-monster.js`
- Sheets: shared look in `src/scss/actor-base.scss` (colours are `--ink` and `--paper` at the top), extras in `character.scss` and `monster.scss`, fonts in `fonts.scss`. Black panels: `character-side-panel.html`, `monster-side-panel.html`. Combat tabs: `character-attributes-tab.html`, `monster-attributes-tab.html` (tab id is still `attributes`). Numbers shown: `src/module/homebrew/sheet-view.js`, `#inkContext` in `character-sheet.js`, `_weaponView` in `actor-sheet.js`. Never put two boxes with the same `name` on one sheet. Design mockup: https://claude.ai/artifact/CXHAVaecmVDSVjaeyiGatC
- Movement number: `ink-move` in the side panels. Characters: `CHARACTER_MOVE` in `rules.js`, `speed.base` and `prepareDerivedData` in `data-model-character.js`. Monsters: typed-in rate converted to `movement.base` (×3) in `_processFormData` of `actor-sheet.js`. Exploration skills row removed from `character-abilities-tab.html` (data still exists).
- Chat message look: `src/scss/chat-look.scss`, loaded last in `src/ose.scss`
- Gold: `src/module/homebrew/gold.js` (rolled gold and the shopping cart). Encumbrance choices: `encumbranceVariant` in `config.ts`
- Assassination: `assassinationEffect` and `actorLevel` in `rules.js`
- Thief and Assassin skill numbers are in the `skills` table of each class, the same on every row
- Wound charts: `src/packs/_source/homebrew-wound-charts/*.yml`, found by `findWoundChart` in `zero-hp.js`
- Worn look: `--worn-ink` (`assets/back.png`) and `--worn-paper` (`assets/paper.png`) at the top of `actor-base.scss`
- Archetypes: `src/module/homebrew/archetypes.js`; window in `monster-sheet.js` `generateSave`; scores saved by `generateSave` in `entity.js`
- Races: fields `move`, `slowedFrom`, `missileAttack`, `missileDefense`, `saveBonuses` in `src/module/item/data-model-race.ts` (which also converts races from 0.7.0); applied in `prepareBaseData` and `prepareDerivedData` of `data-model-character.js`; encumbrance maths `slowMarks`, `loadedSpeed` in `rules.js`
- Race-only classes: `races` in `data-model-class.ts`, `raceAllowsClass` in `src/module/classes/warnings.ts`, blocked in `addClass` in `entity.js`. Weapon groups "Melee" and "One-handed melee": `allowsWeapon` in `warnings.ts`
- Shield: `shieldDefense` in `rules.js`, `src/module/homebrew/shield.js` (button and turn hook), `shieldRaised` in `data-model-character.js`; ranged DEF used in `digestAttackResult`
- Weapon traits (wording and numbers): `src/module/homebrew/traits.js`. The Missile trait comes from a weapon's missile setting and ranges, not a tag. Damage traits are applied in `reduceDamage` in `rules.js`
- Holding weapons: `src/module/homebrew/hands.js` (`held` and `damageTwo` on weapons), buttons in `weapon-hands.html` (Gear tab only)
- Attack button: `attackWithHeld` in `attack.js`; its text comes from `_attackView` in `actor-sheet.js`. Dual-wield: `attackHands` and `combineWeapons` in `attack.js`; the feat's numbers are `DUAL_WIELD` in `rules.js`
- Spell books and holy symbols: `src/module/homebrew/focus.js`. Any item with "Spell Book" or "Holy Symbol" in its name counts. Checked in `spendSpell` and `rollFormula` in `src/module/item/entity.ts`; the starting item is added by `addFocus`, called from `addClass` in `entity.js`; rows come from `#readyView` in `character-sheet.js`
- Prime requisites: `classXpBonus` in `data-model-character.js` ignores them. The `primeReqs` field still exists on classes, but is empty and has no box in the class window
- Turn Undead: the numbers and the chat card's text are in `src/module/homebrew/turn-undead.js`
- Turn order: `#rollIndividual` in `src/module/combat/combat.ts`; the setting's default is in `settings.ts`
- Attack bonus from levels is switched off in `deriveFromClasses`' caller in `data-model-character.js` (`thac0` 19, `bba` 0); its columns are gone from the class window
- After the Save vs Death: `applyDeathSave` in `zero-hp.js`, `deathSaveOutcome` in `rules.js`
- Reload: `src/module/homebrew/reload.js` (shots are the weapon's `counter`; a `max` of 0 is an old copy and counts as 1 loaded)
- Trait pictures: `assets/traits`, `traitImage` in `traits.js`, shown by `qualities` in `data-model-weapon.ts`
- Encumbrance default ("complete"): `encumbranceOption` in `settings.ts`
- Attack window checkboxes: `src/module/homebrew/attack.js`, `roll-dialog.html`; card reminders in `attack-notes.js`; damage rolled in `sendAttackRoll` in `helpers-dice.js` and passed along in the card's `data-parts`
- The Short Bow's file is still named `Bow_...yml`
- Shield feats: `heldShield` and `gripPenalty` in `hands.js`, `slamWeapon` in `attack.js` (the shield stays armor and is treated as a weapon only for the attack), `reactionNotes` in `attack-notes.js`. Deadly Weapon: `deadly-weapon.js`. Feat and skill levels, the choosing windows, Spell Study and Skill Mastery (an effect on `system.tables.skills.<column>.current`): `feats.js`; `PHYSICAL_TRAINING`, `SKILL_MASTERY` and `MORALE_TARGET` in `rules.js`. A feat is any ability with "feat" in its Requirements. Keen Weapon: `digestAttackResult` in `helpers-dice.js`
- Start of Round: `src/module/homebrew/round-start.js`. The entry is a combatant with no token or actor, marked with the `roundStart` flag (`isRoundStart` in `combatant.ts`). It's kept first in `_sortCombatants` and kept out of rolls in `rollInitiative`, both in `combat.ts`. The notes are the fight's `roundNotes` flag
- Stacks of a status: `src/module/homebrew/stacks.js` (`stackUnit` says what a stack is, `raiseLevel` and `lowerLevel` add and remove them, the `permanent` flag stops everything automatic; `activateLevelIcons` handles clicks in the token's list, on `renderTokenHUD`). One effect holds both the kind and the level, such as `panic` and `panic-2`. `toggleStatusEffect` in `entity.js` covers macros. See also `statusLevel` in `rules.js`
- Effects tab: `src/module/actor/actor-sheet.js`, `effects-list.ts` beside it, and `src/templates/actors/partials/actor-effects-tab.html`. Foundry 14 only draws an effect on a token if `showIcon` is 2 or it has a duration
- Conditions: `src/module/homebrew/conditions.js` (the token's list, wearing off, the 10 minutes button, and the DM's button that gives a condition, for Shield Slam (`slamGives` in `attack-notes.js`) and Turn Undead; `onTurnStart` and `onTurnEnd` are called by `_onStartTurn` and `_onEndTurn` in `src/module/combat/combat.ts`). Numbers are `CONDITIONS` in `rules.js`; `hindrances` adds them up with Panic and Exhaustion for both actor data models, `rollSave` and `rollAttack` in `entity.js`, `morale.js` and `panic.js`. `againstConditions` changes attacks against someone, in `digestAttackResult` in `helpers-dice.js`. Their ids keep Foundry's own where there is one (`blind`, `paralysis`, `burning`)
- Exhaustion: `src/module/homebrew/exhaustion.js`; numbers in `EXHAUSTION` and `exhausted` in `rules.js`, used through `hindrances`. A monster's own numbers are kept in `hp.natural` and `movement.natural`
- Loyalty: `rollLoyalty` in `entity.js`. `retainer.loyalty` still exists in the data, unused
- Morale: `src/module/homebrew/morale.js` (`moraleQuestion` and `rollGroupMorale` for the Start of Round window, `checkMorale` rolls); `rollMorale` in `entity.js` for one monster; `halfDown` in `rules.js`. `details.morale` still exists in the monster data, unused
- Fear: `fear` in `CONDITIONS`. `start` says it begins at 5, and `giveStatus` in `stacks.js` puts it back up to that. The reminder is `OSE.homebrew.condition.fear.note`, shown through `statusNote`
- Reactive Shield: `raiseShieldNote` in `attack-notes.js`, from `outcomeIfRaised` in `digestAttackResult`
- Panic: `src/module/homebrew/panic.js` (registered in `init` by `addStatuses` in `conditions.js`; Foundry 14 keeps `CONFIG.statusEffects` as an object, not a list). Numbers are `PANIC` in `rules.js`. Characters' DEF includes it in `prepareDerivedData`; monsters keep the typed-in number in `def.natural`. Pictures in `assets/status`
- Feats that use both actions: `BOTH_ACTIONS` in `attack.js`, `givesPanic` and the notes in `attack-notes.js`, damage in `sendAttackRoll`
- Automatic feats: the `feat` field on abilities (`armor-plate`, `armor-chain`, `armor-leather`, `deadly-critical`, `dual-wield`, `back-stab`, `assassination`, `small-creature`); `armorWeightSaved` and `criticalDice` in `rules.js`
- Monster mana: `mana` in `data-model-monster.js`, inputs in `monster-attributes-tab.html`
- Races, classes and abilities compendium: `src/packs/_source/homebrew-characters/*.yml`. Ability links look like `Compendium.ose-harringtone4.homebrew-characters.Item.<_id>`, so never change an `_id`.
- DEF in attacks: `digestAttackResult` in `src/module/helpers-dice.js`
- No HP rolling: `levelUp` and `addClass` in `entity.js`; roll-HP checkbox removed from `templates/actors/dialogs/class-start.html`
- Generate Saves prefill: `monster-sheet.js` (`generateSave`) and `templates/actors/dialogs/monster-saves.html`
- Rest button: `src/module/homebrew/rest.js` (amounts: `restRecovery` in `rules.js`); sheet action in `src/module/actor/character-sheet.js`
- 0 HP statuses, card and wound chart buttons: `src/module/homebrew/zero-hp.js`; `checkZeroHp` is called from `update` in `entity.js`, and the button hook is in `src/ose.js`
- Small buttons under Attack: `src/module/homebrew/combat-buttons.js`, `attackWithFeat` in `attack.js`
- Monster picture and colors: `src/module/homebrew/monster-icon.js`, `getDefaultArtwork` in `entity.js`, hook `preCreateToken`
- Attack roll and chat card: `src/module/actor/entity.js` (`rollAttack`, `applyDamage`), `src/module/helpers-dice.js` (`digestAttackResult`, `sendAttackRoll`), `src/templates/chat/roll-attack.html`, `src/module/helpers-chat.ts`
- DR and mana on actors: `src/module/actor/data-model-character.js`, `data-model-monster.js`; sheets in `src/templates/actors/partials/`
- Spells: `src/packs/_source/homebrew-spells/*.yml`, pictures in `assets/icons/spells/`. Free ones have `cantrip: true`; cost is `spellManaCost` in `rules.js`. Classes give cantrips through their ability list. A tier is still called `lvl` in the code
- Learning spells: `src/module/homebrew/spell-access.js` (transcribing costs are at the top), and deities in `deities.js`. A class's `spellAccess` is `deity`, `book` or empty (use the table in `spellSlots`). A character's book spells are items flagged with the book's id, and the book keeps copies in `system.pages`
- Mana spending: `src/module/item/entity.ts` (`spendSpell`). Maximum: `characterMaxMana` in `rules.js`. Effect list: `src/module/effects/effect-keys.ts`
- Monster armor: total DR in `prepareDerivedData` of `data-model-monster.js` (`dr.natural`, `dr.armor`, `dr.value`); put on automatically by `_preCreate` in `src/module/item/entity.ts`
- Saves: `src/module/config.ts` (`saves_long` keeps a hidden `wand` entry so class tables line up), `src/lang/en.json`
- Items taken out of the game: their compendium files are deleted, but their pictures stay in `assets/icons`, because copies on characters still use them
- Compendium source: `src/packs/_source/homebrew-gear/` (compiled automatically by `npm run build` since the icons update, so the files in `src/packs/homebrew-gear/` don't need uploading)
- Item icons: `assets/icons/*.png`; starter pictures: `assets/default/*.png`, chosen in `defaultIcons` in `src/module/item/entity.ts`
- Release recipe: `.github/workflows/release.yml` (renames to `ose-harringtone4`; must not run sed on `dist/packs`). On GitHub since 0.4.0.
- **Updating GitHub:** since December 24, 2026 Claude can push to `main` directly. When Eric says "push an update", push it, then give him a link to publish the release himself (GitHub refuses releases from Claude); never push before he says so. He then updates in Foundry. Before that, he uploaded zip files through the website, and he can still do that if access breaks.
- Eric installs in Foundry from the manifest link `https://github.com/HarringtonE4/ose-harringtone4-edition/releases/latest/download/system.json`. Updates = upload, then publish a new release with a higher plain version number (first release: 0.4.0). Before making changes, compare the repository with these notes: an upload can get missed.
- All user-facing text: `src/lang/en.json`, keys starting `OSE.homebrew.`
- These lists (changes, fix later, item icons) live in the repository root and as docs in the "OSE HarringtonE4 Ed." Claude project; keep each pair of copies the same.
- Automatic checks: only `*.unit.test.ts` files remain (run with `npm test`); the in-Foundry Quench tests and `src/e2e` were removed.
