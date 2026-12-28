import { isAbilityOwned, isGrantable } from "../classes/abilities";
import { statChanges } from "../classes/changes";
import { abilitiesGrantedBy } from "../classes/granted";
import { advancedHitDiceOn, applyAdvancedHd, rerollLowHd, rerollLowHdOn } from "../classes/hit-dice";
import { mergeLanguages } from "../classes/languages";
import {
  applyXpBonus,
  formatHp,
  hdFlatBonus,
  rollableHd,
  SAVE_KEYS,
  splitStartingHp,
  splitXp,
  startingProgress,
} from "../classes/progression";
import { casterLevelOf, monsterCasterLevel, spellLevels } from "../classes/spells";
import { tableRowValues } from "../classes/tables";
import { raceAllowsClass } from "../classes/warnings";
import OSE from "../config";
import skipRollDialogCheck from "../helpers-behaviour";
import OseDice from "../helpers-dice";
import { archetypeScores } from "../homebrew/archetypes";
import { attackChoices, attackHands, attackWeapon } from "../homebrew/attack";
import { endInvisible, stopBleeding, stopByCondition } from "../homebrew/conditions";
import { deadlyDice } from "../homebrew/deadly-weapon";
import { addFocus } from "../homebrew/focus";
import { heldIn, heldShield, weaponDamage } from "../homebrew/hands";
import { monsterIcon, NOBODY, replaceOldIcon } from "../homebrew/monster-icon";
import { checkMorale } from "../homebrew/morale";
import { stopIfEmpty } from "../homebrew/reload";
import {
  DEATH_SAVE_TARGET,
  hindrances,
  reduceDamage,
  SAVE_MODIFIERS,
  saveModifier,
  UNARMED_DAMAGE,
} from "../homebrew/rules";
import { hasLevels, levelOf, setLevel, startLevel } from "../homebrew/stacks";
import { checkZeroHp } from "../homebrew/zero-hp";
import OseItem from "../item/entity";

/**
 * Used in the rollAttack function to remove zeroes from rollParts arrays
 *
 * @param {[]} arr - an array
 * @returns {[]} - an array
 */
const removeFalsyElements = (arr) => arr.filter((b) => b);

/**
 * Homebrew saves for characters.
 * Death: a plain d20 (plus any bonus from items or effects), 10 or higher succeeds.
 * Fort (STR+CON), Reflex (DEX+WIS), Will (INT+CHA): the modifiers are added to the roll and
 * only the total is shown; the DM says what number is needed.
 *
 * @param {Actor} actor - The character making the save
 * @param {string} save - "death", "paralysis" (Fort), "breath" (Reflex) or "spell" (Will)
 * @param {object} options - Roll options (event, bonus, fastForward, chatMessage)
 */
function rollHomebrewSave(actor, save, options = {}) {
  const i18n = game.i18n;
  const label = i18n.localize(`OSE.saves.${save}.long`);
  const bonus = Number(options.bonus) || 0;
  const rollParts = ["1d20"];
  let data;

  // The sheet's save numbers already include bonuses from items and effects
  const mod = actor.system.saveMods?.[save] ?? saveModifier(actor.system.scores, save);
  if (mod) rollParts.push(mod);

  if (save === "death") {
    data = {
      actor,
      roll: { type: "above", target: DEATH_SAVE_TARGET - bonus },
      details: i18n.format(mod ? "OSE.homebrew.saves.deathModDetails" : "OSE.homebrew.saves.deathDetails", {
        target: String(DEATH_SAVE_TARGET),
        mod: `${mod < 0 ? "-" : "+"} ${Math.abs(mod)}`,
      }),
    };
  } else {
    if (bonus) rollParts.push(bonus);
    const stats = (SAVE_MODIFIERS[save] ?? []).map((k) => i18n.localize(`OSE.scores.${k}.short`)).join(" + ");
    data = {
      actor,
      roll: { type: "plain" },
      details: i18n.format("OSE.homebrew.saves.modDetails", { stats }),
    };
  }

  const title = options.title ?? i18n.format("OSE.roll.save", { save: label });
  return OseDice.Roll({
    event: options.event,
    parts: rollParts,
    data,
    skipDialog: options.fastForward || skipRollDialogCheck(options.event),
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: title,
    title,
    chatMessage: options.chatMessage,
  });
}

export default class OseActor extends Actor {
  static migrateData(source) {
    // Fixing missing img
    if (source?.img === "") {
      source.img = NOBODY;
    }
    if (source?.prototypeToken?.texture?.img === "") {
      source.prototypeToken.texture.img = NOBODY;
    }
    replaceOldIcon(source);
    // Fixing missing movement.value by moving it to details.movement
    if (source?.system?.movement?.value && !source?.system?.details.movement) {
      source.system.details.movement = source.system.movement.value;
      delete source.system.movement.value;
    }

    return source;
  }

  /**
   * Homebrew: monsters start with a picture of their own.
   *
   * @override
   */
  static getDefaultArtwork(actorData = {}) {
    if (actorData.type !== "monster") return super.getDefaultArtwork(actorData);
    const img = monsterIcon();
    return { img, texture: { src: img } };
  }

  applyActiveEffects(phase) {
    if (phase !== "final") this.system.prepareTables?.();
    return super.applyActiveEffects(phase);
  }

