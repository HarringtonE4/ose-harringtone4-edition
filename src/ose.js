/**
 * @file The entry point for the OSE system
 *       We should handle most of our setup here.
 */
import OseActorSheetCharacter from "./module/actor/character-sheet";
import { ACTOR_DATA_MODELS } from "./module/actor/data-models";
import OseActor from "./module/actor/entity";
import OseActorSheetMonster from "./module/actor/monster-sheet";
import TokenRulerOSE from "./module/actor/token-ruler";
import trackableAttributes from "./module/actor/trackable-attributes";
import { describeDerivation } from "./module/classes/derive";
import { rollsStartingHp } from "./module/classes/levels";
import { startingProgress } from "./module/classes/progression";
import { OSECombat } from "./module/combat/combat";
import OSECombatTracker from "./module/combat/combat-tracker";
import { OSECombatant } from "./module/combat/combatant";
import { encumbranceVariant, OSE } from "./module/config";
import { augmentEffectConfig } from "./module/effects/effect-config";
import { migrateTweaks } from "./module/effects/tweak-effects";
import registerFVTTModuleAPIs from "./module/fvttModuleAPIs";
import * as chat from "./module/helpers-chat";
import handlebarsHelpers from "./module/helpers-handlebars";
import * as macros from "./module/helpers-macros";
import * as party from "./module/helpers-party";
import * as treasure from "./module/helpers-treasure";
import {
  activateSlamButton,
  addStatuses,
  fadeConditions,
  onConditionAdded,
  startFading,
} from "./module/homebrew/conditions";
import { onExhausted } from "./module/homebrew/exhaustion";
import { activateFearButtons, addTimeButton, endFearOf, endUnseenFear, onFearAdded } from "./module/homebrew/fear";
import { onFeatAdded } from "./module/homebrew/feats";
import { tintMonster } from "./module/homebrew/monster-icon";
import { addRoundStart, onRoundStart } from "./module/homebrew/round-start";
import { lowerAllShields, lowerShieldOnTurn } from "./module/homebrew/shield";
import {
  onCreateItem,
  onDeleteItem,
  onUpdateActor,
  onUpdateItem,
  syncAllDeities,
} from "./module/homebrew/spell-access";
import { activateLevelIcons, showOldStatuses } from "./module/homebrew/stacks";
import { activateDeathSaveButtons } from "./module/homebrew/zero-hp";
import { ITEM_DATA_MODELS } from "./module/item/data-models";
import OseItem from "./module/item/entity";
import OseItemSheet from "./module/item/item-sheet";
import { registerRollLinks } from "./module/journal/roll-links";
import { promptClassMigration, repairSpellSlotAdjustments } from "./module/migration";
import { convertSingleActor } from "./module/migration/convert-actor";
import OsePartySheet from "./module/party/party-sheet";
import templates from "./module/preloadTemplates";
import * as renderList from "./module/renderList";
import { initializeTokenRing, promptTokenRingSelection } from "./module/rings";
import registerSettings from "./module/settings";

/* -------------------------------------------- */
/*  Foundry VTT Initialization                  */
/* -------------------------------------------- */

