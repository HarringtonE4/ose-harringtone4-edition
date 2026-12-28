/**
 * @file The base class we use for Character and Monster sheets. Shared behavior goes here!
 */
import { readChanges } from "../classes/effects";
import { withoutOverrides } from "../effects/form-overrides";
import skipRollDialogCheck from "../helpers-behaviour";
import { attackHands, slamWeapon } from "../homebrew/attack";
import { deadlyDice } from "../homebrew/deadly-weapon";
import { heldWeapons } from "../homebrew/hands";
import { stopForIntimidate } from "../homebrew/panic";
import { baseRateFromEncounter, encounterRate } from "../homebrew/rules";
import { signed, weaponNumbers } from "../homebrew/sheet-view";
import {
  ALWAYS_SHOW,
  isPermanent,
  kindOf,
  lowerLevel,
  raiseLevel,
  stackText,
  stackUnit,
  statusNote,
} from "../homebrew/stacks";
import { weaponTraits } from "../homebrew/traits";
import { displayItemInChat } from "../sheet/chat-helpers";
import { bindInventoryContextMenu } from "../sheet/context-menu";
import { prepareActorContext } from "../sheet/data-context";
import { chooseItemType, openEntityTweaksFor } from "../sheet/dialogs";
import {
  onContainerItemAdd,
  onContainerItemRemove,
  onDragStartItem,
  onDropFolder,
  onDropItem,
  onDropItemCreate,
} from "../sheet/drag-drop";
import {
  createItem,
  promptRemoveItemFromActor,
  removeItemFromActor,
  resetSpells,
  rollItem,
  updateItemQuantity,
  updateSpell,
  useConsumable,
} from "../sheet/inventory-actions";
import { toggleContainedItems, toggleItemCategory, toggleItemSummary } from "../sheet/listeners";
import { durationText, groupEffects, lengthKey } from "./effects-list";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

