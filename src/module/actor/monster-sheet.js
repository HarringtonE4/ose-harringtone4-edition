/**
 * @file The sheet class for Actors of type Monster
 */

import { monsterCasterLevel } from "../classes/spells";
import OSE from "../config";
import { archetypeOptions } from "../homebrew/archetypes";
import { monsterHitDiceCount, spellManaCost } from "../homebrew/rules";
import { sizeFor, sortSpells } from "../homebrew/sheet-view";
import OseActorSheet from "./actor-sheet";
import { addTreasureTable, removeTreasureTable, treasureSummary } from "./treasure-links";

const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Extend the basic ActorSheet with some very simple modifications
 */
export default class OseActorSheetMonster extends OseActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["monster"],
    position: { width: 820, height: 720 },
    actions: {
      rollMorale: OseActorSheetMonster._onRollMorale,
      rollReaction: OseActorSheetMonster._onRollReaction,
      rollAppearing: OseActorSheetMonster._onRollAppearing,
      rollHP: OseActorSheetMonster._onRollHP,
      cyclePattern: OseActorSheetMonster._onCyclePattern,
      resetAttacks: OseActorSheetMonster._onResetAttacks,
      generateSaves: OseActorSheetMonster._onGenerateSaves,
    },
  };

  static PARTS = {
    sheet: {
      root: true,
      template: "systems/__SYSTEM_ID__/dist/templates/actors/monster-sheet.html",
      scrollable: [
        ".ink-side",
        ...["attributes", "inventory", "spells", "notes", "effects"].map((tab) => `.tab[data-tab="${tab}"]`),
      ],
    },
  };

  static TABS = {
    primary: {
      tabs: [
        { id: "attributes", label: "OSE.homebrew.sheet.combat" },
        { id: "inventory", label: "OSE.homebrew.sheet.gear" },
        { id: "spells", label: "OSE.category.spells" },
        { id: "notes", label: "OSE.category.notes" },
        { id: "effects", label: "OSE.category.effects" },
      ],
      initial: "attributes",
    },
  };

  _isTabVisible(tabId) {
    if (tabId === "notes") return true;
    if (!this.actor.isOwnerOrObserver) return false;
    if (tabId === "spells") return this.actor.system.spells.enabled;
    if (tabId === "effects") return this._effectsTabEnabled();
    return true;
  }

  /**
   * Organize and classify Owned Items for Character sheets
   *
   * @param data
   * @private
   */
  _prepareItems(data) {
    // Assign and return
    data.owned = {
      weapons: this.actor.system.weapons,
      items: this.actor.system.items,
      containers: this.actor.system.containers,
      armors: this.actor.system.armor,
      treasures: this.actor.system.treasures,
    };

    // Homebrew: weapons also show their attack and damage
    data.attackPatterns = Object.entries(this.actor.system.attackPatterns).map(([pattern, items]) => ({
      pattern,
      rows: items.map((item) => ({ item, ...(item.type === "weapon" ? this._weaponView(item) : {}) })),
    }));
    data.ink = {
      scores: this._scoreView(),
      nameSize: sizeFor(this.actor.name, 16, 24),
      hdSize: sizeFor(this.actor.system.hp?.hd, 3, 5),
      // Homebrew: monsters cast with mana, like characters
      spells: this.actor.system.spells.enabled
        ? sortSpells(this.actor.items.filter((i) => i.type === "spell" && !i.system.containerId)).map((item) => ({
            item,
            cost: spellManaCost(item.system),
          }))
        : null,
    };
    data.spells = this.actor.system.spells.spellList;
  }

  async _prepareContext(options) {
    const data = await super._prepareContext(options);
    // Prepare owned items
    this._prepareItems(data);

    // Settings
    data.config.morale = game.settings.get(game.system.id, "morale");
    const enrichOptions = { relativeTo: this.actor, secrets: game.user.isGM };
    data.treasureLink = await TextEditor.enrichHTML(this.actor.system.details.treasure.table, enrichOptions);
    const { table, type } = this.actor.system.details.treasure;
    const summary = treasureSummary(table, type);
    if (summary)
      data.treasureMenu = { first: await TextEditor.enrichHTML(summary.first, enrichOptions), more: summary.more };
    data.isNew = this.actor.isNew();
    // Shown as the placeholder when no caster level is set.
    data.casterLevelFallback = monsterCasterLevel(null, this.actor.system.hp?.hd ?? "");
    data.casterLevelValue = this.actor._source.system.spells?.casterLevel ?? "";

    data.enrichedBiography = await TextEditor.enrichHTML(this.actor.system.details.biography, enrichOptions);

    // Monsters don't show an encumbrance bar
    data.encumbranceTemplate = "";

    return data;
  }

  /**
   * Monster creation helpers
   */
  async generateSave() {
    const choices = CONFIG.OSE.monster_saves;

    // Homebrew: start with the number of hit dice from the monster's sheet (e.g. "3d8" becomes "3")
    const templateData = {
      choices,
      hd: monsterHitDiceCount(this.actor.system.hp?.hd),
      archetypes: archetypeOptions(),
    };
    const dlg = await foundry.applications.handlebars.renderTemplate(
      `${OSE.systemPath()}/templates/actors/dialogs/monster-saves.html`,
      templateData,
    );
    // Create Dialog window
    return new foundry.applications.api.DialogV2({
      window: { title: game.i18n.localize("OSE.dialog.generateSaves") },
      position: {
        width: 400,
      },
      content: dlg,
      buttons: [
        {
          action: "ok",
          label: game.i18n.localize("OSE.Ok"),
          icon: "fas fa-check",
          default: true,
          callback: (_event, button) => {
            const { hd, archetype } = new foundry.applications.ux.FormDataExtended(button.form).object;
            this.actor.generateSave(hd.replace(/[^\d+.-]/g, ""), archetype);
          },
        },
        {
          action: "cancel",
          icon: "fas fa-times",
          label: game.i18n.localize("OSE.Cancel"),
          callback: () => {},
        },
      ],
    }).render({ force: true });
  }

  async _onDrop(event) {
    // Read the data before awaiting.
    const data = TextEditor.getDragEventData(event);
    await super._onDrop(event);
    if (data.type !== "RollTable" || !this.isEditable) return;

    let link = "";
    if (data.pack) {
      const tableDatum = game.packs.get(data.pack).index.find((el) => el._id === data.id);
      link = `@UUID[${data.uuid}]{${tableDatum.name}}`;
    } else {
      link = `@UUID[${data.uuid}]`;
    }
    const table = addTreasureTable(this.actor.system.details.treasure.table, link);
    this.actor.update({ "system.details.treasure.table": table });
  }

  /* -------------------------------------------- */
  async _resetAttacks() {
    return Promise.all(
      this.actor.items
        .filter((i) => i.type === "weapon")
        .map((weapon) =>
          weapon.update({
            "system.counter.value": Number.parseInt(weapon.system.counter.max, 10),
          }),
        ),
    );
  }

  async _updateAttackCounter(item, field, value) {
    if (field === "value") return item.update({ "system.counter.value": value });
    if (field === "max") return item.update({ "system.counter.max": value });
  }

  _cycleAttackPatterns(target) {
    const item = this._getItemFromActor(target);
    const currentColor = item.system.pattern;
    // Attack patterns include all OSE colors and transparent
    const colors = Object.keys(CONFIG.OSE.colors);
    colors.push("transparent");
    let index = colors.indexOf(currentColor);
    if (index + 1 === colors.length) {
      index = 0;
    } else {
      index++;
    }
    item.update({
      "system.pattern": colors[index],
    });
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    for (const link of this.element.querySelectorAll(".treasure-links a"))
      link.dataset.tooltip = link.textContent.trim();
    this.element.querySelector(".treasure-table")?.addEventListener("contextmenu", (event) => {
      const uuid = event.target.closest("a[data-uuid]")?.dataset.uuid;
      if (!uuid || !this.isEditable) return;
      const table = removeTreasureTable(this.actor.system.details.treasure.table, uuid);
      this.actor.update({ "system.details.treasure.table": table });
    });
  }

  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    // Homebrew: a monster at full mana stays full when the DM changes its maximum
    const mana = data.system?.mana;
    const now = this.actor.system.mana;
    if (mana && now.value === now.max && Number(mana.value) === now.value) mana.value = mana.max;
    return data;
  }

  _onChangeForm(formConfig, event) {
    const input = event.target;
    if (input.closest(".counter")) {
      return this._updateAttackCounter(
        this._getItemFromActor(input),
        input.dataset.field,
        Number.parseInt(input.value, 10),
      );
    }
    return super._onChangeForm(formConfig, event);
  }

  static _onRollMorale(event) {
    return this.actor.rollMorale({ event });
  }

  static _onRollReaction(event) {
    return this.actor.rollReaction({ event });
  }

  static _onRollAppearing(event, target) {
    return this.actor.rollAppearing({ event, check: target.closest(".check-field").dataset.check });
  }

  static _onRollHP(event) {
    if (this.isEditable) return this.actor.rollHP({ event });
  }

  static _onCyclePattern(_event, target) {
    if (this.isEditable) return this._cycleAttackPatterns(target);
  }

  static _onResetAttacks() {
    if (this.isEditable) return this._resetAttacks();
  }

  static _onGenerateSaves() {
    if (this.isEditable) return this.generateSave();
  }
}
