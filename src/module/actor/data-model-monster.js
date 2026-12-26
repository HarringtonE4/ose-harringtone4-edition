/**
 * @file The data model for Actors of type Monster
 */
import { EXHAUSTION, exhausted, exhaustionLevel, FEAR, fearStacks } from "../homebrew/rules";
// Encumbrance schemes
import OseDataModelCharacterEncumbranceDisabled from "./data-model-classes/data-model-character-encumbrance-disabled";
import OseDataModelCharacterMove from "./data-model-classes/data-model-character-move";
import OseDataModelCharacterScores from "./data-model-classes/data-model-character-scores";
import OseDataModelCharacterSpells from "./data-model-classes/data-model-character-spells";

const getItemsOfActorOfType = (actor, filterType, filterFn = null) =>
  actor.items.filter(({ type }) => type === filterType).filter(filterFn || (() => true));

export default class OseDataModelMonster extends foundry.abstract.TypeDataModel {
  prepareDerivedData() {
    // Homebrew: worn armor adds to the monster's own (typed-in) DR
    const natural = this.dr.natural ?? this.dr.value ?? 0;
    const armor = getItemsOfActorOfType(this.parent, "armor", (a) => a.system.equipped).reduce(
      (sum, a) => sum + (a.system.dr || 0),
      0,
    );
    Object.assign(this.dr, { natural, armor, value: natural + armor });

    // Homebrew: Fear and Exhaustion take away from the monster's own (typed-in) DEF
    const level = exhaustionLevel(this.parent.appliedEffects);
    const tired = exhausted(level);
    const ownDef = this.def.natural ?? this.def.value ?? 0;
    const lost = FEAR[fearStacks(this.parent.appliedEffects)].def + tired.def;
    Object.assign(this.def, { natural: ownDef, lost, value: ownDef - lost });

    // The sheet locks maximum HP and Move while Exhaustion lowers them, so the lower numbers are never saved
    const ownHp = this.hp.natural ?? this.hp.max;
    Object.assign(this.hp, { natural: ownHp, max: tired.hp(ownHp) });
    this.exhausted = { hp: level >= EXHAUSTION.halfHp, speed: level >= EXHAUSTION.halfSpeed };

    // Homebrew: monsters have the six ability scores too
    this.scores = new OseDataModelCharacterScores(this.scores);

    this.encumbrance = new OseDataModelCharacterEncumbranceDisabled();
    this.spells = new OseDataModelCharacterSpells(this.spells, this.#spellList);
    // Homebrew: monsters pay mana for spells, like characters. Giving one a spell makes it a spellcaster.
    if (this.#spellList.length) this.spells.enabled = true;
    this.config.movementAuto = false;
    const ownMove = this.movement.natural ?? this.movement.base;
    this.movement = new OseDataModelCharacterMove(this.encumbrance, false, tired.speed(ownMove));
    this.movement.natural = ownMove;
    // Homebrew: the Move number on the sheet is the only movement rate, so the written one always matches it
    this.details.movement = `${this.movement.base}′ (${Math.floor(this.movement.encounter)}′)`;
    const source = this.parent._source.system;
    if (this.ac.value !== source.ac?.value) this.aac.value = 19 - this.ac.value;
    else if (this.aac.value !== source.aac?.value) this.ac.value = 19 - this.aac.value;
  }

  /**
   * @inheritdoc
   */
  static migrateData(source) {
    OseDataModelMonster.#migrateMonsterLanguages(source);
    OseDataModelMonster.#migrateCantrips(source);

    return super.migrateData(source);
  }

  /**
   * Use an empty array for system.languages.value
   * in order to suppress Polyglot errors.
   *
   * @param {OseDataModelMonster} source - Source data to migrate
   */
  static #migrateMonsterLanguages(source) {
    const languages = source.languages ?? {};

    // If languages.value isn't an iterable, use an empty array
    if (typeof languages?.value?.[Symbol.iterator] !== "function") {
      languages.value = [];
    }
  }

  /**
   * Ensure cantrips (level 0 spells) exist in the spells object.
   * @param {OseDataModelMonster} source - Source data to migrate
   */
  static #migrateCantrips(source) {
    const spells = source.spells ?? {};

    // If there are spells but no cantrips (level 0 spells),
    // add an empty cantrip entry.
    if (spells && !spells["0"]) {
      spells["0"] = { max: 0, value: 0 };
    }
  }

