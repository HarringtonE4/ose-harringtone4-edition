/**
 * @file Eric's homebrew rules, kept in one place.
 *
 * If you want to tweak a number (like where a Graze starts, or how much
 * a night's rest heals), this is the file to change.
 */

/**
 * Attack results on the d20 (after adding bonuses).
 * A natural 1, or a total of 1 or less, is a Critical Miss. A natural 20 is always a Critical.
 * Otherwise a total at or above each number gives that result:
 *   2-6 Miss, 7-12 Graze (half damage), 13-19 Hit, 20+ Critical.
 */
export const ATTACK_RESULTS = { graze: 7, hit: 13, crit: 20 };

/**
 * Turns an attack roll into "critMiss", "miss", "graze", "hit" or "crit".
 *
 * @param {number} total - The attack roll total, bonuses included
 * @param {number} [natural] - The number showing on the d20
 * @returns {"critMiss" | "miss" | "graze" | "hit" | "crit"}
 */
export const attackOutcome = (total, natural) => {
  if (natural === 20) return "crit";
  if (natural === 1 || total <= 1) return "critMiss";
  if (total >= ATTACK_RESULTS.crit) return "crit";
  if (total >= ATTACK_RESULTS.hit) return "hit";
  if (total >= ATTACK_RESULTS.graze) return "graze";
  return "miss";
};

/**
 * A Graze does half damage, rounded down, but always at least 1.
 *
 * @param {number} rolled - The damage that was rolled
 * @returns {number}
 */
export const grazeDamage = (rolled) => Math.max(1, Math.floor(rolled / 2));

/**
 * The types of damage, and which wound chart(s) each one uses at 0 HP.
 * "physical" types are reduced by armor. The magical ones go straight through.
 */
export const DAMAGE_TYPES = {
  slashing: { label: "OSE.homebrew.damage.slashing", physical: true, charts: ["Slashing"] },
  piercing: { label: "OSE.homebrew.damage.piercing", physical: true, charts: ["Piercing"] },
  bludgeoning: { label: "OSE.homebrew.damage.bludgeoning", physical: true, charts: ["Bludgeoning"] },
  slashingPiercing: {
    label: "OSE.homebrew.damage.slashingPiercing",
    physical: true,
    charts: ["Slashing", "Piercing"],
  },
  magic: { label: "OSE.homebrew.damage.magic", physical: false, charts: ["Corruption"] },
  holy: { label: "OSE.homebrew.damage.holy", physical: false, charts: ["Madness"] },
  necrotic: { label: "OSE.homebrew.damage.necrotic", physical: false, charts: ["Disease"] },
  fire: { label: "OSE.homebrew.damage.fire", physical: false, charts: ["Corruption"] },
};

/** Every wound chart, used when we don't know what kind of damage it was. */
export const ALL_WOUND_CHARTS = ["Slashing", "Piercing", "Bludgeoning", "Corruption", "Madness", "Disease"];

/**
 * The name a Roll Table needs in Foundry for the system to find it.
 * Example: "Slashing" becomes "Slashing Wound Chart".
 *
 * @param {string} chart - The chart's short name
 * @returns {string}
 */
export const woundChartName = (chart) => `${chart} Wound Chart`;

/**
 * Which wound charts apply to a damage type.
 *
 * @param {string} damageType - A key from DAMAGE_TYPES, or "" if unknown
 * @returns {string[]}
 */
export const woundChartsFor = (damageType) => DAMAGE_TYPES[damageType]?.charts ?? ALL_WOUND_CHARTS;

/**
 * Does armor reduce this kind of damage? Damage with no type counts as physical.
 *
 * @param {string} damageType - A key from DAMAGE_TYPES, or ""
 * @returns {boolean}
 */
export const armorReduces = (damageType) => DAMAGE_TYPES[damageType]?.physical !== false;

/**
 * Works out how much damage gets through armor.
 * Armor DR comes off the whole hit. On a critical, the helmet's Critical DR
 * comes off only the extra critical dice. Some weapon traits change this.
 *
 * @param {object} params
 * @param {number} params.amount - Total damage rolled (critical extra included)
 * @param {number} [params.critExtra] - How much of the total came from the extra critical dice
 * @param {string} [params.damageType] - A key from DAMAGE_TYPES, or ""
 * @param {number} [params.dr] - The target's armor Damage Reduction
 * @param {number} [params.critDr] - The target's helmet Critical Damage Reduction
 * @param {boolean} [params.puncture] - DR can't take the damage below 1
 * @param {number} [params.penetrate] - Points of DR to ignore
 * @param {boolean} [params.crush] - Ignore the helmet
 * @param {number} [params.chop] - Extra damage if the target has no DR
 * @returns {{ final: number, blocked: number, added: number }} - Damage taken, how much armor stopped, and how much Chop added
 */
