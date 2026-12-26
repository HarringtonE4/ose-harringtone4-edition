/**
 * @file The data model for Actors of type Character.
 */
import { deriveTables } from "../classes/actor-tables";
import { characterTitle, deriveFromClasses, summariseClasses } from "../classes/derive";
import { clampRaceModifier, readChanges } from "../classes/effects";
import { advancedHitDiceOn } from "../classes/hit-dice";
import { SAVE_KEYS } from "../classes/progression";
import { totalRaceSaveBonus } from "../classes/race-saves";
import { buildSpellPools, classSpellLevels, spellLevels } from "../classes/spells";
import { armourCategory, computeWarnings, contextKey } from "../classes/warnings";
import {
  armorWeightSaved,
  baseRateFromMove,
  CHARACTER_MOVE,
  characterMaxHp,
  characterMaxMana,
  countTalent,
  DIEHARD,
  exhausted,
  exhaustionLevel,
  FEAR,
  fearStacks,
  hasTalent,
  loadedSpeed,
  MANA_TRAINING,
  PHYSICAL_TRAINING,
  SLOWED_FROM,
  saveModifier,
  shieldDefense,
  slowMarks,
} from "../homebrew/rules";
import OseDataModelCharacterAC from "./data-model-classes/data-model-character-ac";
import OseDataModelCharacterMove from "./data-model-classes/data-model-character-move";
import OseDataModelCharacterScores from "./data-model-classes/data-model-character-scores";
import OseDataModelCharacterSpells from "./data-model-classes/data-model-character-spells";
import { raiseFromAbilities } from "./exploration-skills";

const getItemsOfActorOfType = (actor, filterType, filterFn = null) =>
  actor.items.filter(({ type }) => type === filterType).filter(filterFn || (() => true));

export default class OseDataModelCharacter extends foundry.abstract.TypeDataModel {
  prepareBaseData() {
    // Resolve an unset packed cap so effects modify the real value.
    if ("packedMax" in this.encumbrance) {
      this.encumbrance.packedMax ??= CONFIG.OSE.encumbrance.caps?.(this.encumbrance.max).packed;
    }
    // Homebrew: a race sets base speed and how much a load slows the character. Effects are added after this.
    const { race } = this;
    if (race)
      Object.assign(this.speed, {
        base: race.system.move,
        slowedFrom: race.system.slowedFrom,
      });
    if (race?.system.missileAttack) {
      const mod = this.thac0?.mod ?? {};
      this.thac0 = { ...this.thac0, mod: { ...mod, missile: (Number(mod.missile) || 0) + race.system.missileAttack } };
    }

    this.derivedFromClasses = false;
    this.classSpellSlots = {};
    const { classes } = this;
    // Spell levels the character's classes go up to (minimum of 6).
    this.spellSlotLevels = spellLevels(Math.max(6, ...classes.map((c) => classSpellLevels(c.system).length)));
    const summary = summariseClasses(classes);
    if (summary) {
      this.details = {
        ...this.details,
        level: summary.level,
        class: summary.className,
        title: characterTitle(
          this.details.title,
          classes.map((c) => c.system.title),
          this.parent?.flags?.[game.system.id]?.classTitles !== false,
        ),
        xp: { ...this.details.xp, value: summary.xp, next: summary.xpNext ?? summary.xp },
      };
    }
    const derived = deriveFromClasses(classes, advancedHitDiceOn());
    if (!derived) return;
    this.derivedFromClasses = true;
    for (const [key, value] of Object.entries(derived.saves)) this.saves[key].value = value;
    // Homebrew: levels never raise the attack bonus. Feats, items and effects can.
    this.thac0 = { ...this.thac0, value: 19, bba: 0 };
    for (const lvl of this.spellSlotLevels) {
      this.classSpellSlots[lvl] = derived.spellSlots[lvl] ?? 0;
      this.spells[lvl] = { ...(this.spells[lvl] ?? {}), max: this.classSpellSlots[lvl] };
    }
    // Homebrew: Clerics and Magic-Users have no spell table
    if (Object.values(derived.spellSlots).some((n) => n > 0) || classes.some((c) => c.system.spellAccess))
      this.spells.enabled = true;
    this.hp.hd = derived.hd;
  }

