/**
 * @file Helpful methods for dealing with OSE-specific dice logic
 */
import OSE from "./config";
import { getRollMode, getRollModes } from "./helpers-message-mode";
import { attackOutcome, criticalDice, grazeDamage, isRangedAttack } from "./homebrew/rules";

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
        // SAVING THROWS
        if (roll.total >= result.target) {
          result.isSuccess = true;
        } else {
          result.isFailure = true;
        }

        break;
      }

      case "below": {
        result.direction = "OSE.roll.direction.orLower";
        // MORALE, EXPLORATION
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
    // 1-6 Miss, 7-12 Graze (half damage), 13-19 Hit, 20+ Critical (damage dice rolled twice).
    // Armor doesn't change the chance to hit; it reduces damage when it's applied.
    // The target's DEF (a character's DEX modifier) is subtracted from the attack total.
    const victim = data.roll.target || null;
    // Some races have a higher DEF against ranged attacks.
    const defense = victim?.actor?.system?.def;
    const ranged = isRangedAttack(data.roll.type, data.item?.system);
    const def = Number(ranged ? (defense?.missile ?? defense?.value) : defense?.value) || 0;
    const total = roll.total - def;
    const outcome = attackOutcome(total);
    let maths = `${total}`;
    if (def) maths = `${roll.total} ${def > 0 ? "−" : "+"} ${Math.abs(def)} DEF = ${total}`;
    if (!victim) maths += `, ${game.i18n.localize("OSE.homebrew.attack.noTarget")}`;
    return {
      outcome,
      isSuccess: outcome !== "miss",
      isFailure: outcome === "miss",
      isGraze: outcome === "graze",
      isCrit: outcome === "crit",
      target: "",
      total,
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

    const roll = new Roll(parts.join("+"), data);
    await roll.evaluate();
    const dmgRoll = new Roll(data.roll.dmg.join("+"), data);
    await dmgRoll.evaluate();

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

    // Homebrew: a critical rolls the weapon's damage dice a second time
    let critRoll = null;
    if (result.isCrit) {
      // (twice as many extra dice with the Deadly Critical feat)
      const deadly = !!data.actor?.system?.feats?.includes("deadly-critical");
      templateData.deadlyCritical = deadly;
      const critFormula = criticalDice(dmgRoll.dice, deadly);
      if (critFormula) {
        critRoll = new Roll(critFormula);
        await critRoll.evaluate();
      }
    }

    // Homebrew: a graze does half damage (rounded down, at least 1)
    const rolled = dmgRoll.total + (critRoll?.total ?? 0);
    const damageType = data.roll.damageType ?? "";
    templateData.damage = {
      rolled,
      total: result.isGraze ? grazeDamage(dmgRoll.total) : rolled,
      critExtra: critRoll?.total ?? 0,
      type: damageType,
      typeLabel: CONFIG.OSE.damage_types?.[damageType] ? game.i18n.localize(CONFIG.OSE.damage_types[damageType]) : "",
    };

    templateData.rollOSE = await roll.render();
    templateData.rollDamage = await dmgRoll.render();
    templateData.rollCritExtra = critRoll ? await critRoll.render() : "";
    chatData.content = await foundry.applications.handlebars.renderTemplate(template, templateData);

    // Dice So Nice: show the attack, then the damage dice if it landed
    if (game.dice3d) {
      await game.dice3d.showForRoll(roll, game.user, true, chatData.whisper, chatData.blind);
      if (result.isSuccess) {
        await game.dice3d.showForRoll(dmgRoll, game.user, true, chatData.whisper, chatData.blind);
        if (critRoll) await game.dice3d.showForRoll(critRoll, game.user, true, chatData.whisper, chatData.blind);
      }
    } else {
      chatData.sound = CONFIG.sounds.dice;
    }
    await ChatMessage.create(chatData);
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