  // @todo define schema options; stuff like min/max values and so on.
  static defineSchema() {
    const { StringField, NumberField, BooleanField, ObjectField, SchemaField } = foundry.data.fields;

    return {
      spells: new ObjectField(),
      details: new ObjectField(),
      ac: new ObjectField(),
      aac: new ObjectField(),
      encumbrance: new SchemaField({
        value: new NumberField({ integer: false }),
        max: new NumberField({ integer: false }),
      }),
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
      }),
      thac0: new ObjectField(),
      // Homebrew: Damage Reduction, typed in on the sheet
      dr: new SchemaField({
        value: new NumberField({ integer: true, min: 0, initial: 0 }),
      }),
      // Homebrew: the six ability scores. New and existing monsters start at 10.
      scores: new SchemaField(
        Object.fromEntries(
          ["str", "int", "wis", "dex", "con", "cha"].map((key) => [
            key,
            new SchemaField({
              value: new NumberField({ integer: true, initial: 10 }),
              bonus: new NumberField({ integer: true, initial: 0 }),
            }),
          ]),
        ),
      ),
      // Homebrew: DEF is subtracted from attacks against this monster
      def: new SchemaField({
        value: new NumberField({ integer: true, initial: 0 }),
      }),
      // Homebrew: mana, both numbers typed in by the DM
      mana: new SchemaField({
        value: new NumberField({ integer: true, min: 0, initial: 0 }),
        max: new NumberField({ integer: true, min: 0, initial: 0 }),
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
      retainer: new SchemaField({
        enabled: new BooleanField(),
        loyalty: new NumberField({ integer: true }),
        wage: new StringField(),
      }),
    };
  }

  // @todo This only needs to be public until
  //       we can ditch sharing out AC/AAC.
  // eslint-disable-next-line class-methods-use-this
  get usesAscendingAC() {
    return game.settings.get(game.system.id, "ascendingAC");
  }

  get isNew() {
    return !Object.values(this.saves).reduce((prev, curr) => prev + (Number.parseInt(curr?.value, 10) || 0), 0);
  }

  get containers() {
    return getItemsOfActorOfType(this.parent, "container", ({ system: { containerId } }) => !containerId);
  }

  get treasures() {
    return getItemsOfActorOfType(
      this.parent,
      "item",
      ({ system: { treasure, containerId } }) => treasure && !containerId,
    ).sort((a, b) => a.name.localeCompare(b.name));
  }

  get items() {
    return getItemsOfActorOfType(
      this.parent,
      "item",
      ({ system: { treasure, containerId } }) => !treasure && !containerId,
    ).sort((a, b) => a.name.localeCompare(b.name));
  }

  get weapons() {
    return getItemsOfActorOfType(this.parent, "weapon", ({ system: { containerId } }) => !containerId).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }

  get armor() {
    return getItemsOfActorOfType(this.parent, "armor", ({ system: { containerId } }) => !containerId).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }

  get abilities() {
    return getItemsOfActorOfType(this.parent, "ability", ({ system: { containerId } }) => !containerId).sort(
      (a, b) => (a.sort || 0) - (b.sort || 0),
    );
  }

  get attackPatterns() {
    return [...this.weapons, ...this.abilities]
      .sort((a, b) => {
        // Transparent attack patterns always go last.
        if (a.system.pattern !== "transparent" && b.system.pattern === "transparent") {
          return -1;
        }
        if (a.system.pattern === "transparent" && b.system.pattern !== "transparent") {
          return 1;
        }

        // White attack patterns are used for all general monster abilities.
        // Put these at the end of the colors.
        if (a.system.pattern === "white" && b.system.pattern !== "white") {
          return 1;
        }
        if (b.system.pattern === "white" && a.system.pattern !== "white") {
          return -1;
        }

        return b.type.localeCompare(a.type) || a.name.localeCompare(b.name);
      })
      .reduce((prev, curr) => {
        const { pattern } = curr.system;
        if (!prev[pattern]) prev[pattern] = [];
        prev[pattern].push(curr);
        return prev;
      }, {});
  }

  get #spellList() {
    return getItemsOfActorOfType(this.parent, "spell", ({ system: { containerId } }) => !containerId);
  }

  get isSlow() {
    return this.weapons.length === 0
      ? false
      : this.weapons.every((item) => !(item.type !== "weapon" || !item.system.slow));
  }

  get init() {
    const group = game.settings.get(game.system.id, "initiative") !== "group";

    return group ? (this.initiative.value || 0) + (this.initiative.mod || 0) : 0;
  }
}