export const reduceDamage = ({
  amount,
  critExtra = 0,
  damageType = "",
  dr = 0,
  critDr = 0,
  puncture = false,
  penetrate = 0,
  crush = false,
  chop = 0,
}) => {
  const total = Math.max(0, Number(amount) || 0);
  const armor = Math.max(0, Number(dr) || 0);
  const added = total > 0 && armor === 0 ? Number(chop) || 0 : 0;
  if (!armorReduces(damageType)) return { final: total + added, blocked: 0, added };
  const extra = Math.min(Math.max(0, Number(critExtra) || 0), total);
  const keptExtra = Math.max(0, extra - (crush ? 0 : Number(critDr) || 0));
  let left = Math.max(0, total - extra + keptExtra - Math.max(0, armor - penetrate));
  if (puncture && total > 0) left = Math.max(1, left);
  return { final: left + added, blocked: total - left, added };
};

/**
 * The attack window's range checkboxes. Neither ticked is medium range.
 *
 * @param {boolean} close - Is "close range" ticked?
 * @param {boolean} long - Is "long range" ticked?
 * @returns {number} - Added to the attack roll
 */
export const rangeBonus = (close, long) => (close ? 1 : 0) - (long ? 1 : 0);

/** Every character's maximum mana before the INT modifier. It doesn't go up with level. */
export const BASE_MANA = 1;

/** Mana Training: added to maximum mana each time a character has the feat. */
export const MANA_TRAINING = 2;

/**
 * A character's maximum mana is 1 plus their INT modifier, plus any bonus from feats, items
 * or effects. Their level doesn't change it. Never below 0.
 * Example: INT 15 (+1) = 2 mana. With Mana Training = 4 mana.
 *
 * @param {number} intMod - The character's INT modifier
 * @param {number} [bonus] - Extra mana from feats, items or effects
 * @returns {number}
 */
export const characterMaxMana = (intMod, bonus = 0) =>
  Math.max(0, BASE_MANA + (Number(intMod) || 0) + (Number(bonus) || 0));

/**
 * A spell costs mana equal to its tier (called "level" in OSE, and `lvl` in the code).
 * Cantrips (spells marked as one, and tier 0 spells) are free.
 *
 * @param {{ lvl?: number | null, cantrip?: boolean }} spell - The spell's system data
 * @returns {number}
 */
export const spellManaCost = (spell) => (spell?.cantrip ? 0 : Math.max(0, Number(spell?.lvl) || 0));

/**
 * What a rest gives back, in HP or in mana: 1 per character level.
 * Eating food and drinking water adds the ability modifier (CON for HP, INT for mana).
 * A negative modifier is ignored, so eating never makes a rest worse.
 * Example: level 3 with CON +2 heals 3 HP, or 5 HP with food and water.
 *
 * @param {number} level - The character's level
 * @param {number} mod - The CON modifier (for HP) or INT modifier (for mana)
 * @param {boolean} ate - Did they eat and drink during the rest?
 * @returns {number}
 */
export const restRecovery = (level, mod, ate) =>
  Math.max(1, Number(level) || 0) + (ate ? Math.max(0, Number(mod) || 0) : 0);

/**
 * A character's maximum HP is their CON score plus their CON modifier
 * (a negative modifier lowers it). Hit dice aren't used for characters.
 * Example: CON 16 (+2) = 18 HP. CON 5 (-2) = 3 HP. Never below 1.
 *
 * @param {{ value?: number, mod?: number }} con - The character's CON score
 * @param {number} [bonus] - Extra HP from feats
 * @returns {number}
 */
export const characterMaxHp = (con, bonus = 0) =>
  Math.max(1, (Number(con?.value) || 0) + (Number(con?.mod) || 0)) + bonus;

/** Physical Training: added to maximum HP. Having the feat twice doesn't add more. */
export const PHYSICAL_TRAINING = 2;