  // Class tables and the exploration skills abilities raise. Runs before Active Effects.
  prepareTables() {
    const { tables, from, shared } = deriveTables(
      this.classes.map((c) => ({ id: c.id, name: c.name, level: c.system.level, tables: c.system.tables ?? [] })),
    );
    this.tables = tables;
    this.tablesFrom = from;
    this.tablesBase = Object.fromEntries(
      Object.keys(from).map((path) => [path, foundry.utils.getProperty(tables, `${path}.current`)]),
    );
    this.sharedColumns = shared;
    this.explorationFrom = raiseFromAbilities(this.exploration, this.parent.items);
  }

  // Where a table column's current value comes from, e.g. "Thief 20, Cloak of Elvenkind +10".
  tableSources(path) {
    const from = this.tablesFrom?.[path];
    const effects = (this.parent.appliedEffects ?? []).flatMap((e) =>
      readChanges(e)
        .filter((c) => c.key === `system.tables.${path}.current`)
        .map((c) => `${e.name} ${c.type === "add" && Number(c.value) >= 0 ? "+" : ""}${c.value}`),
    );
    return [from && `${from.cls} ${this.tablesBase[path]}`, ...effects].filter(Boolean).join(", ");
  }

  prepareDerivedData() {
    // Keep THAC0 and attack bonus in step after Active Effects.
    if (this.derivedFromClasses) {
      if (this.usesAscendingAC) this.thac0.value = 19 - this.thac0.bba;
      else this.thac0.bba = 19 - this.thac0.value;
    }
    this.#clampRaceModifiers();
    this.scores = new OseDataModelCharacterScores(this.scores);
    this.#applyRaceSaveBonuses();

    // Homebrew: maximum HP = CON score + CON modifier (no hit dice for characters), and 2 more with Physical Training
    const trained = hasTalent(this.parent.items, "physical-training");
    const tired = exhausted(exhaustionLevel(this.parent.appliedEffects));
    this.hp.max = tired.hp(characterMaxHp(this.scores.con, trained ? PHYSICAL_TRAINING : 0));
    // Homebrew: DEF comes from a shield (and some races). It is subtracted from attacks against this character
    const shield = getItemsOfActorOfType(this.parent, "armor").some(
      (a) => a.system.equipped && a.system.type === "shield",
    );
    // Fear and Exhaustion take DEF away, and can make it negative
    const value =
      shieldDefense(shield, this.shieldRaised) - FEAR[fearStacks(this.parent.appliedEffects)].def - tired.def;
    this.def = {
      value,
      // Some races are harder to hit at range
      missile: value + (this.race?.system.missileDefense || 0),
      shield,
      raised: shield && !!this.shieldRaised,
    };
    // Homebrew: Fort = STR + CON, Reflex = DEX + WIS, Will = INT + CHA (added to the roll)
    // Items, effects and the character's race can add to any save. Death has only those bonuses, and Diehard's.
    const diehard = hasTalent(this.parent.items, "diehard") ? DIEHARD : 0;
    this.saveMods = Object.fromEntries(
      ["death", "paralysis", "breath", "spell"].map((key) => [
        key,
        saveModifier(this.scores, key) +
          (this.saveBonus[key] || 0) +
          (key === "death" ? diehard : 0) -
          tired.saves +
          totalRaceSaveBonus(this.race?.system.saveBonuses ?? [], key, this.scores.con.value),
      ]),
    );

    // eslint-disable-next-line new-cap
    this.encumbrance = new CONFIG.OSE.encumbrance(
      this.encumbrance.max,
      [...this.parent.items],
      {
        significantTreasure: game.settings.get(game.system.id, "significantTreasure"),
        scores: this.scores,
        packedMax: this.encumbrance.packedMax,
      },
      this.scores.str.mod,
    );

    // Homebrew: everyone moves 40 per movement action unless their race, an item or an effect changes it.
    // Carrying 800 coins of weight takes 10 away, and so does every 200 after that. A race can change where that starts.
    const marks = slowMarks(this.speed.base, this.speed.slowedFrom, this.encumbrance);
    const saved = ["detailed", "complete"].includes(this.encumbrance.variant)
      ? armorWeightSaved(
          getItemsOfActorOfType(this.parent, "armor", (a) => a.system.equipped).map((a) => ({
            category: armourCategory({ name: a.name, type: a.system.type, ac: a.system.ac?.value ?? 9 }),
            weight: a.system.weight,
          })),
          this.feats,
        )
      : 0;
    const carried = Math.max(0, (this.encumbrance.value ?? 0) - saved);
    const slowed = this.encumbrance.variant !== "disabled";
    const move = slowed ? loadedSpeed(this.speed.base, carried, marks) : this.speed.base;
    this.movement = new OseDataModelCharacterMove(this.encumbrance, false, baseRateFromMove(tired.speed(move)));
    // What the encumbrance bar shows: its end is the weight that stops the character
    const loadMax = marks.at(-1) ?? this.encumbrance.max;
    this.load = {
      value: carried,
      max: loadMax,
      pct: loadMax > 0 ? Math.clamp((carried / loadMax) * 100, 0, 100) : 100,
      steps: loadMax > 0 ? marks.slice(0, -1).map((mark) => (100 * mark) / loadMax) : [],
      over: slowed && marks.length > 0 && move === 0,
    };

    const sourceMod = this.parent._source.system.ac?.mod ?? 0;
    const acMod = (this.ac.mod ?? 0) + ((this.aac.mod ?? 0) - (this.parent._source.system.aac?.mod ?? sourceMod));

    // @todo Once we create the new character sheet,
    //       we shouldn't need to list both AC schemes
    this.ac = new OseDataModelCharacterAC(
      false,
      getItemsOfActorOfType(this.parent, "armor", (a) => a.system.equipped),
      this.scores.dex.mod,
      acMod,
    );

    this.aac = new OseDataModelCharacterAC(
      true,
      getItemsOfActorOfType(this.parent, "armor", (a) => a.system.equipped),
      this.scores.dex.mod,
      acMod,
    );

    this.spells = new OseDataModelCharacterSpells(this.spells, this.#spellList);

    // Homebrew: armor gives Damage Reduction, helmets give Critical Damage Reduction
    const equippedArmor = getItemsOfActorOfType(this.parent, "armor", (a) => a.system.equipped);
    this.dr = {
      value: equippedArmor.reduce((sum, a) => sum + (a.system.dr || 0), 0),
      crit: equippedArmor.reduce((sum, a) => sum + (a.system.critDr || 0), 0),
      noSneak: equippedArmor.some((a) => a.system.noSneak),
      noDodge: equippedArmor.some((a) => a.system.noDodge),
    };

    // Homebrew: mana replaces spell slots. Maximum = 1 + INT modifier, 2 more for each Mana Training,
    // and bonuses from items and effects. Level doesn't change it.
    const manaTraining = MANA_TRAINING * countTalent(this.parent.items, "mana-training");
    this.mana.max = characterMaxMana(this.scores.int.mod, manaTraining + (Number(this.mana.bonus) || 0));

    this.#prepareSpellPools();
    this.#prepareWarnings();
  }

  // Race ability modifiers stay within 3-18.
  #clampRaceModifiers() {
    const scope = game.system.id;
    const effect = this.parent.appliedEffects?.find((e) => e.getFlag(scope, "raceModifiers"));
    for (const { key, type, value } of effect ? readChanges(effect) : []) {
      const score = /^system\.scores\.(\w+)\.value$/.exec(key)?.[1];
      if (type !== "add" || !this.scores[score]) continue;
      this.scores[score].value = clampRaceModifier(this.scores[score].value, Number(value) || 0);
    }
  }