Hooks.once("init", async () => {
  CONFIG.OSE = OSE;
  registerRollLinks();
  // Homebrew: the Quick-Start adventure was removed, so its character sheet tour isn't registered
  // Give modules a chance to add encumbrance schemes
  // They can do so by adding their encumbrance schemes
  // to CONFIG.OSE.encumbranceOptions
  Hooks.call("ose-setup-encumbrance");

  if (game.system.id === "ose-dev") {
    CONFIG.debug = {
      ...CONFIG.debug,
      combat: true,
    };
  }

  // Register custom system settings
  registerSettings();

  CONFIG.Combat.documentClass = OSECombat;
  CONFIG.Combatant.documentClass = OSECombatant;
  const isGroupInitiative = game.settings.get(game.system.id, "initiative") === "group";
  CONFIG.Combat.initiative = {
    decimals: 2,
    formula: isGroupInitiative ? OSECombat.GROUP_FORMULA : OSECombat.FORMULA,
  };

  CONFIG.Combat.fallbackTurnMarker = "icons/svg/circle.svg";
  CONFIG.ui.combat = OSECombatTracker;
  CONFIG.queries[`${game.system.id}.rollGroupInitiative`] = OSECombat.handleRollGroupQuery;
  CONFIG.Token.rulerClass = TokenRulerOSE;

  game.ose = {
    rollItemMacro: macros.rollItemMacro,
    rollTableMacro: macros.rollTableMacro,
    describeDerivation,
    startingProgress,
    rollsStartingHp,
    convertSingleActor,
  };

  // Init Party Sheet handler
  OsePartySheet.init();

  // Custom Handlebars helpers
  handlebarsHelpers();

  // Register APIs of Foundry VTT Modules we explicitly support that provide custom hooks
  registerFVTTModuleAPIs();

  // Homebrew: the token's list only has the statuses this game uses
  addStatuses();

  CONFIG.Actor.documentClass = OseActor;
  CONFIG.Item.documentClass = OseItem;

  CONFIG.Actor.dataModels = ACTOR_DATA_MODELS;
  CONFIG.Actor.trackableAttributes = trackableAttributes;
  CONFIG.Item.dataModels = ITEM_DATA_MODELS;

  // Register sheet application classes
  foundry.documents.collections.Actors.registerSheet(game.system.id, OseActorSheetCharacter, {
    types: ["character"],
    makeDefault: true,
    label: "OSE.SheetClassCharacter",
  });
  foundry.documents.collections.Actors.registerSheet(game.system.id, OseActorSheetMonster, {
    types: ["monster"],
    makeDefault: true,
    label: "OSE.SheetClassMonster",
  });

  foundry.documents.collections.Items.registerSheet(game.system.id, OseItemSheet, {
    makeDefault: true,
    label: "OSE.SheetClassItem",
  });

  await templates();
});

/**
 * This function runs after game data has been requested and loaded from the servers, so entities exist
 */
Hooks.once("setup", () => {
  // Localize CONFIG objects once up-front
  ["saves_short", "saves_long", "scores", "armor", "colors", "tags", "damage_types"].forEach((o) => {
    CONFIG.OSE[o] = Object.entries(CONFIG.OSE[o]).reduce((obj, e) => {
      obj[e[0]] = game.i18n.localize(e[1]);
      return obj;
    }, {});
  });

  // Custom languages
  const languages = game.settings.get(game.system.id, "languages");
  if (languages !== "") {
    const langArray = languages.split(",").map((s) => s.trim());
    CONFIG.OSE.languages = langArray;
  }
});

Hooks.once("ready", async () => {
  Hooks.on("hotbarDrop", (_bar, data, slot) => {
    if (["Macro", "RollTable", "Item"].includes(data.type)) {
      macros.createOseMacro(data, slot);
      // Returning false to stop the rest of hotbarDrop handling.
      return false;
    }
    // Any other type of drop can continue to be handled normally.
    return true;
  });

  // Homebrew: no welcome screen (it advertised the official paid modules)
  await promptTokenRingSelection();
  await migrateTweaks();
  // Homebrew: worlds that saved one of OSE's old encumbrance choices move to the one that counts every item
  if (game.user.isActiveGM && game.settings.get(game.system.id, "encumbranceOption") !== encumbranceVariant())
    await game.settings.set(game.system.id, "encumbranceOption", encumbranceVariant());
  await repairSpellSlotAdjustments();
  // Homebrew: keep Clerics' spells in step when a deity's list changes
  syncAllDeities();
  await promptClassMigration();
  // Homebrew: statuses from before 0.17.0 that Foundry left off the token
  await showOldStatuses();
});

// Party sheet control
Hooks.on("activateActorDirectory", party.addControl);

/**
 * @param {Application} app
 * @param {HTMLElement} html
 */