/** Diehard: added to Death saves. Having the feat twice doesn't add more. */
export const DIEHARD = 2;

/** Acumen: added to the save that was picked. */
export const ACUMEN = 2;

/** Point-Blank Shot: extra damage with ranged weapons at close range. */
export const POINT_BLANK = 1;

/** Brutish Shove: how many feet the target is pushed. */
export const SHOVE = { hit: 5, crit: 10 };

/**
 * Vicious Swing: one more of the weapon's damage dice. Example: "1d8" adds "1d8", and "2d6" adds "1d6".
 *
 * @param {string | number} dice - The weapon's damage
 * @returns {string} - Empty if the weapon has no dice
 */
export const extraDie = (dice) => {
  const faces = /d(\d+)/i.exec(String(dice ?? ""))?.[1];
  return faces ? `1d${faces}` : "";
};

/**
 * Fear, by number of stacks: how much DEF it takes away, and what it adds to the morale check (none if left out).
 * The last one is the most stacks someone can have.
 */
export const FEAR = [{ def: 0 }, { def: 2 }, { def: 4, morale: 0 }, { def: 6, morale: -5 }];

/**
 * The highest level of a status that these effects give. An effect says its level with a status such as "fear-2". Without a number, it's 1.
 *
 * @param {Iterable<{ statuses?: Iterable<string> }> | undefined} effects - The effects that are switched on
 * @param {string} kind - What the status starts with, such as "fear"
 * @returns {number}
 */
export const statusLevel = (effects, kind) =>
  Math.max(
    0,
    ...[...(effects ?? [])]
      .flatMap((e) => [...(e.statuses ?? [])])
      .map((status) =>
        status === kind ? 1 : (status.startsWith(`${kind}-`) && Number(status.slice(kind.length + 1))) || 0,
      ),
  );

/**
 * How many stacks of Fear do these effects give? An effect says it with a status such as "fear-2".
 *
 * @param {Iterable<{ statuses?: Iterable<string> }> | undefined} effects - The effects that are switched on
 * @returns {number}
 */
export const fearStacks = (effects) => statusLevel(effects, "fear");

/** What Exhaustion's statuses start with, such as "exhaustion-2". */
export const EXHAUSTION_KIND = "exhaustion";

/** The level of Exhaustion where each thing starts. They all add up. */
export const EXHAUSTION = { saves: 1, fight: 2, halfSpeed: 3, halfHp: 4, noSpeed: 5, death: 6 };

/** Taken off saves, and off DEF and attack rolls. */
const EXHAUSTION_PENALTY = 2;

/** @returns {number} - The level of Exhaustion these effects give, from 0 to 6 */
export const exhaustionLevel = (effects) => statusLevel(effects, EXHAUSTION_KIND);

/**
 * What a level of Exhaustion does.
 *
 * @param {number} level - From exhaustionLevel
 * @returns {{ saves: number, def: number, attack: number, speed: (n: number) => number, hp: (n: number) => number }}
 *   What to take off saves, DEF and attack rolls, and how to change speed and maximum HP. Halves are rounded down.
 */
export const exhausted = (level) => {
  const from = (start, penalty) => (level >= start ? penalty : 0);
  return {
    saves: from(EXHAUSTION.saves, EXHAUSTION_PENALTY),
    def: from(EXHAUSTION.fight, EXHAUSTION_PENALTY),
    attack: from(EXHAUSTION.fight, EXHAUSTION_PENALTY),
    speed: (n) => (level >= EXHAUSTION.noSpeed ? 0 : level >= EXHAUSTION.halfSpeed ? Math.floor(n / 2) : n),
    hp: (n) => (level >= EXHAUSTION.halfHp && n > 0 ? Math.max(1, Math.floor(n / 2)) : n),
  };
};

/** The most stacks of a condition someone can have. There's a picture for each number in assets/status. */
export const MOST_STACKS = 20;

/**
 * Homebrew conditions: the ones Eric picked for the game, by the id of their status.
 * Left out means "doesn't change it". Stunned isn't here, because its stacks are lost actions.
 *
 * - rounds: each stack is a round, so it goes down by 1 at the end of their turn. The others stay until something ends them
 * - stacks: false if they can't be stacked
 * - saves, def, attack: taken off saves, DEF and attack rolls
 * - speed: "half" or "none"
 * - cantAttack, cantAct: no attacks, or nothing at all (no attacks, spells or actions)
 * - helpless: melee attacks against them always hit
 * - actions: added to the actions on their turn
 */
