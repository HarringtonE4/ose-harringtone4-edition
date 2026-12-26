import { beforeEach, describe, expect, it, vi } from "vitest";

type SaveResult = { target: number; total: number; isSuccess: boolean; isFailure: boolean };

const globals = globalThis as unknown as Record<string, unknown>;

let forcedDie = 10;
const captures: Array<Record<string, unknown>> = [];
const formulas: string[] = [];

class ForcedRoll {
  formula: string;
  total = 0;
  dice: Array<{ results: Array<{ result: number }> }> = [];

  constructor(formula = "") {
    this.formula = formula;
    formulas.push(formula);
  }

  async evaluate() {
    const [, ...modifiers] = this.formula.split("+").map((part) => part.trim());
    this.dice = [{ results: [{ result: forcedDie }] }];
    this.total = modifiers.reduce((sum, modifier) => sum + (Number(modifier) || 0), forcedDie);
    return this;
  }

  async render() {
    return "<roll></roll>";
  }
}

globals.Actor = class {};
globals.Item = class {};
globals.Roll = ForcedRoll;
globals.ChatMessage = {
  getSpeaker: () => ({}),
  create: (_data: Record<string, unknown>) => {},
};

const config = globals.CONFIG as Record<string, unknown>;
config.Dice = { rollModes: {} };
config.sounds = { dice: "dice" };

const foundryGlobal = globals.foundry as Record<string, unknown>;

type DialogButton = {
  action: string;
  callback?: (event: unknown, button: unknown) => unknown;
};

type DialogOptions = {
  buttons: DialogButton[];
  submit: () => void;
};

class FakeDialog {
  static open: FakeDialog[] = [];
  options: DialogOptions;

  constructor(options: DialogOptions) {
    this.options = options;
    FakeDialog.open.push(this);
  }

  render() {
    return this;
  }

  actions() {
    return this.options.buttons.map((button) => button.action);
  }

  async press(action: string) {
    const button = this.options.buttons.find((entry) => entry.action === action);
    if (!button?.callback) throw new Error(`No ${action} button in the save dialog`);
    await button.callback({}, { form: { bonus: { value: "" }, rollMode: { value: "publicroll" } } });
    this.options.submit();
  }
}

foundryGlobal.applications = {
  api: { DialogV2: FakeDialog },
  handlebars: {
    renderTemplate: vi.fn(async (_template: string, templateData: Record<string, unknown>) => {
      captures.push(templateData);
      return "<div></div>";
    }),
  },
};

const gameGlobal = globals.game as Record<string, unknown>;
gameGlobal.user = { id: "u1" };
gameGlobal.release = { generation: 13 };
gameGlobal.settings = {
  get: (_scope: string, key: string) => (key === "invertedCtrlBehavior" ? false : "publicroll"),
};
gameGlobal.i18n = {
  localize: (key: string) =>
    key === "OSE.saves.magic.short" ? "vs Magic" : key === "OSE.saves.poison.short" ? "vs Poison" : key,
  format: (key: string, data: Record<string, string>) => (key === "OSE.roll.save" ? `Save ${data.save}` : key),
};

const { default: OseActor } = await import("../entity");

// Homebrew saves: Death is a plain d20 needing 10+, Fort/Reflex/Will add two modifiers and have no target.
const makeActor = () => ({
  type: "character",
  system: {
    saves: { death: { value: 12 }, paralysis: { value: 14 } },
    scores: {
      str: { mod: 1 },
      con: { mod: 2 },
      dex: { mod: -1 },
      wis: { mod: 0 },
      int: { mod: 3 },
      cha: { mod: -2 },
    },
    details: { magic: { bonus: 1 } },
  },
});

const rollSave = async (actor: object, save: string, options: Record<string, unknown> = {}) =>
  OseActor.prototype.rollSave.call(actor, save, { fastForward: true, ...options });

const result = () => captures.at(-1)?.result as SaveResult;