Hooks.on("renderSettings", async (_app, html) => {
  const gamesystem = html.querySelector("section.info");
  const template = `${OSE.systemPath()}/templates/chat/license.html`;
  const rendered = await foundry.applications.handlebars.renderTemplate(template);
  gamesystem.insertAdjacentHTML("afterend", rendered);
});

Hooks.on("renderChatLog", (_app, html) => OseItem.chatListeners(html));
Hooks.on("getChatLogEntryContext", chat.addChatMessageContextOptions);
Hooks.on("getChatMessageContextOptions", chat.addChatMessageContextOptions);
Hooks.on("renderChatMessageHTML", chat.addChatMessageButtons);
Hooks.on("renderRollTableSheet", treasure.augmentTable);
Hooks.on("renderActiveEffectConfig", augmentEffectConfig);
Hooks.on("updateActor", party.update);

// Homebrew: the Save vs Death and wound chart buttons (the card is posted from OseActor.update)
Hooks.on("renderChatMessageHTML", activateDeathSaveButtons);

// Homebrew: Fear, its morale checks, how it ends out of sight, and the buttons that cause it
Hooks.on("canvasReady", endUnseenFear);
Hooks.on("updateWall", endUnseenFear);
Hooks.on("createWall", endUnseenFear);
Hooks.on("updateToken", (_token, changed) => {
  if (["x", "y", "elevation", "level"].some((key) => key in changed)) endUnseenFear();
});
Hooks.on("deleteToken", endFearOf);
Hooks.on("getSceneControlButtons", addTimeButton);
Hooks.on("createActiveEffect", onFearAdded);
Hooks.on("createActiveEffect", onExhausted);
// One icon for each status: left click adds a stack, right click takes one off
Hooks.on("renderTokenHUD", activateLevelIcons);
Hooks.on("renderChatMessageHTML", activateFearButtons);

// Homebrew: the conditions. They say what they do, and wear off with time. Their turn events are in OSECombat
Hooks.on("preCreateActiveEffect", startFading);
Hooks.on("updateWorldTime", fadeConditions);
Hooks.on("createActiveEffect", onConditionAdded);
Hooks.on("renderChatMessageHTML", activateSlamButton);

// Homebrew: every fight has a Start of Round entry, and its turn opens a window for the DM
Hooks.on("createCombat", addRoundStart);
Hooks.on("updateCombat", onRoundStart);

// Homebrew: monsters without a picture of their own get a random colour on the map
Hooks.on("preCreateToken", tintMonster);

// Homebrew: a raised shield comes down at the start of the character's next turn
Hooks.on("updateCombat", lowerShieldOnTurn);

// Homebrew: some feats ask which weapon, spell or skill they are for
Hooks.on("createItem", onFeatAdded);

// Homebrew: spell books carry their spells, and deities grant theirs
Hooks.on("createItem", onCreateItem);
Hooks.on("updateItem", onUpdateItem);
Hooks.on("deleteItem", onDeleteItem);
Hooks.on("updateActor", onUpdateActor);
Hooks.on("deleteCombat", lowerAllShields);

/**
 * @param {OSECombatTracker} app - The combat tracker application
 * @param {HTMLElement} html - The HTML element of the combat tracker
 */
Hooks.on("renderCombatTracker", (app, html) => app.renderGroups(html));
/**
 * @param {foundry.documents.CombatantGroup} combatantGroup - The combatant group being updated
 */
Hooks.on("updateCombatantGroup", async (combatantGroup) => {
  await combatantGroup.parent?.onUpdateCombatantGroup();
});
/** @param {OSECombatant} combatant */
Hooks.on("createCombatant", (combatant) => {
  if (game.settings.get(game.system.id, "initiative") !== "group" || !game.users.activeGM?.isSelf) {
    return;
  }
  combatant.assignGroup();
});

Hooks.on("renderCompendium", renderList.RenderCompendium);
Hooks.on("activateItemDirectory", renderList.RenderItemDirectory);

Hooks.on("OSE.Party.showSheet", OsePartySheet.showPartySheet);
Hooks.once("initializeDynamicTokenRingConfig", initializeTokenRing);