export const CONDITIONS = {
  blind: { rounds: true, def: 2, speed: "half", cantAttack: true },
  deaf: { rounds: true },
  invisible: {},
  prone: { attack: 2, speed: "half" },
  immobilized: { def: 2, speed: "none" },
  // The same as Immobilized, so the two don't add up
  grabbed: { def: 2, speed: "none" },
  quickened: { rounds: true, actions: 1 },
  slowed: { rounds: true, actions: -1 },
  paralysis: { rounds: true, speed: "none", cantAttack: true, cantAct: true, helpless: true },
  petrified: { speed: "none", cantAttack: true, cantAct: true },
  unconscious: { stacks: false, speed: "none", cantAttack: true, cantAct: true, helpless: true },
  sickened: { rounds: true, attack: 2, saves: 2 },
  bleeding: { rounds: true },
  burning: { rounds: true },
};

/**
 * Which of the conditions do these effects give?
 *
 * @param {Iterable<{ statuses?: Iterable<string> }> | undefined} effects - The effects that are switched on
 * @returns {Set<string>}
 */
export const conditionsOf = (effects) =>
  new Set([...(effects ?? [])].flatMap((e) => [...(e.statuses ?? [])]).filter((id) => Object.hasOwn(CONDITIONS, id)));

/** The first condition that stops them from attacking ("cantAttack") or doing anything ("cantAct"), if any. */
export const stoppedBy = (effects, what) => [...conditionsOf(effects)].find((id) => CONDITIONS[id][what]);

/**
 * Everything Fear, Exhaustion and the conditions do to someone's numbers, added up.
 *
 * @param {Iterable<{ statuses?: Iterable<string> }> | undefined} effects - The effects that are switched on
 * @returns {{ saves: number, def: number, attack: number, slowed: boolean, weakened: boolean, speed: (n: number) => number, hp: (n: number) => number }}
 *   What to take off saves, DEF and attack rolls, whether speed and maximum HP are lowered, and how to lower them
 */
export const hindrances = (effects) => {
  const level = exhaustionLevel(effects);
  const tired = exhausted(level);
  const ids = conditionsOf(effects);
  if (ids.has("immobilized")) ids.delete("grabbed");
  const conditions = [...ids].map((id) => CONDITIONS[id]);
  const sum = (key) => conditions.reduce((n, condition) => n + (condition[key] ?? 0), 0);
  const stuck = conditions.some((c) => c.speed === "none");
  const halves = conditions.filter((c) => c.speed === "half").length;
  return {
    saves: tired.saves + sum("saves"),
    def: tired.def + FEAR[fearStacks(effects)].def + sum("def"),
    attack: tired.attack + sum("attack"),
    slowed: level >= EXHAUSTION.halfSpeed || stuck || halves > 0,
    weakened: level >= EXHAUSTION.halfHp,
    speed: (n) => (stuck ? 0 : Math.floor(tired.speed(n) / 2 ** halves)),
    hp: tired.hp,
  };
};

/** Added to attacks against someone prone, and to attacks against someone invisible. */
export const PRONE_TARGET = { melee: 2, ranged: -2 };
export const INVISIBLE_TARGET = -4;

/**
 * How the target's conditions change an attack.
 *
 * @param {Iterable<{ statuses?: Iterable<string> }> | undefined} effects - The target's effects that are switched on
 * @param {boolean} ranged - Is it a ranged attack?
 * @returns {{ changes: { id: string, bonus: number }[], helpless: string | undefined }}
 *   What to add to the attack and why, and the condition that makes it hit whatever the roll, if any
 */
export const againstConditions = (effects, ranged) => {
  const ids = conditionsOf(effects);
  const changes = [];
  if (ids.has("prone")) changes.push({ id: "prone", bonus: ranged ? PRONE_TARGET.ranged : PRONE_TARGET.melee });
  if (ids.has("invisible")) changes.push({ id: "invisible", bonus: INVISIBLE_TARGET });
  return { changes, helpless: ranged ? undefined : stoppedBy(effects, "helpless") };
};

/** Everyone gets this many actions on their turn. */
export const ACTIONS = 2;