export default class OseActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    // Always light.
    classes: ["ose", "sheet", "actor", "themed", "theme-light"],
    form: { submitOnChange: true },
    window: {
      resizable: true,
      controls: [
        {
          action: "configureActor",
          icon: "fas fa-code",
          label: "OSE.dialog.tweaks",
          ownership: "OWNER",
          visible: function () {
            return this.isEditable;
          },
        },
      ],
    },
    actions: {
      configureActor: OseActorSheet._onConfigureActor,
      rollAbilityScore: OseActorSheet._onRollAbilityScore,
      rollSave: OseActorSheet._onRollSave,
      rollAttack: OseActorSheet._onRollAttack,
      rollHitDice: OseActorSheet._onRollHitDice,
      rollItem: OseActorSheet._onRollItem,
      toggleCategory: OseActorSheet._onToggleCategory,
      toggleContained: OseActorSheet._onToggleContained,
      toggleSummary: OseActorSheet._onToggleSummary,
      showItem: OseActorSheet._onShowItem,
      createItem: OseActorSheet._onCreateItem,
      editItem: OseActorSheet._onEditItem,
      deleteItem: OseActorSheet._onDeleteItem,
      consumableSpend: OseActorSheet._onConsumableSpend,
      consumableRestore: OseActorSheet._onConsumableRestore,
      resetSpells: OseActorSheet._onResetSpells,
      createEffect: OseActorSheet._onCreateEffect,
      editEffect: OseActorSheet._onEditEffect,
      toggleEffect: OseActorSheet._onToggleEffect,
      deleteEffect: OseActorSheet._onDeleteEffect,
      changeEffect: OseActorSheet._onChangeEffect,
      pinEffect: OseActorSheet._onPinEffect,
    },
  };

  _onSubmitForm(formConfig, event) {
    // Check if the document exists before ProseMirror tries to save a deleted document.
    if (!this.document.collection?.has(this.document.id)) return;
    return super._onSubmitForm(formConfig, event);
  }

  /**
   * @param {string} _tabId
   * @returns {boolean} Whether the tab is shown for this actor.
   */
  _isTabVisible(_tabId) {
    return true;
  }

  _effectsTabEnabled() {
    return game.settings.get(game.system.id, "effectsTab");
  }

  #effectGroups() {
    const rows = [...this.actor.allApplicableEffects()].map((e) => {
      const own = e.parent === this.actor;
      const kind = kindOf(e);
      const length = lengthKey(e._source?.duration ?? {});
      const dead = !!e.statuses?.has(CONFIG.specialStatusEffects.DEFEATED);
      return {
        uuid: e.uuid,
        name: e.name,
        img: e.img,
        disabled: e.disabled,
        // Homebrew: a status is only temporary if it loses a stack each round, or has a set time
        temporary: e.statuses?.size ? !!length || stackUnit(kind) === "rounds" : e.isTemporary,
        permanent: dead || isPermanent(e),
        source: own ? null : (e.parent?.name ?? null),
        // What the status does, for the ones the players keep track of
        note: kind ? statusNote(kind) : "",
        duration: durationText(e.duration ?? {}, (k) => game.i18n.localize(k)) || stackText(e),
        adjustable: own && !!(kind || length),
        pinnable: own && !dead,
      };
    });
    // Include any class's prime requisite XP adjustment.
    for (const cls of this.actor.system.classes ?? []) {
      const bonus = this.actor.system.classXpBonus(cls);
      if (!bonus) continue;
      rows.push({
        uuid: cls.uuid,
        name: game.i18n.format("OSE.effects.ClassXp", { bonus: bonus > 0 ? `+${bonus}` : `${bonus}` }),
        img: cls.img,
        disabled: false,
        temporary: false,
        source: cls.name,
        duration: "",
        fixed: true,
      });
    }
    return groupEffects(rows).map((g) => ({
      ...g,
      label: `OSE.effects.${g.key}`,
      create: g.key !== "inactive",
    }));
  }

  _getTabsConfig(group) {
    const config = super._getTabsConfig(group);
    if (!config) return config;
    const tabs = config.tabs.filter((tab) => this._isTabVisible(tab.id));
    if (!tabs.some((tab) => tab.id === this.tabGroups[group])) this.tabGroups[group] = tabs[0]?.id;
    return { ...config, tabs };
  }

  get title() {
    if (!this.actor.isToken) return this.actor.name;
    return `[${game.i18n.localize(foundry.documents.TokenDocument.metadata.label)}] ${this.actor.name}`;
  }

  /**
   * IDs for items on the sheet that have been expanded.
   * @type {Set<string>}
   */
  _expanded = new Set();

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    return Object.assign(context, {
      ...this.actor.toObject(false),
      system: this.actor.system,
      // Homebrew: the Movement box shows the encounter rate
      encounterMovement: encounterRate(this.actor.system.movement.base),
      cssClass: this.options.classes.join(" "),
      ...(await prepareActorContext(this.actor, this._expanded)),
      effectGroups: this._effectsTabEnabled() ? this.#effectGroups() : null,
    });
  }

  // Homebrew: the six ability score diamonds.
  _scoreView() {
    const { scores } = this.actor.system;
    return ["str", "int", "wis", "dex", "con", "cha"].map((key) => ({
      key,
      label: `OSE.scores.${key}.short`,
      long: `OSE.scores.${key}.long`,
      value: scores[key].value,
      mod: signed(scores[key].mod),
    }));
  }

  // Homebrew: the attack, damage and traits shown beside a weapon.
  _weaponView(item) {
    const scope = game.system.id;
    const type = CONFIG.OSE.damage_types?.[item.system.damageType];
    return {
      ...weaponNumbers(this.actor.system, item.system, {
        monster: this.actor.type !== "character",
        ascending: game.settings.get(scope, "ascendingAC"),
        ignoreBonus: this.#ignoreBonus,
        ...this.#feats(item),
      }),
      traits: weaponTraits(item.system)
        // (each trait stays on one line, so a range never breaks in the middle)
        .map((t) => t.name.replaceAll(" ", "\u00a0").replaceAll("-", "\u2060-\u2060"))
        .join(", "),
      damageType: type ? game.i18n.localize(type) : "",
    };
  }

  // Homebrew: what Shield Grip and Deadly Weapon change about a weapon's numbers
  #feats(item) {
    return {
      grip: attackHands(this.actor, item, "melee").grip,
      deadly: (dice) => deadlyDice(this.actor.items, item.name, dice),
    };
  }

  // Is a weapon's own bonus left out of damage?
  get #ignoreBonus() {
    return (
      game.settings.get(game.system.id, "ignoreAttackBonusOnDamageRoll") ||
      !!this.actor.system.config?.ignoreBonusDamage
    );
  }

  // Homebrew: what the Attack button on a character's Combat tab says.
  _attackView() {
    const { main, off } = heldWeapons(this.actor.items);
    const weapon = main ?? off ?? slamWeapon(this.actor);
    if (!weapon) return { name: game.i18n.localize("OSE.homebrew.unarmed.name"), attack: "", damage: "" };
    // (a shield slam on top of a weapon is a choice, so it isn't counted here)
    const offhand = (type) => {
      const hand = attackHands(this.actor, weapon, type, this.#ignoreBonus).offhand;
      return hand?.optional ? null : hand;
    };
    const ways = { melee: offhand("melee"), missile: offhand("missile") };
    return {
      name: main && off ? `${main.name} + ${off.name}` : weapon.name,
      ...weaponNumbers(this.actor.system, weapon.system, {
        ascending: game.settings.get(game.system.id, "ascendingAC"),
        ignoreBonus: this.#ignoreBonus,
        offhand: ways,
        ...this.#feats(weapon),
      }),
    };
  }

  _getItemFromActor(element) {
    return this.actor.items.get(element.closest(".item-entry")?.dataset.itemId);
  }

  // Delegates retained as instance methods so subclasses (and tests) can override.
  _removeItemFromActor(item) {
    return removeItemFromActor(this.actor, item);
  }
  _promptRemoveItemFromActor(item) {
    return promptRemoveItemFromActor(this, item);
  }
  _chooseItemType(choices) {
    return chooseItemType(choices);
  }
  _onContainerItemAdd(item, target) {
    return onContainerItemAdd(this, item, target);
  }
  _onContainerItemRemove(item, container) {
    return onContainerItemRemove(this, item, container);
  }
  _onDropItemCreate(droppedItem, targetContainer) {
    return onDropItemCreate(this, droppedItem, targetContainer);
  }
  _onDropFolder(event, folder) {
    return onDropFolder(this, event, folder);
  }
  _onDropItem(event, item) {
    if (!this.actor.isOwner) return null;
    return onDropItem(this, event, item);
  }
  _onDragStart(event) {
    return onDragStartItem(this, event);
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    bindInventoryContextMenu(this, this.element);
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    if (!this.isEditable) return;
    this.#lockOverriddenFields();
    for (const input of this.element.querySelectorAll(".quantity input, .memorize input, .counter input")) {
      input.addEventListener("click", (event) => event.target.select());
    }
  }

  _processFormData(event, form, formData) {
    const { flattenObject, expandObject } = foundry.utils;
    const data = flattenObject(super._processFormData(event, form, formData));
    const result = expandObject(withoutOverrides(data, this.#overriddenPaths()));
    // Homebrew: the Movement box holds the encounter rate, but the base rate is what gets saved.
    const movement = result.system?.movement;
    if (movement && "base" in movement) {
      movement.base = baseRateFromEncounter(movement.base, this.actor.system.movement.base);
    }
    return result;
  }

  #overriddenPaths() {
    return Object.keys(foundry.utils.flattenObject(this.actor.overrides ?? {}));
  }

  #effectsChanging(path) {
    return this.actor.appliedEffects.filter((e) => readChanges(e).some((c) => c.key === path));
  }

  // Fields an effect changes are locked.
  #lockOverriddenFields() {
    for (const path of this.#overriddenPaths()) {
      for (const input of this.element.querySelectorAll(`input[name="${path}"]`)) {
        const names = this.#effectsChanging(path).map((e) => e.name);
        if (!names.length) continue;
        input.readOnly = true;
        input.classList.add("effect-locked");
        input.dataset.tooltip = game.i18n.format("OSE.effects.Locked", { effects: names.join(", ") });
        input.addEventListener("click", () => this.#offerToDisable(path));
      }
    }
  }

  async #offerToDisable(path) {
    const effects = this.#effectsChanging(path);
    const list = effects.map((e) => `<li>${foundry.utils.escapeHTML(e.name)}</li>`).join("");
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("OSE.effects.LockedTitle") },
      content: `<p>${game.i18n.localize("OSE.effects.LockedPrompt")}</p><ul>${list}</ul>`,
      rejectClose: false,
    });
    if (ok) for (const effect of effects) await effect.update({ disabled: true });
  }

  // Item row inputs update the item, not the actor.
  _onChangeForm(formConfig, event) {
    const input = event.target;
    const update = input.closest(".quantity") ? updateItemQuantity : input.closest(".memorize") && updateSpell;
    if (update) return update(this._getItemFromActor(input), input.dataset.field, Number.parseInt(input.value, 10));
    return super._onChangeForm(formConfig, event);
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  static _onConfigureActor() {
    return openEntityTweaksFor(this);
  }

  static _onRollAbilityScore(event, target) {
    const { score, stat } = target.closest(".ability-score").dataset;
    if (score) return this.actor.rollCheck(score, { event });
    if (stat === "lr") return this.actor.rollLoyalty({ event });
  }

  static _onRollSave(event, target) {
    return this.actor.rollSave(target.closest("[data-save]").dataset.save, { event });
  }

  static _onRollAttack(event, target) {
    const { attack } = target.closest(".attack").dataset;
    return this.actor.targetAttack({ roll: {} }, attack, { type: attack, skipDialog: skipRollDialogCheck(event) });
  }

  static _onRollHitDice(event) {
    return this.actor.rollHitDice({ event });
  }

  static _onRollItem(event, target) {
    const entry = this._getItemFromActor(target);
    // Homebrew: Intimidate has no dice of its own, so its row isn't "rollable"
    if (entry && stopForIntimidate(entry)) return;
    const item = target.closest(".item-rollable") && entry;
    if (item) return rollItem(item, { skipDialog: skipRollDialogCheck(event) });
  }

  static _onToggleCategory(event, target) {
    if (!event.target.closest("input, .item-controls")) return toggleItemCategory(target);
  }

  static _onToggleContained(_event, target) {
    return toggleContainedItems(target);
  }

  static _onToggleSummary(_event, target) {
    return toggleItemSummary(this, target);
  }

  static _onShowItem(_event, target) {
    return displayItemInChat(this, target);
  }

  static _onCreateItem(_event, target) {
    if (this.isEditable) return createItem(this, target);
  }

  static _onEditItem(_event, target) {
    if (this.isEditable) return this._getItemFromActor(target)?.sheet.render({ force: true });
  }

  static _onDeleteItem(_event, target) {
    const item = this._getItemFromActor(target);
    if (this.isEditable && item) return this._promptRemoveItemFromActor(item);
  }

  static async _onCreateEffect(_event, target) {
    if (!this.isEditable) return;
    // Homebrew: an effect goes in the list whose + was clicked. A temporary one starts with 1 round. They all show on the token
    const { group } = target.dataset;
    const permanent = group === "permanent";
    const oneRound = game.release?.generation >= 14 ? { value: 1, units: "rounds" } : { rounds: 1 };
    const [effect] = await this.actor.createEmbeddedDocuments("ActiveEffect", [
      {
        name: game.i18n.localize("OSE.effects.New"),
        img: "icons/svg/aura.svg",
        showIcon: ALWAYS_SHOW,
        ...(group === "temporary" && { duration: oneRound }),
        ...(permanent && { flags: { [game.system.id]: { permanent } } }),
      },
    ]);
    effect?.sheet.render(true);
  }

  static _onEditEffect(_event, target) {
    fromUuidSync(target.closest("[data-effect-uuid]")?.dataset.effectUuid)?.sheet.render(true);
  }

  static _onToggleEffect(_event, target) {
    const effect = fromUuidSync(target.closest("[data-effect-uuid]")?.dataset.effectUuid);
    if (this.isEditable && effect) return effect.update({ disabled: !effect.disabled });
  }

  // Homebrew: the + and - of an effect add or take off a stack, or 1 round (or minute, or whatever it's counted in)
  static async _onChangeEffect(_event, target) {
    const effect = fromUuidSync(target.closest("[data-effect-uuid]")?.dataset.effectUuid);
    if (!this.isEditable || effect?.parent !== this.actor) return;
    const by = Number(target.dataset.by);
    const { duration } = effect._source;
    const length = lengthKey(duration ?? {});
    if (length) {
      const left = duration[length] + by;
      return left > 0 ? effect.update({ [`duration.${length}`]: left }) : effect.delete();
    }
    const kind = kindOf(effect);
    if (kind) return by > 0 ? raiseLevel(this.actor, kind) : lowerLevel(this.actor, kind);
  }

  // Homebrew: move an effect to the permanent list, or back
  static _onPinEffect(_event, target) {
    const effect = fromUuidSync(target.closest("[data-effect-uuid]")?.dataset.effectUuid);
    if (!this.isEditable || effect?.parent !== this.actor) return;
    return effect.update({ [`flags.${game.system.id}.permanent`]: !isPermanent(effect) });
  }

  static async _onDeleteEffect(_event, target) {
    const effect = fromUuidSync(target.closest("[data-effect-uuid]")?.dataset.effectUuid);
    if (!this.isEditable || effect?.parent !== this.actor) return;
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("OSE.effects.Delete") },
      content: `<p>${game.i18n.format("OSE.effects.DeleteConfirm", { name: foundry.utils.escapeHTML(effect.name) })}</p>`,
      rejectClose: false,
    });
    if (ok) return effect.delete();
  }

  static _onConsumableSpend(_event, target) {
    if (this.isEditable) return useConsumable(this, target, true);
  }

  static _onConsumableRestore(_event, target) {
    if (this.isEditable) return useConsumable(this, target, false);
  }

  static _onResetSpells(_event, target) {
    if (this.isEditable) return resetSpells(this, target);
  }
}