  /**
   * Homebrew: most statuses have levels, so switching one on gives the first one (or 5 of Fear), and switching it off removes it all.
   * The icons on a token don't use this (see activateLevelIcons in stacks.js).
   *
   * @override
   */
  async toggleStatusEffect(statusId, options = {}) {
    if (!hasLevels(statusId)) return super.toggleStatusEffect(statusId, options);
    const has = levelOf(this, statusId) > 0;
    const active = options.active ?? !has;
    if (active !== has) await setLevel(this, statusId, active ? startLevel(statusId) : 0);
    return active;
  }

  // The level a spell is cast at (used by @casterLevel in spell formulas).
  casterLevel(spell) {
    const { system } = this;
    // Prepared monster spells drop extra keys, so read the source.
    if (this.type === "monster")
      return monsterCasterLevel(this._source.system.spells?.casterLevel, system.hp?.hd ?? "");
    const classes = (system.classes ?? []).map((c) => ({ id: c.id, level: c.system.level }));
    return casterLevelOf(
      classes,
      system.spellPools ?? [],
      system.spellAssignment ?? {},
      spell.id,
      system.details?.level || 0,
    );
  }

  // Class table values for formulas, e.g. @classTables.thief.skills.hs.
  getRollData() {
    const data = super.getRollData();
    if (this.type !== "character") return data;
    const classes = this.system.classes ?? [];
    if (classes.length) {
      data.classTables = Object.fromEntries(
        classes.map((c) => [c.system.key || c.id, tableRowValues(c.system.tables ?? [], c.system.level)]),
      );
    }
    return data;
  }

  async update(data, options = {}) {
    const newData = { ...data };
    const {
      "system.ac.value": acValue,
      "system.aac.value": aacValue,
      "system.ac.mod": acMod,
      "system.aac.mod": aacMod,
      "system.thac0.bba": bbaValue,
      "system.thac0.value": thac0Value,
    } = newData;
    // Compute AAC from AC
    if (acValue !== undefined) {
      newData["system.aac.value"] = 19 - acValue;
    } else if (aacValue !== undefined) {
      newData["system.ac.value"] = 19 - aacValue;
    }

    // Ensure AAC and AC have the same mod value
    if (acMod !== undefined) {
      newData["system.aac.mod"] = acMod;
    } else if (aacMod !== undefined) {
      newData["system.ac.mod"] = aacMod;
    }

    // Compute Thac0 from BBA
    if (thac0Value !== undefined) {
      newData["system.thac0.bba"] = 19 - thac0Value;
    } else if (bbaValue !== undefined) {
      newData["system.thac0.value"] = 19 - bbaValue;
    }

    // Homebrew: reaching 0 HP, or being healed from it, changes someone's status.
    // (Checked here and not in a Foundry hook, so it also works for tokens that are copies of their monster.)
    const hpBefore = this.system.hp?.value;
    const updated = await super.update(newData, options);
    const hp = foundry.utils.getProperty(foundry.utils.expandObject(newData), "system.hp.value");
    if (hp !== undefined) {
      await checkZeroHp(this, hpBefore, Number(hp), options.oseDamageType);
      if (Number(hp) > hpBefore) await stopBleeding(this);
    }
    return updated;
  }

  async createEmbeddedDocuments(embeddedName, data = [], context = {}) {
    data.forEach((item) => {
      if (item.img === undefined) {
        item.img = OseItem.defaultIcons[item.type];
      }
    });
    return super.createEmbeddedDocuments(embeddedName, data, context);
  }

  /* -------------------------------------------- */
  /*  Socket Listeners and Handlers
    /* -------------------------------------------- */
  async getExperience(value, _options = {}) {
    if (this.type !== "character") return;
    const classes = this.system.classes;
    let gained;
    if (classes.length) {
      const shares = splitXp(value, classes.length).map((share, i) => {
        return applyXpBonus(share, this.system.classXpBonus(classes[i]) + this.system.xpBonusFromEffects);
      });
      await this.updateEmbeddedDocuments(
        "Item",
        classes.map((c, i) => ({ _id: c.id, "system.xp": c.system.xp + shares[i] })),
      );
      gained = shares.reduce((sum, n) => sum + n, 0);
    } else {
      gained = Math.floor(value + (this.system.details.xp.bonus * value) / 100);
      await this.update({ "system.details.xp.value": gained + this.system.details.xp.value });
    }
    ChatMessage.create({
      content: game.i18n.format("OSE.messages.GetExperience", { name: this.name, value: gained }),
      speaker: ChatMessage.getSpeaker({ actor: this }),
    });
  }

  /**
   * Advance a class one level.
   *
   * @param {Item} classItem - An embedded class item
   */
  async levelUp(classItem) {
    const { system } = classItem;
    if (!system.nextRow) return;
    const before = this.classStats();
    // Homebrew: characters' HP comes from CON, so levelling up doesn't roll hit points
    await classItem.update({ "system.level": system.level + 1 });
    await this.postClassChanges(classItem, before, null, { levelUp: true });
    await this.offerAbilities(classItem, classItem.system.level);
    // Homebrew: a feat or skill to choose shows up as a button on the Abilities tab
  }