/**
 * How many actions does someone have this turn?
 *
 * @param {Iterable<{ statuses?: Iterable<string> }> | undefined} effects - The effects that are switched on
 * @returns {{ actions: number, stunned: number }} - The actions left, and the levels of Stunned this turn uses up
 */
export const actionsThisTurn = (effects) => {
  // They have no actions for Stunned to take, so it waits
  if (stoppedBy(effects, "cantAct")) return { actions: 0, stunned: 0 };
  const ids = conditionsOf(effects);
  const all = [...ids].reduce((n, id) => n + (CONDITIONS[id].actions ?? 0), ACTIONS);
  const stunned = Math.min(all, statusLevel(effects, "stunned"));
  return { actions: all - stunned, stunned };
};

/** Skill Mastery: how much less a skill needs on the die. */
export const SKILL_MASTERY = 2;

/** How long it takes to lose 1 stack of Fear, or a condition that lasts for rounds, in seconds: 10 minutes. */
export const STATUS_FADES = 600;

/**
 * How much of a status is left after some time?
 *
 * @param {number} stacks - How many stacks there were
 * @param {number} seconds - How long ago that was
 * @returns {{ left: number, spent: number }} - The stacks left, and how many of the seconds that used up
 */
export const fade = (stacks, seconds) => {
  const lost = Math.min(stacks, Math.max(0, Math.floor(seconds / STATUS_FADES)));
  return { left: stacks - lost, spent: lost * STATUS_FADES };
};

/**
 * Monsters check morale when half of their group is down.
 *
 * @param {number} down - How many are down
 * @param {number} all - How many there were
 * @returns {boolean}
 */
export const halfDown = (down, all) => down > 0 && down * 2 >= all;

/** How far every character moves with one movement action, before encumbrance slows them down. */
export const CHARACTER_MOVE = 40;

/**
 * Turns a distance per movement action into the base (exploration) rate Foundry keeps, which is 3 times as much.
 *
 * @param {number} move - Distance per movement action
 * @returns {number}
 */
export const baseRateFromMove = (move) => Math.max(0, Number(move) || 0) * 3;

/** Everyone moves at full speed until they carry this many coins of weight, unless their race says otherwise. */
export const SLOWED_FROM = 800;

/** After that, every this many coins of weight slows them down again. */
export const SLOWED_EVERY = 200;

/** How much movement is lost each time. */
export const MOVE_LOST = 10;

/** The most a character can usually carry. Changing it on one character (Tweaks) moves all their marks by the same amount. */
const USUAL_MAX = 1600;

/**
 * The weights at which a character slows down. Reaching a mark takes 10 off their speed,
 * and at the last mark they can't move.
 * Example: a human (speed 40, slowed from 800) has marks at 800, 1000, 1200 and 1400.
 *
 * @param {number} speed - Distance per movement action with no load
 * @param {number} from - The weight of the first mark
 * @param {{ variant?: string, max?: number }} [encumbrance] - The character's encumbrance
 * @returns {number[]}
 */
export const slowMarks = (speed, from, { variant = "", max = USUAL_MAX } = {}) => {
  // Slot-based encumbrance counts items instead of coins, so shrink the marks to match
  const slots = variant === "itembased";
  const scale = slots ? max / USUAL_MAX : 1;
  const extra = slots ? 0 : max - USUAL_MAX;
  const count = Math.ceil(Math.max(0, Number(speed) || 0) / MOVE_LOST);
  return Array.from({ length: count }, (_, i) => Math.max(0, ((Number(from) || 0) + extra + SLOWED_EVERY * i) * scale));
};

/**
 * Distance per movement action when carrying a weight.
 *
 * @param {number} speed - Distance per movement action with no load
 * @param {number} weight - The weight carried
 * @param {number[]} marks - From slowMarks
 * @returns {number}
 */
export const loadedSpeed = (speed, weight, marks) =>
  Math.max(0, (Number(speed) || 0) - MOVE_LOST * marks.filter((mark) => weight >= mark).length);

/** Defense from a shield: this much just for having one equipped, and more after the Raise Shield action. */
export const SHIELD_DEF = 1;
export const RAISED_SHIELD_DEF = 2;

/**
 * The Defense a character gets from shields.
 *
 * @param {boolean} equipped - Is a shield equipped?
 * @param {boolean} raised - Did they use Raise Shield?
 * @returns {number}
 */