  #applyRaceSaveBonuses() {
    const race = this.race;
    if (!this.derivedFromClasses || !race) return;
    for (const key of SAVE_KEYS) {
      this.saves[key].value -= totalRaceSaveBonus(race.system.saveBonuses, key, this.scores.con.value);
    }
  }

  // Each casting class has its own slots. Spells get allocated separately.
  #prepareSpellPools() {
    this.spellPools = [];
    this.spellAssignment = {};
    this.unallocatedSpells = [];
    this.misassignedSpells = [];
    const { classes } = this;
    if (!classes.length) return;
    const spells = this.spellList;
    const { pools, assignment, other, fallbacks } = buildSpellPools(
      classes.map((c) => ({
        id: c.id,
        name: c.name,
        key: c.system.key,
        spellList: c.system.spellList,
        level: c.system.level,
        levels: c.system.levels,
        access: c.system.spellAccess,
      })),
      spells.map((s) => ({
        id: s.id,
        lvl: s.system.lvl,
        class: s.system.class,
        castAs: s.system.castAs,
        cast: s.system.cast,
      })),
      // What effects added on top of the class tables.
      Object.fromEntries(
        Object.entries(this.classSpellSlots ?? {}).map(([lvl, n]) => [lvl, (this.spells.slots[lvl]?.max ?? 0) - n]),
      ),
    );
    const byLevel = (list, slots = {}) => {
      const levels = new Set([...Object.keys(slots), ...list.map((s) => String(s.system.lvl))]);
      return [...levels]
        .sort((a, b) => Number(a) - Number(b))
        .map((lvl) => ({
          lvl,
          // Homebrew: the class table says how many spells of each tier a character knows. Cantrips are extra
          known: list.filter((s) => String(s.system.lvl) === lvl && !s.system.cantrip).length,
          slots:
            lvl === "0"
              ? { used: 0, ...slots[lvl], max: this.spells.slots[0]?.max ?? 0 }
              : (slots[lvl] ?? { max: 0, used: 0 }),
          spells: list.filter((s) => String(s.system.lvl) === lvl).sort((a, b) => a.name.localeCompare(b.name)),
        }));
    };
    this.spellPools = pools.map((p) => ({
      ...p,
      levels: byLevel(
        spells.filter((s) => assignment[s.id] === p.key),
        p.slots,
      ),
    }));
    this.spellAssignment = assignment;
    this.unallocatedSpells = spells.filter((s) => other.includes(s.id));
    this.otherSpellLevels = byLevel(this.unallocatedSpells);
    this.misassignedSpells = fallbacks.map((f) => ({
      id: f.id,
      name: spells.find((s) => s.id === f.id)?.name ?? f.id,
      pool: f.pool,
    }));
  }

  #prepareWarnings() {
    this.warnings = [];
    this.warningContext = "";
    const { classes } = this;
    const race = this.race;
    if (!classes.length && !race) return;
    const input = {
      classes: classes.map((c) => ({
        id: c.id,
        name: c.name,
        key: c.system.key,
        hasTable: c.system.hasTable,
        level: c.system.level,
        tableLength: c.system.levels.length,
        armour: c.system.armour,
        weapons: c.system.weapons,
        stealthSkills: c.system.stealthSkills,
        demihuman: c.system.demihuman,
        races: c.system.races ?? [],
        requirements: c.system.requirements,
      })),
      race: race
        ? {
            id: race.id,
            name: race.name,
            key: race.system.key,
            classAccess: (classKey) => race.system.classAccess(classKey),
            requirements: race.system.requirements,
          }
        : null,
      equippedArmour: getItemsOfActorOfType(this.parent, "armor", (a) => a.system.equipped).map((a) => ({
        id: a.id,
        name: a.name,
        type: a.system.type,
        ac: a.system.ac?.value ?? 9,
      })),
      equippedWeapons: getItemsOfActorOfType(this.parent, "weapon", (w) => w.system.equipped).map((w) => ({
        id: w.id,
        name: w.name,
        tags: (w.system.tags ?? []).map((t) => t.value),
        melee: !!w.system.melee,
        granted: !!w.getFlag(game.system.id, "grantedBy"),
      })),
      // Requirements are checked against the rolled scores, before race or class adjustments.
      scores: Object.fromEntries(
        Object.entries(this.parent._source.system.scores ?? {}).map(([k, v]) => [k, v?.value]),
      ),
      unallocatedSpells: (this.unallocatedSpells ?? []).map((s) => ({ id: s.id, name: s.name })),
      misassignedSpells: (this.misassignedSpells ?? []).map((s) => ({ id: s.id, name: s.name, pool: s.pool })),
      abilities: getItemsOfActorOfType(this.parent, "ability").map((a) => ({
        id: a.id,
        name: a.name,
        requirements: a.system.requirements ?? "",
      })),
      sharedColumns: this.sharedColumns ?? [],
      small: hasTalent(this.parent.items, "small-creature"),
    };
    this.warningContext = contextKey(input);
    this.warnings = computeWarnings(input).filter(
      (w) =>
        this.parent.items.get(w.itemId)?.getFlag(game.system.id, "dismissedWarnings")?.[w.key] !== this.warningContext,
    );
  }

  // @todo define schema options; stuff like min/max values and so on.
  static defineSchema() {
    const { BooleanField, NumberField, ObjectField, SchemaField, StringField } = foundry.data.fields;

    return {
      spells: new ObjectField(),
      scores: new ObjectField(),
      details: new ObjectField(),
      ac: new ObjectField(),
      aac: new ObjectField(),
      encumbrance: CONFIG.OSE.encumbrance.defineSchema(),
      movement: new ObjectField(),
      config: new ObjectField(),
      initiative: new SchemaField({
        value: new NumberField({ integer: false, initial: 0 }),
        mod: new NumberField({ integer: false, initial: 0 }),
      }),
      hp: new SchemaField({
        hd: new StringField(),
        value: new NumberField({ integer: true }),
        max: new NumberField({ integer: true }),
        fraction: new NumberField({ initial: 0 }),
      }),
      thac0: new ObjectField(),
      // Homebrew: distance per movement action before encumbrance. Items and effects can change it.
      speed: new SchemaField({
        base: new NumberField({ initial: CHARACTER_MOVE }),
        slowedFrom: new NumberField({ initial: SLOWED_FROM }),
      }),
      // Homebrew: did they use Raise Shield? Cleared at the start of their next turn.
      shieldRaised: new BooleanField(),
      // Homebrew: bonuses to saves that items and effects can change
      saveBonus: new SchemaField({
        death: new NumberField({ integer: true, initial: 0 }),
        paralysis: new NumberField({ integer: true, initial: 0 }),
        breath: new NumberField({ integer: true, initial: 0 }),
        spell: new NumberField({ integer: true, initial: 0 }),
      }),
      // Homebrew: current mana, and a bonus to the maximum that items and effects can change
      mana: new SchemaField({
        value: new NumberField({ integer: true, min: 0, initial: 0 }),
        bonus: new NumberField({ integer: true, initial: 0 }),
      }),
      damage: new SchemaField({
        mod: new SchemaField({
          melee: new NumberField({ integer: false, initial: 0 }),
          missile: new NumberField({ integer: false, initial: 0 }),
        }),
      }),
      languages: new ObjectField(),
      saves: new SchemaField({
        breath: new SchemaField({ value: new NumberField({ integer: true }) }),
        death: new SchemaField({ value: new NumberField({ integer: true }) }),
        paralysis: new SchemaField({
          value: new NumberField({ integer: true }),
        }),
        spell: new SchemaField({ value: new NumberField({ integer: true }) }),
        wand: new SchemaField({ value: new NumberField({ integer: true }) }),
      }),
      exploration: new SchemaField({
        ft: new NumberField({ integer: true, positive: true, initial: 1 }),
        ld: new NumberField({ integer: true, positive: true, initial: 1 }),
        od: new NumberField({ integer: true, positive: true, initial: 2 }),
        sd: new NumberField({ integer: true, positive: true, initial: 1 }),
        fg: new NumberField({ integer: true, positive: true, initial: 1 }),
        hn: new NumberField({ integer: true, positive: true, initial: 1 }),
      }),
      retainer: new SchemaField({
        enabled: new BooleanField(),
        loyalty: new NumberField({ integer: true }),
        wage: new StringField(),
      }),
    };
  }

  /**
   * @inheritdoc
   */
  static migrateData(source) {
    OseDataModelCharacter.#migrateCantrips(source);

    // Add magic resist bonus field for characters, defaulting to 0
    if (source?.details && source?.details?.magic?.bonus === undefined) {
      source.details.magic = {
        bonus: 0,
      };
    }

    return super.migrateData(source);
  }

  /**
   * Ensure cantrips (level 0 spells) exist in the spells object.
   * @param {OseDataModelCharacter} source - Source data to migrate
   */
  static #migrateCantrips(source) {
    const spells = source.spells ?? {};

    // If there are spells but no cantrips (level 0 spells),
    // add an empty cantrip entry.
    if (spells && !spells["0"]) {
      spells["0"] = { max: 0, value: 0 };
    }
  }

  // @todo This only needs to be public until
  //       we can ditch sharing out AC/AAC.
  // eslint-disable-next-line class-methods-use-this
  get usesAscendingAC() {
    return game.settings.get(game.system.id, "ascendingAC");
  }

  classXpBonus(cls) {
    // Homebrew: there are no prime requisites, so there is only a bonus if one is typed into the class
    return cls.system.xpBonusOverride ?? 0;
  }

  // XP bonus effects add to each class's adjustment.
  get xpBonusFromEffects() {
    return (this.details.xp.bonus || 0) - (this.parent._source.system.details?.xp?.bonus || 0);
  }

  get meleeMod() {
    const ascendingAcMod = this.usesAscendingAC ? this.thac0.bba || 0 : 0;
    return (this.thac0?.mod?.melee || 0) + ascendingAcMod;
  }

  get rangedMod() {
    const ascendingAcMod = this.usesAscendingAC ? this.thac0.bba || 0 : 0;
    return (this.thac0?.mod?.missile || 0) + ascendingAcMod;
  }

  get isNew() {
    const { str, int, wis, dex, con, cha } = this.scores;
    return ![str, int, wis, dex, con, cha].reduce((acc, el) => acc + el.value, 0);
  }

  get containers() {
    return getItemsOfActorOfType(this.parent, "container", ({ system: { containerId } }) => !containerId);
  }

  get treasures() {
    return getItemsOfActorOfType(
      this.parent,
      "item",
      ({ system: { treasure, containerId } }) => treasure && !containerId,
    );
  }

  get carriedTreasure() {
    const total = this.treasures.reduce((acc, { system: { quantity, cost } }) => acc + quantity.value * cost, 0);
    return Math.round(total * 100) / 100;
  }

  get items() {
    return getItemsOfActorOfType(
      this.parent,
      "item",
      ({ system: { treasure, containerId } }) => !treasure && !containerId,
    );
  }

  get weapons() {
    return getItemsOfActorOfType(this.parent, "weapon", ({ system: { containerId } }) => !containerId);
  }

  get armor() {
    return getItemsOfActorOfType(this.parent, "armor", ({ system: { containerId } }) => !containerId);
  }

  get abilities() {
    return getItemsOfActorOfType(this.parent, "ability", ({ system: { containerId } }) => !containerId).sort(
      (a, b) => (a.sort || 0) - (b.sort || 0),
    );
  }

  // Homebrew: feats with rules the system applies by itself, e.g. "deadly-critical"
  get feats() {
    return getItemsOfActorOfType(this.parent, "ability")
      .map((a) => a.system.feat)
      .filter(Boolean);
  }

  get classes() {
    if (!this.parent?.items) return [];
    return getItemsOfActorOfType(this.parent, "class").sort((a, b) => (a.sort || 0) - (b.sort || 0));
  }

  get race() {
    if (!this.parent?.items) return null;
    return getItemsOfActorOfType(this.parent, "race")[0] ?? null;
  }

  get spellList() {
    return getItemsOfActorOfType(this.parent, "spell", ({ system: { containerId } }) => !containerId);
  }

  get #spellList() {
    // Maintain backwards compatibility
    return this.spellList;
  }

  get isSlow() {
    return this.weapons.length === 0
      ? false
      : this.weapons.some((item) => !(item.type !== "weapon" || !item.system.slow || !item.system.equipped));
  }

  get init() {
    const group = game.settings.get(game.system.id, "initiative") !== "group";

    // Homebrew: DEX doesn't change initiative
    return group ? (this.initiative.value || 0) + (this.initiative.mod || 0) : 0;
  }
}