  // HP for reaching a level.
  async #rollLevelHp(classItem, level) {
    const { levels, hitDie, advancedHitDie } = classItem.system;
    const row = levels[level - 1];
    if (row && !row.hdcon) {
      const gain = hdFlatBonus(row.hd) - hdFlatBonus(levels[level - 2]?.hd ?? "");
      return { gain, formula: String(gain), fixed: true };
    }
    let die = applyAdvancedHd(hitDie || "1d6", advancedHitDie, advancedHitDiceOn());
    if (level === 1 && rerollLowHdOn()) die = rerollLowHd(die);
    const con = this.system.scores.con.mod || 0;
    // At least 1 HP per level, regardless of CON penalty.
    const formula = con ? `max(${die} ${con > 0 ? "+" : "-"} ${Math.abs(con)}, 1)` : die;
    const roll = await new Roll(formula).evaluate();
    return { gain: roll.total, formula, roll };
  }

  /**
   * Roll hit points for each level of a class added above 1st level.
   *
   * @param {Item} classItem - An embedded class item
   * @param {number} toLevel - The level the class starts at
   */
  async rollStartingHp(classItem, toLevel) {
    const rolls = [];
    for (let level = 1; level <= toLevel; level++) rolls.push(await this.#rollLevelHp(classItem, level));
    const gain = rolls.reduce((sum, r) => sum + r.gain, 0);
    const prevCount = Math.max(0, this.system.classes.length - 1);
    const { max = 0, value = 0, fraction: prevFraction = 0 } = this.system.hp;
    const { whole, fraction } = splitStartingHp({ max, fraction: prevFraction }, prevCount, gain);
    const update = {
      "system.hp.max": whole,
      "system.hp.value": prevCount ? (value || 0) + whole - (max || 0) : whole,
      "system.hp.fraction": fraction,
    };
    Hooks.callAll("ose.preApplyStartingHp", this, classItem, update);
    await this.update(update);
    return {
      rolls: rolls.map((r) => r.gain),
      gain,
      prevTotal: (max + prevFraction) * prevCount,
      count: prevCount + 1,
      dice: rolls.map((r) => r.roll).filter(Boolean),
    };
  }

  /**
   * Embed a class at a starting level and XP, roll its hit points if asked, report the
   * changed stats to chat and teach the character its languages.
   *
   * @param {object} data - Class item data
   * @param {object} [options]
   * @param {number} [options.level] - The level the class starts at; its XP comes from the class table
   * @param {boolean} [options.rollHp] - Roll starting hit points for each level
   * @param {Item} [options.replace] - A class to remove first; its level and XP carry over unless a level is given
   * @throws {Error} If the actor is not a character
   * @returns {Promise<Item|undefined>} The embedded class
   */
  async addClass(data, { level, rollHp: _rollHp = false, replace } = {}) {
    this.#requireCharacter();
    // Homebrew: some classes can only be chosen by certain races
    if (
      !raceAllowsClass(
        data.system?.races,
        this.system.race && { name: this.system.race.name, key: this.system.race.system.key },
      )
    ) {
      ui.notifications.warn(
        game.i18n.format("OSE.homebrew.class.wrongRace", { cls: data.name, races: data.system.races.join(", ") }),
      );
      return;
    }
    const item = foundry.utils.deepClone(data);
    const progress =
      replace && level === undefined
        ? { level: replace.system.level, xp: replace.system.xp }
        : startingProgress(item.system.levels ?? [], level ?? 1);
    Object.assign(item.system, progress);
    const before = this.classStats();
    if (replace) await replace.delete();
    const [cls] = await this.createEmbeddedDocuments("Item", [item]);
    if (!cls) return;
    await addFocus(this, cls);
    // Homebrew: characters' HP comes from CON, so adding a class never rolls hit points
    await this.postClassChanges(cls, before, null);
    await this.addLanguages(cls.system.languages);
    return cls;
  }

  /**
   * Embed a race in place of any the character has, replacing its languages with the race's.
   *
   * @param {object} data - Race item data
   * @param {object} [options]
   * @param {boolean} [options.modifiersIncluded] - The scores already include the race's modifiers, so its effect starts disabled
   * @throws {Error} If the actor is not a character
   * @returns {Promise<Item|undefined>} The embedded race
   */
  async setRace(data, { modifiersIncluded = false } = {}) {
    this.#requireCharacter();
    const item = foundry.utils.deepClone(data);
    if (modifiersIncluded) {
      const modifiers = (item.effects ?? []).find((e) => e.flags?.[game.system.id]?.raceModifiers);
      if (modifiers) modifiers.disabled = true;
    }
    await this.system.race?.delete();
    const [race] = await this.createEmbeddedDocuments("Item", [item]);
    if (!race) return;
    await this.addLanguages(race.system.languages, { replace: true });
    return race;
  }

  #requireCharacter() {
    if (this.type !== "character") {
      throw new Error(game.i18n.format("OSE.error.notACharacter", { name: this.name }));
    }
  }

  /**
   * Add languages the character doesn't know yet, or start its list over.
   *
   * @param {string[]} names - Language names; "Alignment" stands for the character's alignment
   * @param {object} [options]
   * @param {boolean} [options.replace] - Forget every language first
   */
  async addLanguages(names, { replace = false } = {}) {
    const current = this.system.languages?.value ?? [];
    const merged = mergeLanguages(replace ? [] : current, names, this.system.details?.alignment ?? "");
    if (merged.length === current.length && merged.every((name, i) => name === current[i])) return;
    return this.update({ "system.languages.value": merged });
  }

  // The stats a class drives, for before/after comparison.
  classStats() {
    const { hp, thac0, saves, spells } = this.system;
    return {
      hp: (hp.max ?? 0) + (hp.fraction ?? 0),
      thac0: thac0.value ?? 0,
      saves: Object.fromEntries(SAVE_KEYS.map((k) => [k, saves[k]?.value ?? 0])),
      spells: Object.fromEntries(
        (this.system.spellSlotLevels ?? spellLevels()).map((l) => [l, spells?.slots?.[l]?.max ?? 0]),
      ),
    };
  }

  /**
   * Post a chat card describing what adding a class or levelling one up changed.
   *
   * @param {Item} classItem - The class just added or levelled up
   * @param {object} before - {@link classStats} from before the change
   * @param {object} [hp] - The hit points gained: { rolls, gain, count, prevTotal?, fixed? }
   * @param {object} [options]
   * @param {boolean} [options.levelUp] - Whether this was a level-up rather than a new class
   * @param {string} [options.title] - Replaces the default title
   * @param {string[]} [options.lines] - Extra paragraphs, before the stat changes
   * @param {{key: string, value: string}[]} [options.kept] - Adjustments kept from before a conversion
   */
  async postClassChanges(classItem, before, hp, { levelUp = false, title, lines = [], kept = [] } = {}) {
    const i18n = game.i18n;
    const key = (k) => `OSE.classes.changes.${k}`;
    const labels = {
      hp: i18n.localize("OSE.Health"),
      thac0: i18n.localize("OSE.Thac0"),
      ...Object.fromEntries(SAVE_KEYS.map((k) => [`saves.${k}`, i18n.localize(`OSE.saves.${k}.long`)])),
      ...Object.fromEntries(
        (this.system.spellSlotLevels ?? spellLevels()).map((l) => [
          `spells.${l}`,
          i18n.format(key("SpellSlots"), { level: l }),
        ]),
      ),
      hd: i18n.localize("OSE.HitDice"),
    };
    const show = (k, v) => (k === "hp" ? formatHp(v) : v);
    const changes = statChanges(before, this.classStats()).map((c) => ({
      label: labels[c.key] ?? i18n.format(key("SpellSlots"), { level: c.key.replace("spells.", "") }),
      from: show(c.key, c.from),
      to: show(c.key, c.to),
    }));
    const { max, fraction } = this.system.hp;
    const split = () =>
      levelUp
        ? i18n.format(key("LevelSplit"), { gain: hp.gain, count: hp.count, share: formatHp(hp.gain / hp.count) })
        : i18n.format(key("Split"), {
            prev: formatHp(hp.prevTotal),
            gain: hp.gain,
            count: hp.count,
            result: formatHp(max + (fraction || 0)),
          });
    const content = await foundry.applications.handlebars.renderTemplate(
      `${OSE.systemPath()}/templates/chat/class-changes.html`,
      {
        img: classItem.img,
        title:
          title ??
          i18n.format(key(levelUp ? "LevelTitle" : "Title"), {
            cls: classItem.name,
            level: classItem.system.level,
          }),
        lines,
        kept: kept.map((k) => ({ label: labels[k.key] ?? k.key, value: k.value })),
        keptTitle: kept.length && i18n.format(key("Kept"), { effect: i18n.localize("OSE.migration.EffectName") }),
        rolled:
          hp &&
          (hp.fixed
            ? i18n.format(key("Fixed"), { gain: hp.gain })
            : i18n.format(key("Rolled"), { rolls: hp.rolls.join(" + "), gain: hp.gain })),
        split: hp?.count > 1 && split(),
        changes,
        dice: await Promise.all((hp?.dice ?? []).map((r) => r.render())),
      },
    );
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content });
  }

  /**
   * Offer the abilities an item grants at a level.
   *
   * @param {Item} item - An embedded class or race item
   * @param {number} level - The level just reached
   * @param {object} [options]
   * @param {boolean} [options.upTo] - Include the abilities of every level up to this one
   * @param {boolean} [options.confirm] - Ask before adding; false adds them regardless of the prompt setting
   */
  async offerAbilities(item, level, { upTo = false, confirm = true } = {}) {
    if (confirm && !game.settings.get(game.system.id, "promptAddClassAbilities")) return;
    const owned = this.items
      .filter((i) => isGrantable(i.type))
      .map((i) => ({
        name: i.name,
        requirements: i.system.requirements ?? "",
        source: i._stats?.compendiumSource ?? i.flags?.core?.sourceId ?? "",
      }));
    const entries = [];
    for (const entry of (item.system.abilities ?? []).filter((a) => (upTo ? a.level <= level : a.level === level))) {
      const doc = await fromUuid(entry.uuid);
      if (!doc) continue;
      const candidate = { name: doc.name, requirements: doc.system?.requirements ?? "", uuid: entry.uuid };
      if (!isAbilityOwned(owned, candidate)) entries.push({ doc, entry });
    }
    if (!entries.length) return;
    if (confirm) {
      const list = entries.map(({ doc }) => `<li>${foundry.utils.escapeHTML(doc.name)}</li>`).join("");
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: item.name },
        content: `<p>${game.i18n.localize("OSE.classes.AddAbilities")}</p><ul>${list}</ul>`,
        rejectClose: false,
      });
      if (!ok) return;
    }
    const scope = game.system.id;
    const grantedBy = { type: item.type, key: item.system.key };
    const data = entries.map(({ doc, entry }) => {
      const base = doc.pack ? game.items.fromCompendium(doc) : doc.toObject();
      const flags = { grantedBy };
      const target = item.type === "class" ? entry.target || doc.system?.targetFrom : "";
      if (target) flags.classTarget = { classKey: item.system.key, target };
      return foundry.utils.mergeObject(base, { flags: { [scope]: flags } });
    });
    await this.createEmbeddedDocuments("Item", data);
  }

  /**
   * Delete a class or race, offering to delete the abilities it granted.
   *
   * @param {Item} item - An embedded class or race item
   */
  async removeGrantingItem(item) {
    const scope = game.system.id;
    const links = [];
    for (const { uuid } of item.system.abilities ?? []) {
      const doc = await fromUuid(uuid);
      if (doc) links.push({ uuid, name: doc.name, requirements: doc.system?.requirements ?? "" });
    }
    const owned = this.items
      .filter((i) => isGrantable(i.type))
      .map((i) => ({
        id: i.id,
        name: i.name,
        requirements: i.system.requirements ?? "",
        source: i._stats?.compendiumSource ?? i.flags?.core?.sourceId ?? "",
        grantedBy: i.getFlag(scope, "grantedBy"),
      }));
    const ids = abilitiesGrantedBy({ type: item.type, system: item.system, links }, owned);
    const esc = foundry.utils.escapeHTML;
    const boxes = ids
      .map(
        (id) =>
          `<label class="checkbox"><input type="checkbox" name="${id}" checked> ${esc(this.items.get(id).name)}</label>`,
      )
      .join("");
    const content = ids.length
      ? `<p>${game.i18n.format("OSE.classes.RemoveWithAbilities", { name: esc(item.name) })}</p><div class="granted-abilities">${boxes}</div>`
      : `<p>${game.i18n.format("OSE.dialog.confirmDeleteItem", { name: esc(item.name) })}</p>`;
    const chosen = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("OSE.dialog.deleteItem") },
      content,
      yes: { callback: (_event, button) => ids.filter((id) => button.form.elements[id]?.checked) },
      rejectClose: false,
    });
    if (!chosen) return;
    await this.deleteEmbeddedDocuments("Item", [item.id, ...chosen]);
  }

  isNew() {
    return this.system.isNew;
  }

  /** @inheritDoc */
  // eslint-disable-next-line no-underscore-dangle
  async _preCreate(data, options, user) {
    // eslint-disable-next-line no-underscore-dangle
    await super._preCreate(data, options, user);

    // If this Actor came from a Compendium, do not change the values.
    // eslint-disable-next-line no-underscore-dangle
    if (this._stats?.compendiumSource?.startsWith("Compendium.")) return;

    // Configure prototype token settings
    const prototypeToken = {};
    if (this.type === "character") {
      Object.assign(prototypeToken, {
        // Only set actorLink if it's not already defined
        ...(data.prototypeToken?.actorLink === undefined && {
          actorLink: true,
        }),
        ...(data.prototypeToken?.disposition === undefined && {
          disposition: foundry.CONST.TOKEN_DISPOSITIONS.FRIENDLY,
        }),
      });
    }
    this.updateSource({ prototypeToken });
  }

  get isOwnerOrObserver() {
    return this.isOwner || this.testUserPermission(game.user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER);
  }

  generateSave(hd, archetype = "") {
    // Homebrew: an archetype also sets all six ability scores
    const scores = archetypeScores(archetype);

    const parsedHd = hd.includes("+") ? Number.parseInt(hd, 10) + 1 : Number.parseInt(hd, 10);

    // Compute saves
    let saves = {};
    for (let i = 0; i <= parsedHd; i++) {
      const tmp = CONFIG.OSE.monster_saves[i];
      if (tmp) {
        saves = tmp;
      }
    }

    // Compute Thac0
    let thac0 = 20;
    Object.keys(CONFIG.OSE.monster_thac0).forEach((k) => {
      if (hd < Number.parseInt(k, 10)) return;
      thac0 = CONFIG.OSE.monster_thac0[k];
    });

    this.update({
      ...(scores ? { "system.scores": scores } : {}),
      "system.thac0.value": thac0,
      "system.thac0.bba": 19 - thac0,
      "system.saves": {
        death: {
          value: saves.d,
        },
        wand: {
          value: saves.w,
        },
        paralysis: {
          value: saves.p,
        },
        breath: {
          value: saves.b,
        },
        spell: {
          value: saves.s,
        },
      },
    });
  }

  /* -------------------------------------------- */
  /*  Rolls                                       */
  /* -------------------------------------------- */

  async rollHP(_options = {}) {
    const { total } = await new Roll(this.system.hp.hd).evaluate();
    return this.update({ "system.hp": { max: total, value: total } });
  }

  rollSave(save, options = {}) {
    if (this.type === "character") return rollHomebrewSave(this, save, options);
    const label = game.i18n.localize(`OSE.saves.${save}.long`);
    const rollParts = ["1d20"];
    const actorData = this.system;
    const actorType = this.type;
    const bonus = (Number(options.bonus) || 0) - hindrances(this.appliedEffects).saves;

    const data = {
      actor: this,
      roll: {
        type: "above",
        target: actorData.saves[save].value,
        magic: actorType === "character" ? actorData.scores.wis.mod + actorData.details.magic.bonus : 0,
        poison: actorType === "character" ? actorData.details.magic.bonus : 0,
      },
      details: game.i18n.format("OSE.roll.details.save", { save: label }),
    };

    // Saves are met at or above the target, so a positive bonus lowers it.
    data.roll.target = data.roll.type === "above" ? data.roll.target - bonus : data.roll.target + bonus;

    let title = options.title ?? game.i18n.format("OSE.roll.save", { save: label });
    if (options.magic) {
      rollParts.push(`${data.roll.magic}`);
      title += ` ${game.i18n.localize("OSE.saves.magic.short")} (${data.roll.magic})`;
    }
    if (options.poison) {
      rollParts.push(`${data.roll.poison}`);
      title += ` ${game.i18n.localize("OSE.saves.poison.short")} (${data.roll.poison})`;
    }

    // The dialog offered by RollSave adds the magic and poison modifiers itself, so it
    // is only safe to use when those modifiers are not already in the roll value.
    const rollMethod = actorType === "character" && !options.magic && !options.poison ? OseDice.RollSave : OseDice.Roll;

    // Roll and return
    return rollMethod({
      event: options.event,
      parts: rollParts,
      data,
      skipDialog: options.fastForward || skipRollDialogCheck(options.event),
      speaker: ChatMessage.getSpeaker({ actor: this }),
      flavor: options.title ?? game.i18n.format("OSE.roll.save", { save: label }),
      title,
      chatMessage: options.chatMessage,
    });
  }

  // Homebrew: a morale check is a Will save. The DM's pop-up rolls it for a whole group, and Panic for one monster
  rollMorale({ bonus = 0 } = {}) {
    return checkMorale([{ name: this.token?.name ?? this.name, actor: this }], bonus);
  }

  // Homebrew: loyalty is a Will save too
  rollLoyalty(options = {}) {
    return this.rollSave("spell", { ...options, title: game.i18n.localize("OSE.roll.loyalty") });
  }

  rollReaction(options = {}) {
    const rollParts = ["2d6"];

    const data = {
      actor: this,
      roll: {
        type: "table",
        table: {
          2: game.i18n.format("OSE.reaction.Hostile", {
            name: this.name,
          }),
          3: game.i18n.format("OSE.reaction.Unfriendly", {
            name: this.name,
          }),
          6: game.i18n.format("OSE.reaction.Neutral", {
            name: this.name,
          }),
          9: game.i18n.format("OSE.reaction.Indifferent", {
            name: this.name,
          }),
          12: game.i18n.format("OSE.reaction.Friendly", {
            name: this.name,
          }),
        },
      },
    };

    // Roll and return
    return OseDice.Roll({
      event: options.event,
      parts: rollParts,
      data,
      skipDialog: options.fastForward || skipRollDialogCheck(options.event),
      speaker: ChatMessage.getSpeaker({ actor: this }),
      flavor: game.i18n.localize("OSE.reaction.check"),
      title: game.i18n.localize("OSE.reaction.check"),
    });
  }

  rollCheck(score, options = {}) {
    const label = game.i18n.localize(`OSE.scores.${score}.long`);
    const rollParts = ["1d20"];
    // Homebrew: the score's modifier helps, or hurts
    const bonus = (Number(this.system.scores?.[score]?.mod) || 0) + (Number(options.bonus) || 0);
    if (bonus) rollParts.push(String(bonus));

    // There is no target number, so no
    // success or failure is shown. The Dungeon Master sets the target out loud.
    const data = {
      actor: this,
      roll: {
        type: "plain",
      },

      details: game.i18n.format("OSE.roll.details.attribute", {
        score: label,
      }),
    };

    // Roll and return
    return OseDice.Roll({
      event: options.event,
      parts: rollParts,
      data,
      skipDialog: options.fastForward || skipRollDialogCheck(options.event),
      speaker: ChatMessage.getSpeaker({ actor: this }),
      flavor: game.i18n.format("OSE.roll.attribute", { attribute: label }),
      title: game.i18n.format("OSE.roll.attribute", { attribute: label }),
      chatMessage: options.chatMessage,
    });
  }

  rollHitDice(options = {}) {
    const actorType = this.type;

    const actorData = this.system;

    const label = game.i18n.localize("OSE.roll.hd");
    const hd = rollableHd(actorData.hp.hd);
    let rollParts = [hd];

    if (actorType === "character") {
      // A character always gains at least 1 hit point per Hit Die,
      // regardless of CON modifier.
      rollParts = [`max(${hd} + ${actorData.scores.con.mod * actorData.details.level}, ${hd[0]})`];
    }

    const data = {
      actor: this,
      roll: {
        type: "hitdice",
      },
    };

    // Roll and return
    return OseDice.Roll({
      event: options.event,
      parts: rollParts,
      data,
      skipDialog: true,
      speaker: ChatMessage.getSpeaker({ actor: this }),
      flavor: label,
      title: label,
    });
  }

  rollAppearing(options = {}) {
    const actorType = this.type;
    if (actorType !== "monster") return;

    const actorData = this.system;

    const rollParts = [];
    let label = "";
    if (options.check === "wilderness") {
      rollParts.push(actorData.details.appearing.w);
      label = game.i18n.localize("OSE.roll.appearingWilderness");
    } else {
      rollParts.push(actorData.details.appearing.d);
      label = game.i18n.localize("OSE.roll.appearingDungeon");
    }
    const data = {
      actor: this,
      roll: {
        type: {
          type: "appearing",
        },
      },
    };

    // Roll and return
    return OseDice.Roll({
      event: options.event,
      parts: rollParts,
      data,
      skipDialog: true,
      speaker: ChatMessage.getSpeaker({ actor: this }),
      flavor: game.i18n.format("OSE.roll.appearing", { type: label }),
      title: game.i18n.format("OSE.roll.appearing", { type: label }),
    });
  }

  /**
   * @param {import("../config").ExplorationSkill} expl - the exploration skill to test
   * @param {object} options - roll options
   * @param {Event} [options.event] - the originating UI event, used to position the roll dialog
   * @param {boolean} [options.fastForward] - whether to skip the roll dialog
   * @returns {OseDice.Roll | undefined} - the roll, or nothing for a non-character actor
   */
  rollExploration(expl, options = {}) {
    const actorType = this.type;
    if (actorType !== "character") return;
    const actorData = this.system;

    const label = game.i18n.localize(`OSE.exploration.${expl}.long`);
    const rollParts = ["1d6"];

    const data = {
      actor: this,
      roll: {
        type: "below",
        target: actorData.exploration[expl],
        blindroll: true,
      },
      details: game.i18n.format("OSE.roll.details.exploration", {
        expl: label,
      }),
    };

    // Roll and return
    return OseDice.Roll({
      event: options.event,
      parts: rollParts,
      data,
      skipDialog: options.fastForward || skipRollDialogCheck(options.event),
      speaker: ChatMessage.getSpeaker({ actor: this }),
      flavor: game.i18n.format("OSE.roll.exploration", { exploration: label }),
      title: game.i18n.format("OSE.roll.exploration", { exploration: label }),
    });
  }

  async rollDamage(attData, options = {}) {
    const rollData = {
      actor: this,
      item: attData.item,
      roll: {
        type: "damage",
      },
    };

    const dmgParts = [];
    if (attData.roll?.dmg) {
      dmgParts.push(attData.roll.dmg);
    } else {
      dmgParts.push("1d6");
    }

    // Damage roll
    return OseDice.Roll({
      event: options.event,
      parts: dmgParts,
      data: rollData,
      skipDialog: true,
      speaker: ChatMessage.getSpeaker({ actor: this }),
      flavor: `${attData.label} - ${game.i18n.localize("OSE.Damage")}`,
      title: `${attData.label} - ${game.i18n.localize("OSE.Damage")}`,
    });
  }

  async targetAttack(data, type, options) {
    // Homebrew: someone blinded or paralyzed can't attack
    if (stopByCondition(this, "cantAttack")) return;
    // Homebrew: a character's empty crossbow has to be reloaded first
    const weapon = this.type === "character" && !data.roll.slam ? this.items.get(data.item?._id) : undefined;
    // Shield Grip: a weapon in the shield hand is only being carried
    if (weapon && heldIn(weapon.system) === "off" && heldShield(this.items)) {
      ui.notifications.warn(game.i18n.format("OSE.homebrew.shield.handBusy", { weapon: weapon.name }));
      return;
    }
    const isEmpty = () => {
      if (!weapon) return false;
      const { offhand } = attackHands(this, weapon, type);
      return stopIfEmpty([weapon, ...(offhand ? [this.items.get(offhand.id)] : [])]);
    };
    if (game.user.targets.size > 0) {
      for (const t of [...game.user.targets.values()]) {
        if (await isEmpty()) return;
        data.roll.target = t;
        const attacked = await this.rollAttack(data, {
          type,
          skipDialog: options.skipDialog,
        });
        if (attacked) await endInvisible(this);
      }
    } else if (!(await isEmpty())) {
      const attacked = await this.rollAttack(data, { type, skipDialog: options.skipDialog });
      if (attacked) await endInvisible(this);
    }
  }

  /**
   * Constructs the attack roll formula for an attack
   *
   * @param {object} attData - the attack data
   * @param {OseItem} attData.item - the item being used in the attack
   * @param {OseActor} attData.actor - this actor (at least it should be!)
   * @param {object} attData.roll - the attack roll data
   * @param {string} attData.roll.save - the save roll that may be used against the attack
   * @param {OseActor} attData.roll.target - the target of the attack
   * @param {object} options - the type of attack and whether to skip the dialog
   * @param {string} options.type - the type of attack, i.e. melee or missile
   * @param {boolean} options.skipDialog - whether to skip the dialog
   * @returns {OseDice.Roll} - the attack roll with completed rollParts and other data
   */
  rollAttack(attData, options = {}) {
    const data = this.system;

    const { unarmed } = attData.roll;
    const withWeapon = attData.item?.name ?? (unarmed ? game.i18n.localize("OSE.homebrew.unarmed.name") : "");
    const label = withWeapon
      ? game.i18n.format("OSE.roll.attacksWith", { name: withWeapon })
      : game.i18n.format("OSE.roll.attacks", {
          name: this.name,
        });

    // Homebrew: a versatile weapon's damage depends on how it's held
    const weapon =
      attData.item && !attData.roll.slam ? (this.items?.get?.(attData.item._id) ?? attData.item) : attData.item;
    // Global and per-actor flag to leave a weapon's bonus out of damage
    const ignoreBonus =
      game.settings.get(game.system.id, "ignoreAttackBonusOnDamageRoll") || !!this.system.config?.ignoreBonusDamage;
    const hands = attackHands(this, weapon, options.type, ignoreBonus);

    const dmgParts = removeFalsyElements([
      // Weapon damage roll value
      unarmed
        ? `${UNARMED_DAMAGE}`
        : ((weapon && deadlyDice(this.items, weapon.name, weaponDamage(weapon.system ?? {}))) ?? "1d6"),
    ]);

    // Weapon Damage Bonus
    if (!ignoreBonus && attData.item?.system?.bonus) dmgParts.push(attData.item?.system?.bonus);

    const rollParts = ["1d20"];
    const ascending = game.settings.get(game.system.id, "ascendingAC");

    // Homebrew: armor no longer makes targets harder to hit, so every attack adds the
    // attacker's attack bonus to the d20 (taken from THAC0 when THAC0 is in use).
    const attackBonus = ascending ? Number(data.thac0?.bba) : 19 - Number(data.thac0?.value);
    if (Number.isFinite(attackBonus) && attackBonus) rollParts.push(attackBonus);
    const penalty = hindrances(this.appliedEffects).attack;
    if (penalty) rollParts.push(-penalty);

    // for each type of attack, add the Tweaks bonus only if it's non-zero
    // Homebrew: ability scores don't change attacks or damage
    let attackMods = [];

    if (options.type === "melee") attackMods = [data.thac0.mod.melee];

    dmgParts.push(...removeFalsyElements(attackMods));

    // Add missile mod to attack roll only (missile attacks don't get bonus damage)
    if (options.type === "missile") attackMods = [data.thac0.mod.missile];

    // Add weapon bonus to attack roll only (already added to dmgParts)
    if (attData.item) attackMods.push(attData.item?.system?.bonus);

    rollParts.push(...removeFalsyElements(attackMods));

    const damageMod = data.damage?.mod?.[options.type];
    if (damageMod) dmgParts.push(damageMod);

    const rollData = {
      actor: this,
      item: attData.item,
      itemId: attData.item?._id,
      roll: {
        type: options.type,
        thac0: data.thac0.value,
        dmg: dmgParts,
        save: attData.roll.save,
        target: attData.roll.target,
        damageType: attData.item?.system?.damageType ?? "",
        unarmed,
        weapon: attackWeapon(
          withWeapon,
          unarmed ? { damageType: "bludgeoning", tags: [] } : attData.item?.system,
          dmgParts,
        ),
        offhand: hands.offhand,
        versatile: hands.versatile,
        grip: hands.grip,
        bothActions: attData.roll.bothActions,
        choices: {
          ...attackChoices(this, attData.item?.system, options.type, hands),
          feat: attData.roll.bothActions && `OSE.homebrew.choice.${attData.roll.bothActions}`,
        },
      },
    };
    // Roll and return
    return OseDice.Roll({
      event: options.event,
      parts: rollParts,
      data: rollData,
      skipDialog: options.skipDialog,
      speaker: ChatMessage.getSpeaker({ actor: this }),
      flavor: label,
      flags: { ose: { roll: "attack", itemId: attData.item?._id } },
      title: label,
    });
  }

  /**
   * Apply damage (or healing) to this actor.
   * Homebrew: armor Damage Reduction comes off physical damage first, and a
   * helmet's Critical Damage Reduction comes off the extra dice of a critical hit.
   *
   * @param {number | string} amount - Damage rolled
   * @param {1 | -1} multiplier - 1 for damage, -1 for healing
   * @param {object} [options]
   * @param {number} [options.critExtra] - How much of the damage came from extra critical dice
   * @param {string} [options.damageType] - Slashing, piercing, magic... ("" if unknown)
   * @param {object[]} [options.parts] - The damage of each weapon used, with its traits (from an attack card)
   * @returns {Promise<OseActor>}
   */
  async applyDamage(amount = 0, multiplier = 1, { critExtra = 0, damageType = "", parts = [] } = {}) {
    const rolled = Math.floor(Number.parseInt(amount, 10) * multiplier) || 0;
    const { value, max } = this.system.hp;

    // Healing (or nothing to apply): armor doesn't get involved
    if (rolled <= 0) {
      return this.update({ "system.hp.value": Math.clamp(value - rolled, 0, max) });
    }

    // Each weapon's damage meets the armor on its own, with its own traits
    const armor = { dr: this.system.dr?.value ?? 0, critDr: this.system.dr?.crit ?? 0 };
    const hits = (parts.length ? parts : [{ amount: rolled, critExtra, damageType }]).map((part) =>
      reduceDamage({ ...part, ...armor }),
    );
    const [final, blocked, added] = ["final", "blocked", "added"].map((key) =>
      hits.reduce((n, hit) => n + hit[key], 0),
    );
    if (blocked > 0 || added > 0) {
      ui.notifications?.info(
        game.i18n.format(added > 0 ? "OSE.homebrew.armor.chopped" : "OSE.homebrew.armor.blocked", {
          added: String(added),
          name: this.name,
          final: String(final),
          rolled: String(rolled),
          blocked: String(blocked),
        }),
      );
    }

    // Update the Actor. The damage type is passed along so the 0 HP check knows which wound chart to use.
    return this.update({ "system.hp.value": Math.clamp(value - final, 0, max) }, { oseDamageType: damageType });
  }
}