export const shieldDefense = (equipped, raised) => (equipped ? SHIELD_DEF + (raised ? RAISED_SHIELD_DEF : 0) : 0);

/**
 * Is this attack made at range? Monsters don't say how they attack, so go by the weapon:
 * one that can only be used at range counts.
 *
 * @param {string} type - "melee", "missile" or "attack"
 * @param {{ missile?: boolean, melee?: boolean }} [weapon] - The weapon's system data
 * @returns {boolean}
 */
export const isRangedAttack = (type, weapon) =>
  type === "missile" || (type === "attack" && !!weapon?.missile && !weapon?.melee);

/** Back-Stab: added to the attack roll, and all the weapon damage is multiplied. Assassination adds the same to the attack. */
export const BACKSTAB = { attack: 4, damage: 2 };

/**
 * How strong is this actor, for comparing a character's level with a monster's Hit Dice?
 * Only the main number of the Hit Dice counts: 4+1 is 4.
 *
 * @param {Actor | undefined} actor - A character or monster
 * @returns {number}
 */
export const actorLevel = (actor) =>
  actor?.type === "monster"
    ? Number.parseInt(monsterHitDiceCount(actor.system?.hp?.hd), 10) || 0
    : Number(actor?.system?.details?.level) || 0;

/**
 * What an Assassination does when it lands (a Hit or a Critical).
 *
 * @param {Actor} actor - The assassin
 * @param {Actor | undefined} target - The target, if a token was targeted
 * @returns {"save" | "double" | "unknown"} - A Save vs Death, double damage because the target is a higher level,
 *   or "unknown" when there's no target to compare with
 */
export const assassinationEffect = (actor, target) => {
  if (!target) return "unknown";
  return actorLevel(target) > actorLevel(actor) ? "double" : "save";
};

/** Abilities and feats that change attacks: their setting, and their usual name for copies made before the setting existed. */
const ATTACK_TALENTS = {
  "back-stab": /^back[- ]?stab\b/i,
  assassination: /^assassination\b/i,
  "dual-wield": /^dual[- ]wield\b/i,
  "small-creature": /^small creature\b/i,
  "counter-attack": /^counter[- ]attack\b/i,
  "shield-bash": /^shield bash\b/i,
  "shield-deflect": /^shield deflect\b/i,
  "shield-grip": /^shield grip\b/i,
  "shield-slam": /^shield slam\b/i,
  "deadly-weapon": /^deadly weapon\b/i,
  "reactive-shield": /^reactive shield\b/i,
  "keen-weapon": /^keen weapon\b/i,
  "physical-training": /^physical training\b/i,
  "spell-study": /^spell study\b/i,
  "mana-training": /^mana training\b/i,
  "skill-mastery": /^skill mastery\b/i,
  "vicious-swing": /^vicious swing\b/i,
  "brutish-shove": /^brutish shove\b/i,
  "intimidating-strike": /^intimidating strike\b/i,
  intimidate: /^intimidate\b/i,
  "point-blank-shot": /^point[- ]blank shot\b/i,
  "moving-cast": /^moving cast\b/i,
  diehard: /^diehard\b/i,
  acumen: /^acumen\b/i,
  multilingual: /^multilingual\b/i,
  "turn-undead": /^turn undead\b/i,
};

/**
 * How many times does this actor have an ability or feat?
 *
 * @param {Iterable<{ type: string, name: string, system: { feat?: string } }>} items - The actor's items
 * @param {keyof ATTACK_TALENTS} talent - Which one
 * @returns {number}
 */
export const countTalent = (items, talent) =>
  [...(items ?? [])].filter(
    ({ type, name, system }) =>
      type === "ability" && (system?.feat === talent || ATTACK_TALENTS[talent].test(name ?? "")),
  ).length;

/**
 * Does this actor have an ability or feat that changes attacks?
 *
 * @param {Iterable<{ type: string, name: string, system: { feat?: string } }>} items - The actor's items
 * @param {keyof ATTACK_TALENTS} talent - Which one
 * @returns {boolean}
 */
export const hasTalent = (items, talent) => countTalent(items, talent) > 0;

/** Dual Wield: added to the attack roll (and the damage) of a dual-wield attack. */
export const DUAL_WIELD = { attack: 2, damage: 0 };

/** Shield Grip: taken off attacks with a weapon held in both hands while also holding a shield. */
export const SHIELD_GRIP_PENALTY = 2;

