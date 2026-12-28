/**
 * @file Helpful methods for dealing with OSE-specific dice logic
 */
import OSE from "./config";
import { getRollMode, getRollModes } from "./helpers-message-mode";
import { combineWeapons, readChoices } from "./homebrew/attack";
import { attackNotes, givesPanic, reactionNotes, slamAlwaysGives, slamGives } from "./homebrew/attack-notes";
import { spendShot } from "./homebrew/reload";
import {
  againstConditions,
  assassinationEffect,
  attackOutcome,
  BACKSTAB,
  criticalDice,
  DAMAGE_TYPES,
  extraDie,
  grazeDamage,
  hasTalent,
  isRangedAttack,
  POINT_BLANK,
  RAISED_SHIELD_DEF,
  TORCH_FIRE,
  UNARMED_DAMAGE,
} from "./homebrew/rules";

const OseDice = {
  async sendRoll({
    parts = [],
    data = {},
    title = null,
    flavor = null,
    speaker = null,
    form = null,
    chatMessage = true,
  } = {}) {
    const template = `${OSE.systemPath()}/templates/chat/roll-result.html`;

    const chatData = {
      user: game.user.id,
      speaker,
    };

    const templateData = {
      title,
      flavor,
      data,
      config: CONFIG.OSE,
    };

    // Optionally include a situational bonus
    if (form?.bonus.value) {
      parts.push(form.bonus.value);
    }

    const roll = new Roll(parts.join("+"), data);
    await roll.evaluate({ allowStrings: true });

    // Convert the roll to a chat message and return the roll
    let rollMode = getRollMode();
    rollMode = form ? form.rollMode.value : rollMode;

    // Force blind roll (ability formulas)
    if (!form && data.roll.blindroll) {
      rollMode = game.user.isGM ? "selfroll" : "blindroll";
    }

    if (["gmroll", "blindroll"].includes(rollMode)) chatData.whisper = ChatMessage.getWhisperRecipients("GM");
    if (rollMode === "selfroll") chatData.whisper = [game.user._id];
    if (rollMode === "blindroll") {
      chatData.blind = true;
      data.roll.blindroll = true;
    }

    templateData.result = OseDice.digestResult(data, roll);

    return new Promise((resolve) => {
      roll.render().then((r) => {
        templateData.rollOSE = r;
        foundry.applications.handlebars.renderTemplate(template, templateData).then((content) => {
          chatData.content = content;
          // Dice So Nice
          if (game.dice3d) {
            game.dice3d.showForRoll(roll, game.user, true, chatData.whisper, chatData.blind).then(() => {
              if (chatMessage !== false) ChatMessage.create(chatData);
              resolve(roll);
            });
          } else {
            chatData.sound = CONFIG.sounds.dice;
            if (chatMessage !== false) ChatMessage.create(chatData);
            resolve(roll);
          }
        });
      });
    });
  },

  /**
   * Digesting results depending on type of roll
   *
   * @param {object} data - Contains roll data, including what type of check
   * @param {object} roll - Evaluated Roll returned object
   * @returns {object} - Object containing the evaluated data // @todo DigestResult
   */
  digestResult(data, roll) {
    // @todo: Extract this to a DigestResult type/interface
    const result = {
      isSuccess: false,
      isFailure: false,
      target: data.roll.target,
      total: roll.total,
      direction: "",
    };

    const die = roll.dice?.[0]?.results?.[0]?.result ?? roll.total;
    // eslint-disable-next-line default-case
    switch (data.roll.type) {
      case "result": {
        result.direction = "OSE.roll.direction.exactly";
        if (roll.total === result.target) {
          result.isSuccess = true;
        } else {
          result.isFailure = true;
        }

        break;
      }

      case "above": {
        result.direction = "OSE.roll.direction.orHigher";
        // SAVING THROWS, LOYALTY
        if (roll.total >= result.target) {
          result.isSuccess = true;
        } else {
          result.isFailure = true;
        }

        break;
      }

      case "below": {
        result.direction = "OSE.roll.direction.orLower";
        // EXPLORATION
        if (roll.total <= result.target) {
          result.isSuccess = true;
        } else {
          result.isFailure = true;
        }

        break;
      }

      case "check": {
        result.direction = "OSE.roll.direction.orLower";
        // SCORE CHECKS (1s and 20s)
        if (die === 1 || (roll.total <= result.target && die < 20)) {
          result.isSuccess = true;
        } else {
          result.isFailure = true;
        }

        break;
      }

      case "table": {
        // Reaction
        const { table } = data.roll;
        let output = Object.values(table)[0];
        for (let i = 0; i <= roll.total; i++) {
          if (table[i]) {
            output = table[i];
          }
        }
        result.details = output;

        break;
      }

      default: {
        result.isSuccess = false;
        result.isFailure = false;

        break;
      }
    }

    // Without a target, there's no direction to show
    if (result.target == null) result.direction = "";

    return result;
  },

  /**
   * Evaluates if a roll is successful for both THAC0 and Ascending AC
   *
   * @param {object} roll - Evaluated roll data from a Roll
   * @param {number} thac0 - THAC0 value, or Hit Target when AscendingAC
   * @param {number} ac - AC Value, or Attack Bonus when AscendingAC
   * @returns {boolean} - Did the attack succeed?
   */
  attackIsSuccess(roll, thac0, ac) {
    // Natural 1
    if (roll.terms[0].results[0].result === 1) {
      return false;
    }
    // Natural 20
    if (roll.terms[0].results[0].result === 20) {
      return true;
    }
    return roll.total + ac >= thac0;
  },

  /**
   * Digest the results of a target to reach, and an evaluated roll
   * to evaluate if it does hit or not. The function adds information
   * for generating chat card data too.
   *
   * @param {object} data - Data with at least roll target data
   * @param {object} roll - Evaluation result from a Roll
   * @returns {object} - DigestResult
   */
  digestAttackResult(data, roll) {
    // Homebrew: the d20 total (with bonuses) decides the result.
    // Natural 20: Critical. Natural 1 or a total of 1 or less: Critical Miss. Otherwise 2-6 Miss, 7-12 Graze (half damage), 13-19 Hit, 20+ Critical (damage dice rolled twice).
    // Armor doesn't change the chance to hit; it reduces damage when it's applied.
    // The target's DEF (a character's DEX modifier) is subtracted from the attack total.
    const victim = data.roll.target || null;
    // Some races have a higher DEF against ranged attacks.
    const defense = victim?.actor?.system?.def;
    const ranged = isRangedAttack(data.roll.type, data.item?.system);
    const def = Number(ranged ? (defense?.missile ?? defense?.value) : defense?.value) || 0;
    // The target's conditions: easier to hit up close when prone, harder when invisible, and always hit in melee when helpless
    const { changes, helpless } = againstConditions(victim?.actor?.appliedEffects, ranged);
    const total = changes.reduce((sum, { bonus }) => sum + bonus, roll.total - def);
    const natural = roll.dice?.[0]?.total;
    // Keen Weapon: a natural 19 that hits is a critical (a Graze isn't a hit)
    const hasKeen = natural === 19 && hasTalent(data.actor?.items, "keen-weapon");
    const isKeen = (sum) => hasKeen && attackOutcome(sum, natural) === "hit";
    const outcomeOf = (sum) => {
      const rolled = isKeen(sum) ? "crit" : attackOutcome(sum, natural);
      return helpless && rolled !== "crit" ? "hit" : rolled;
    };
    const keen = isKeen(total);
    const outcome = outcomeOf(total);
    let maths = `${total}`;
    const parts = [
      ...(def ? [{ n: -def, name: "DEF" }] : []),
      ...changes.map(({ id, bonus }) => ({ n: bonus, name: game.i18n.localize(`OSE.homebrew.condition.${id}.name`) })),
    ];
    if (parts.length)
      maths = `${roll.total} ${parts.map(({ n, name }) => `${n < 0 ? "−" : "+"} ${Math.abs(n)} ${name}`).join(" ")} = ${total}`;
    if (natural === 20) maths += `, ${game.i18n.localize("OSE.homebrew.attack.natural20")}`;
    if (keen) maths += `, ${game.i18n.localize("OSE.homebrew.attack.keen")}`;
    if (helpless) maths += `, ${game.i18n.localize("OSE.homebrew.condition.alwaysHit")}`;
    if (!victim) maths += `, ${game.i18n.localize("OSE.homebrew.attack.noTarget")}`;
    return {
      outcome,
      isSuccess: !["miss", "critMiss"].includes(outcome),
      isFailure: ["miss", "critMiss"].includes(outcome),
      isGraze: outcome === "graze",
      isCrit: outcome === "crit",
      target: "",
      total,
      // What it would be if the target raised their shield now
      outcomeIfRaised: outcomeOf(total - RAISED_SHIELD_DEF),
      victim,
      details: `<b>${game.i18n.localize(`OSE.homebrew.attack.${outcome}`)}</b> (${maths})`,
    };
  },

  /**
   * Puts together the information needed to roll a Roll and the
   * expectations on hitting a target. Also creates the chat card
   * containing the infromation about the evaluated roll.
   *
   * @param {object} param0 - Object to evaluate
   * @param {Array<String || number>} param0.parts - Roll parts (e.g. ["1d20", "3", "0", "0"])
   * @param {object} param0.data - Object containing target data
   * @param {object} param0.data.roll - Roll target data
   * @param {Array<String || number|} param0.data.roll.dmg - Roll parts for damage roll if hit
   * @param {Actor | null} param0.data.target - Target data for the intended hit target
   * @param {object} param0.flags -Not used directly in function, but may be passed on
   * @param {string} param0.title - Modified in RollSave() if magic save required
   * @param {string} param0.flavor - Not used directly in function
   * @param {object} param0.speaker - Speaker data for the chat card
   * @param {object} param0.form - Data from the Dialog Form that generates data for the function
   * @returns {Promise || Void} - Either not returning anything, or a Promise for rendering a Chat Card
   */
  async sendAttackRoll({
    parts = [],
    data = {},
    flags = {},
    title = null,
    flavor = null,
    speaker = null,
    form = null,
  } = {}) {
    if (data.roll.dmg.filter((v) => v !== "").length === 0) {
      /**
       * @todo should this error be localized?
       */
      ui.notifications.error("Attack has no damage dice terms; be sure to set the attack's damage");
      return;
    }
    const template = `${OSE.systemPath()}/templates/chat/roll-attack.html`;
    const chatData = {
      user: game.user.id,
      speaker,
      flags,
    };

    const templateData = {
      title,
      flavor,
      data,
      config: CONFIG.OSE,
    };

    // Optionally include a situational bonus
    if (form?.bonus.value) parts.push(form.bonus.value);

    // Homebrew: range, off-hand weapon, Back-Stab and so on, ticked in the attack window
    const choices = readChoices(form, data.roll.offhand, data.roll.grip, data.roll.bothActions);
    parts.push(...choices.bonuses);
    const main = data.roll.weapon ?? { name: "", type: data.roll.damageType ?? "" };
    let weapon = { ...main, dmg: [...data.roll.dmg] };
    if (choices.oneHand && data.roll.versatile) weapon.dmg[0] = data.roll.versatile.one;
    // Vicious Swing adds one of the weapon's dice, whatever the result
    const swing = choices.bothActions === "vicious-swing" ? extraDie(weapon.dmg[0]) : "";
    if (choices.offhand) {
      weapon = combineWeapons(weapon, data.roll.offhand);
      templateData.title = game.i18n.format("OSE.roll.attacksWith", { name: weapon.name });
      templateData.dualWield = true;
    }
    if (swing) weapon.dmg.push(swing);
    if (choices.close && data.roll.choices?.pointBlank) weapon.dmg.push(POINT_BLANK);
    templateData.backstab = choices.backstab;

    const roll = new Roll(parts.join("+"), data);
    await roll.evaluate();

    // Convert the roll to a chat message and return the roll
    let rollMode = getRollMode();
    rollMode = form ? form.rollMode.value : rollMode;

    // Force blind roll (ability formulas)
    if (data.roll.blindroll) {
      rollMode = game.user.isGM ? "selfroll" : "blindroll";
    }

    if (["gmroll", "blindroll"].includes(rollMode)) chatData.whisper = ChatMessage.getWhisperRecipients("GM");
    if (rollMode === "selfroll") chatData.whisper = [game.user._id];
    if (rollMode === "blindroll") {
      chatData.blind = true;
      data.roll.blindroll = true;
    }

    templateData.result = OseDice.digestAttackResult(data, roll);
    const { result } = templateData;

    // Homebrew: a dual-wield attack counts as one weapon, with one damage total and the traits of both.
    // A critical rolls the damage dice a second time (twice as many extra dice with the Deadly Critical feat).
    // A back-stab doubles the damage, and a graze halves it (rounded down, at least 1).
    const deadly = !!data.actor?.system?.feats?.includes("deadly-critical");
    templateData.deadlyCritical = deadly;
    const dmgRoll = new Roll(weapon.dmg.join("+"), data);
    await dmgRoll.evaluate();
    // An unarmed attack has no dice, so a critical just does its damage twice
    const critFormula = result.isCrit
      ? data.roll.unarmed
        ? `${UNARMED_DAMAGE * (deadly ? 2 : 1)}`
        : criticalDice(dmgRoll.dice, deadly)
      : "";
    const critRoll = critFormula ? new Roll(critFormula) : null;
    await critRoll?.evaluate();
    // An assassination that lands calls for a save, or doubles the damage against someone of a higher level
    const assassination =
      choices.assassination && ["hit", "crit"].includes(result.outcome)
        ? assassinationEffect(data.actor, result.victim?.actor)
        : "";
    const times = choices.backstab || assassination === "double" ? BACKSTAB.damage : 1;
    const critExtra = (critRoll?.total ?? 0) * times;
    const rolled = dmgRoll.total * times + critExtra;
    const { puncture, penetrate, crush, chop } = weapon;
    const damageParts = [
      {
        amount: result.isGraze ? grazeDamage(rolled) : Math.max(0, rolled),
        critExtra,
        damageType: weapon.type ?? "",
        puncture,
        penetrate,
        crush,
        chop,
      },
    ];
    if (weapon.flammable && choices.lit) damageParts.push({ amount: TORCH_FIRE, critExtra: 0, damageType: "fire" });
    const damageRolls = [dmgRoll, ...(critRoll ? [critRoll] : [])];
    templateData.damageRoll = await dmgRoll.render();
    templateData.critRoll = critRoll ? await critRoll.render() : "";
    const sum = (key) => damageParts.reduce((n, part) => n + part[key], 0);
    const damageType = damageParts[0].damageType;
    const typeLabel = (type) => (DAMAGE_TYPES[type] ? game.i18n.localize(DAMAGE_TYPES[type].label) : "");
    templateData.damage = {
      total: sum("amount"),
      critExtra: sum("critExtra"),
      type: damageType,
      typeLabel: [
        ...new Set([...(weapon.types ?? [weapon.type]), ...damageParts.slice(1).map((part) => part.damageType)]),
      ]
        .map(typeLabel)
        .filter(Boolean)
        .join(", "),
      parts: JSON.stringify(damageParts),
    };
    templateData.notes = attackNotes(weapon, { ...choices, assassination }, result, roll.total);
    // A deflected missile does its normal damage to someone else
    const normalDamage = [Math.max(0, dmgRoll.total), typeLabel(damageType)].filter((v) => v !== "").join(" ");
    templateData.reactions = reactionNotes(result, isRangedAttack(data.roll.type, data.item?.system), normalDamage);
    templateData.slam = slamGives(weapon, result);
    templateData.slamAuto = slamAlwaysGives(weapon, result);
    templateData.panic = givesPanic(choices, result);
    templateData.assassination = ["save", "unknown"].includes(assassination);

    templateData.rollOSE = await roll.render();
    chatData.content = await foundry.applications.handlebars.renderTemplate(template, templateData);

    // Dice So Nice: show the attack, then the damage dice if it landed
    if (game.dice3d) {
      await game.dice3d.showForRoll(roll, game.user, true, chatData.whisper, chatData.blind);
      if (result.isSuccess) {
        for (const r of damageRolls)
          await game.dice3d.showForRoll(r, game.user, true, chatData.whisper, chatData.blind);
      }
    } else {
      chatData.sound = CONFIG.sounds.dice;
    }
    await ChatMessage.create(chatData);

    // Homebrew: a character's crossbow has to be reloaded after its shots
    if (data.actor?.type === "character") {
      for (const id of [data.itemId, choices.offhand && data.roll.offhand.id].filter(Boolean))
        await spendShot(data.actor.items?.get?.(id));
    }
    return roll;
  },

  async RollSave({
    parts = [],
    data = {},
    skipDialog = false,
    speaker = null,
    flavor = null,
    title = null,
    chatMessage = true,
  } = {}) {
    let rolled = false;
    const template = `${OSE.systemPath()}/templates/chat/roll-dialog.html`;
    const dialogData = {
      formula: parts.join(" "),
      data,
      rollMode: getRollMode(),
      rollModes: getRollModes(),
    };

    const rollData = {
      parts,
      data,
      title,
      flavor,
      speaker,
      chatMessage,
    };
    if (skipDialog) {
      return OseDice.sendRoll(rollData);
    }

    let roll;

    const buttons = [
      {
        action: "ok",
        label: game.i18n.localize("OSE.Roll"),
        icon: "fas fa-dice-d20",
        callback: (_event, button) => {
          rolled = true;
          rollData.form = button.form;
          roll = OseDice.sendRoll(rollData);
        },
      },
      {
        action: "magic",
        label: game.i18n.localize("OSE.saves.magic.short"),
        icon: "fas fa-magic",
        callback: (_event, button) => {
          rolled = true;
          rollData.form = button.form;
          rollData.parts.push(`${rollData.data.roll.magic}`);
          rollData.title += ` ${game.i18n.localize("OSE.saves.magic.short")} (${rollData.data.roll.magic})`;
          roll = OseDice.sendRoll(rollData);
        },
      },
      {
        action: "Poison",
        label: game.i18n.localize("OSE.saves.poison.short"),
        icon: "fas fa-skull",
        callback: (_event, button) => {
          rolled = true;
          rollData.form = button.form;
          rollData.parts.push(`${rollData.data.roll.poison}`);
          rollData.title += ` ${game.i18n.localize("OSE.saves.poison.short")} (${rollData.data.roll.poison})`;
          roll = OseDice.sendRoll(rollData);
        },
      },
      {
        action: "cancel",
        icon: "fas fa-times",
        label: game.i18n.localize("OSE.Cancel"),
        callback: () => {},
      },
    ];

    const html = await foundry.applications.handlebars.renderTemplate(template, dialogData);

    // Create Dialog window
    return new Promise((resolve) => {
      new foundry.applications.api.DialogV2({
        window: { title: title || "" },
        content: html,
        buttons,
        default: "ok",
        submit: () => {
          resolve(rolled ? roll : false);
        },
      }).render({ force: true });
    });
  },

  async Roll({
    parts = [],
    data = {},
    skipDialog = false,
    speaker = null,
    flavor = null,
    title = null,
    chatMessage = true,
    flags = {},
  } = {}) {
    let rolled = false;
    const template = `${OSE.systemPath()}/templates/chat/roll-dialog.html`;
    const dialogData = {
      formula: parts.join(" "),
      data,
      // Homebrew: the checkboxes an attack can have
      choices: data.roll.choices,
      rollMode: data.roll.blindroll ? "blindroll" : getRollMode(),
      rollModes: getRollModes(),
    };
    const rollData = {
      parts,
      data,
      title,
      flavor,
      speaker,
      chatMessage,
      flags,
    };
    if (skipDialog) {
      return ["melee", "missile", "attack"].includes(data.roll.type)
        ? OseDice.sendAttackRoll(rollData)
        : OseDice.sendRoll(rollData);
    }

    let roll;

    const buttons = [
      {
        action: "ok",
        label: game.i18n.localize("OSE.Roll"),
        icon: "fas fa-dice-d20",
        callback: (_event, button) => {
          rolled = true;
          rollData.form = button.form;
          roll = ["melee", "missile", "attack"].includes(data.roll.type)
            ? OseDice.sendAttackRoll(rollData)
            : OseDice.sendRoll(rollData);
        },
        default: true,
      },
      {
        action: "cancel",
        icon: "fas fa-times",
        label: game.i18n.localize("OSE.Cancel"),
        callback: () => {},
      },
    ];

    const html = await foundry.applications.handlebars.renderTemplate(template, dialogData);

    // Create Dialog window
    return new Promise((resolve) => {
      new foundry.applications.api.DialogV2({
        window: { title: title || "" },
        content: html,
        buttons,
        submit: () => {
          resolve(rolled ? roll : false);
        },
      }).render({ force: true });
    });
  },
};

export default OseDice;