describe("homebrew Death save", () => {
  beforeEach(() => {
    captures.length = 0;
    formulas.length = 0;
  });

  it("is a plain d20 that succeeds on 10, ignoring the class save number", async () => {
    forcedDie = 10;
    await rollSave(makeActor(), "death");
    expect(formulas.at(-1)).toBe("1d20");
    expect(result().target).toBe(10);
    expect(result().isSuccess).toBe(true);
  });

  it("fails on 9", async () => {
    forcedDie = 9;
    await rollSave(makeActor(), "death");
    expect(result().isSuccess).toBe(false);
  });

  it("adds no ability modifiers, even when asked for magic or poison", async () => {
    forcedDie = 9;
    await rollSave(makeActor(), "death", { magic: true, poison: true });
    expect(formulas.at(-1)).toBe("1d20");
    expect(result().isSuccess).toBe(false);
  });
});

describe("homebrew Fort, Reflex and Will saves", () => {
  beforeEach(() => {
    captures.length = 0;
    formulas.length = 0;
    forcedDie = 10;
  });

  it("Fort adds STR + CON and shows no pass or fail", async () => {
    await rollSave(makeActor(), "paralysis");
    expect(formulas.at(-1)).toBe("1d20+3");
    expect(result().total).toBe(13);
    expect(result().isSuccess).toBe(false);
    expect(result().isFailure).toBe(false);
  });

  it("Reflex adds DEX + WIS", async () => {
    await rollSave(makeActor(), "breath");
    expect(formulas.at(-1)).toBe("1d20+-1");
    expect(result().total).toBe(9);
  });

  it("Will adds INT + CHA", async () => {
    await rollSave(makeActor(), "spell");
    expect(formulas.at(-1)).toBe("1d20+1");
    expect(result().total).toBe(11);
  });

  it("adds a situational bonus to the roll", async () => {
    await rollSave(makeActor(), "spell", { bonus: 2 });
    expect(formulas.at(-1)).toBe("1d20+1+2");
  });
});

describe("homebrew save window", () => {
  it("offers only Roll and Cancel (no vs Magic or vs Poison buttons)", async () => {
    FakeDialog.open.length = 0;
    const pending = OseActor.prototype.rollSave.call(makeActor(), "paralysis", {});
    for (let tick = 0; tick < 20 && FakeDialog.open.length === 0; tick++) await Promise.resolve();
    const dialog = FakeDialog.open.at(-1);
    if (!dialog) throw new Error("rollSave did not open a dialog");
    expect(dialog.actions()).toEqual(["ok", "cancel"]);
    await dialog.press("ok");
    await pending;
  });
});

describe("homebrew loyalty", () => {
  it("is a Will save, for hirelings that are monsters or characters", async () => {
    const roll = (actor: object) =>
      OseActor.prototype.rollLoyalty.call(Object.assign(Object.create(OseActor.prototype), actor), {
        fastForward: true,
      });
    forcedDie = 12;
    await roll({ type: "monster", system: { saves: { spell: { value: 13 } } } });
    expect(formulas.at(-1)).toBe("1d20");
    expect(result().isFailure).toBe(true);
    await roll({ type: "character", system: { saveMods: { spell: 3 }, scores: {} } });
    expect(formulas.at(-1)).toBe("1d20+3");
    expect(result().isSuccess).toBe(false);
  });

  it("Exhaustion makes a monster's saves 2 harder", async () => {
    forcedDie = 14;
    const appliedEffects = [{ statuses: ["exhaustion-1"] }];
    const troll = { type: "monster", appliedEffects, system: { saves: { spell: { value: 13 } } } };
    await OseActor.prototype.rollSave.call(troll, "spell", { fastForward: true });
    expect(result().target).toBe(15);
    expect(result().isFailure).toBe(true);
  });
});

describe("homebrew ability score checks", () => {
  const check = async (mod: number, options = {}) => {
    const actor = { type: "character", system: { scores: { str: { mod } } } };
    await OseActor.prototype.rollCheck.call(actor, "str", { fastForward: true, ...options });
    return formulas.at(-1);
  };

  it("add the score's modifier, and leave pass or fail to the DM", async () => {
    expect(await check(2)).toBe("1d20+2");
    expect(await check(-1)).toBe("1d20+-1");
    expect(await check(0)).toBe("1d20");
    expect(await check(2, { bonus: 1 })).toBe("1d20+3");
    expect(result().isSuccess).toBe(false);
    expect(result().isFailure).toBe(false);
  });
});