/** Shield Slam: what the shield does as a weapon. */
export const SHIELD_SLAM = { damage: "1d4", damageType: "bludgeoning" };

/** Damage from an unarmed attack. */
export const UNARMED_DAMAGE = 1;

/** Extra fire damage from a lit torch. */
export const TORCH_FIRE = 1;

/** Armor Specialization makes that kind of armor weigh this much less. */
export const ARMOR_SPECIALIZATION = 0.25;

/**
 * Weight saved by Armor Specialization, for armor being worn.
 *
 * @param {{ category: string | null, weight: number }[]} worn - The armor being worn
 * @param {string[]} feats - The feats the character has, e.g. "armor-plate"
 * @returns {number}
 */
export const armorWeightSaved = (worn, feats) =>
  worn
    .filter(({ category }) => feats.includes(`armor-${category}`))
    .reduce((sum, { weight }) => sum + (Number(weight) || 0) * ARMOR_SPECIALIZATION, 0);

/**
 * The extra dice a critical hit rolls: the weapon's dice again, or twice that with Deadly Critical.
 *
 * @param {{ number: number, faces: number }[]} dice - The weapon's damage dice
 * @param {boolean} deadly - Does the attacker have Deadly Critical?
 * @returns {string}
 */
export const criticalDice = (dice, deadly) => dice.map((d) => `${d.number * (deadly ? 2 : 1)}d${d.faces}`).join(" + ");

/**
 * The Movement box shows the encounter rate, which is a third of the base (exploration) rate.
 * Example: 120 shows as 40.
 *
 * @param {number} base - The base movement rate
 * @returns {number}
 */
export const encounterRate = (base) => Math.round((Number(base) || 0) / 3);

/**
 * Turns the number in the Movement box back into a base rate.
 * If the box wasn't changed, the base stays exactly as it was (so 100 doesn't slowly become 99).
 *
 * @param {number} typed - The number in the Movement box
 * @param {number} base - The current base movement rate
 * @returns {number}
 */
export const baseRateFromEncounter = (typed, base) =>
  (Number(typed) || 0) === encounterRate(base) ? base : (Number(typed) || 0) * 3;

/**
 * Save vs Death: a plain d20 with no modifiers. This number or higher succeeds.
 * (The DM can call out a different number at the table.)
 */
export const DEATH_SAVE_TARGET = 10;

/**
 * What a Save vs Death means for a character at 0 HP.
 * A natural 20: at 1 HP with no wound, but still prone. Any other success: unconscious until healed.
 *
 * @param {number} natural - The number showing on the d20
 * @param {number} total - The roll with its bonuses
 * @returns {"awake" | "unconscious" | "failed"}
 */
export const deathSaveOutcome = (natural, total) => {
  if (natural === 20) return "awake";
  return total >= DEATH_SAVE_TARGET ? "unconscious" : "failed";
};

/**
 * Which two ability modifiers are added to each save.
 * The keys are the system's internal save names: paralysis = Fort, breath = Reflex, spell = Will.
 * Fort, Reflex and Will have no target number; the DM says what's needed.
 */
export const SAVE_MODIFIERS = {
  paralysis: ["str", "con"],
  breath: ["dex", "wis"],
  spell: ["int", "cha"],
};

/**
 * The bonus a character adds to a save (0 for Death).
 *
 * @param {Record<string, { mod?: number }>} scores - The character's ability scores
 * @param {string} save - "death", "paralysis", "breath" or "spell"
 * @returns {number}
 */
export const saveModifier = (scores, save) =>
  (SAVE_MODIFIERS[save] ?? []).reduce((sum, key) => sum + (Number(scores?.[key]?.mod) || 0), 0);

/**
 * Turns a monster's Hit Dice field into the number the "Generate Saves" window wants.
 * Examples: "3d8" becomes "3", "3d8+1" becomes "3+1", "4+1" and "2" stay as they are.
 *
 * @param {string} hd - The monster's Hit Dice field
 * @returns {string}
 */
export const monsterHitDiceCount = (hd) => {
  const text = String(hd ?? "").replace(/\s+/g, "");
  const dice = /^(\d+)d\d+([+-]\d+)?/i.exec(text);
  if (dice) return `${dice[1]}${dice[2] ?? ""}`;
  return text;
};
