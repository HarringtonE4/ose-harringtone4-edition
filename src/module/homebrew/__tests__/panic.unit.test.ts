import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OseDataModelMonster from "../../actor/data-model-monster";
import OseDice from "../../helpers-dice";
import { attackChoices, readChoices } from "../attack";
import { attackNotes, givesPanic } from "../attack-notes";
import { activatePanicButtons, onPanicAdded, resistPanic, saveAgainstFear, stopForIntimidate } from "../panic";
import { extraDie, hindrances, PANIC, panicStacks, statusLevel } from "../rules";
import { giveStatus, lowerLevel, setLevel } from "../stacks";

// biome-ignore-start lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
type Any = any;

const FLAG = "ose-test";

const say = vi.fn();
const warn = vi.fn();
const info = vi.fn();
const originals = { game: (globalThis as Any).game, foundry: (globalThis as Any).foundry };

beforeEach(() => {
  vi.stubGlobal("ui", { notifications: { warn, info } });
  vi.stubGlobal("game", {
    ...originals.game,
    system: { id: FLAG },
    user: { id: "me", isGM: true, targets: new Set() },
  });
  vi.stubGlobal("foundry", { ...originals.foundry, utils: { escapeHTML: (s: string) => s } });
  vi.stubGlobal("ChatMessage", { create: say, getSpeaker: () => ({}) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

/** Someone who can be frightened. Adding an effect tells the system about it, like Foundry does. */
const creature = (type = "monster", more = {}) => {
  const effects: Any[] = [];
  let made = 0;
  const actor: Any = {
    documentName: "Actor",
    type,
    name: "Grik",
    system: {},
    effects,
    isOwner: true,
    rollMorale: vi.fn(),
    createEmbeddedDocuments: async (_kind: string, [data]: Any[], options = {}) => {
      made += 1;
      const effect = { ...data, id: `e${made}`, parent: actor };
      effects.push(effect);
      await onPanicAdded(effect, options, "me");
    },
    deleteEmbeddedDocuments: async (_kind: string, ids: string[]) => {
      for (const id of ids)
        effects.splice(
          effects.findIndex((e) => e.id === id),
          1,
        );
    },
    ...more,
  };
  return actor;
};

describe("stacks of Panic", () => {
  it("take away 2, 4 and 6 DEF", () => {
    expect(PANIC.map((f) => f.def)).toEqual([0, 2, 4, 6]);
    expect(panicStacks([{ statuses: new Set(["prone"]) }, { statuses: new Set(["panic-2"]) }])).toBe(2);
    expect(panicStacks(undefined)).toBe(0);
  });

  it("go up one at a time to 3, with a morale check from the second", async () => {
    const goblin = creature();
    await giveStatus(goblin, "panic");
    expect(goblin.rollMorale).not.toHaveBeenCalled();
    expect(hindrances(goblin.effects).def).toBe(2);
    await giveStatus(goblin, "panic");
    expect(goblin.rollMorale).toHaveBeenLastCalledWith({ bonus: 0 });
    await giveStatus(goblin, "panic");
    expect(goblin.rollMorale).toHaveBeenLastCalledWith({ bonus: -5 });
    await giveStatus(goblin, "panic");
    expect(info).toHaveBeenCalled();
    expect(goblin.effects.map((e: Any) => e.statuses)).toEqual([["panic", "panic-3"]]);
    expect(hindrances(goblin.effects).def).toBe(6);
    expect(goblin.rollMorale).toHaveBeenCalledTimes(2);
  });

  const withRoll = (total: number) => {
    vi.stubGlobal(
      "Roll",
      class {
        total = total;
        async evaluate() {
          return this;
        }
      },
    );
    vi.stubGlobal("CONFIG", { ...(globalThis as Any).CONFIG, sounds: {} });
  };
  const monster = () => creature("monster", { system: { saves: { spell: { value: 15 } } } });

  it("make a monster save against Fear at 3, and frighten it only if it fails", async () => {
    withRoll(15);
    const brave = monster();
    await saveAgainstFear(brave);
    expect(statusLevel(brave.effects, "fear")).toBe(0);
    expect(say.mock.lastCall?.[0].content).toContain("hold off");

    withRoll(14);
    const goblin = monster();
    await setLevel(goblin, "panic", 3);
    await vi.waitFor(() => expect(statusLevel(goblin.effects, "fear")).toBe(5));
    // Going back down doesn't call for another save
    say.mockClear();
    await lowerLevel(goblin, "panic");
    expect(say).not.toHaveBeenCalled();
  });

  it("give a character a card to save with, and the DM a button for a failure", async () => {
    const mira = creature("character", { uuid: "Actor.mira", documentName: "Actor", rollSave: vi.fn() });
    await setLevel(mira, "panic", 3);
    await vi.waitFor(() => expect(say.mock.lastCall?.[0].content).toContain('data-panic-target="Actor.mira"'));
    expect(statusLevel(mira.effects, "fear")).toBe(0);

    vi.stubGlobal("fromUuidSync", () => mira);
    const press = async (panicAction: string) => {
      let click: Any;
      const button = {
        dataset: { panicAction },
        addEventListener: (_: string, fn: Any) => (click = fn),
        closest: () => ({ dataset: { panicTarget: "Actor.mira" } }),
      };
      activatePanicButtons({}, { querySelectorAll: () => [button] } as Any);
      await click({ preventDefault: () => {}, stopPropagation: () => {} });
    };
    await press("save");
    expect(mira.rollSave).toHaveBeenCalledWith("spell");
    (game.user as Any).isGM = false;
    await press("fail");
    expect(statusLevel(mira.effects, "fear")).toBe(0);
    (game.user as Any).isGM = true;
    await press("fail");
    expect(statusLevel(mira.effects, "fear")).toBe(5);
  });

  it("don't call for morale when the DM lowers them", async () => {
    const goblin = creature();
    await setLevel(goblin, "panic", 3);
    goblin.rollMorale.mockClear();
    await lowerLevel(goblin, "panic");
    expect(panicStacks(goblin.effects)).toBe(2);
    expect(goblin.rollMorale).not.toHaveBeenCalled();
  });

  it("never make a player's character check morale", async () => {
    const mira = creature("character");
    await giveStatus(mira, "panic");
    await giveStatus(mira, "panic");
    expect(mira.rollMorale).not.toHaveBeenCalled();
    expect(say.mock.lastCall?.[0].content).not.toContain("morale");
  });

  it("lower a monster's DEF without changing the number the DM typed in", () => {
    const parent = { items: [], appliedEffects: [{ statuses: new Set(["panic-2"]) }], _source: { system: {} } };
    const def: Any = { value: 1 };
    // Only the DEF part is needed here, so stop at the next thing it looks at
    try {
      OseDataModelMonster.prototype.prepareDerivedData.call({ parent, def, dr: { value: 0 } } as Any);
    } catch {}
    expect(def).toEqual({ natural: 1, lost: 4, value: -3 });
  });
});

describe("Intimidate", () => {
  const feat = (actor: Any) => ({
    actor,
    type: "ability",
    name: "Intimidate",
    img: "",
    system: { feat: "intimidate" },
  });
  const mira = { type: "character", name: "Mira", system: { scores: { str: { value: 14 } } } };

  it("asks for a target, then for a Will save against STR", () => {
    expect(stopForIntimidate({ ...feat(mira), name: "Dodge", system: {} } as Any)).toBe(false);
    expect(stopForIntimidate(feat(mira) as Any)).toBe(true);
    expect(warn).toHaveBeenCalled();
    (game.user as Any).targets = new Set([{ name: "Grik", actor: {}, document: { uuid: "Token.x" } }]);
    stopForIntimidate(feat(mira) as Any);
    const { content } = say.mock.lastCall?.[0] as Any;
    expect(content).toContain('data-panic-dc="14"');
    expect(content).toContain('data-panic-target="Token.x"');
  });

  it("gives Panic only when the save is lower than STR", async () => {
    const roll = vi.spyOn(OseDice, "Roll");
    const target = creature("character", { system: { saveMods: { spell: 3 } } });
    roll.mockResolvedValue({ total: 14 } as Any);
    await resistPanic(target, 14, "Mira");
    expect(roll.mock.calls[0]?.[0]).toMatchObject({
      parts: ["1d20", 3],
      data: { roll: { type: "above", target: 14 } },
    });
    expect(panicStacks(target.effects)).toBe(0);
    roll.mockResolvedValue(false as Any);
    await resistPanic(target, 14, "Mira");
    expect(panicStacks(target.effects)).toBe(0);
    roll.mockResolvedValue({ total: 13 } as Any);
    await resistPanic(target, 14, "Mira");
    expect(panicStacks(target.effects)).toBe(1);
  });
});

describe("the button on an attack card", () => {
  const press = async (goblin: Any) => {
    let click: Any;
    const button = { dataset: { panicAction: "give" }, addEventListener: (_: string, fn: Any) => (click = fn) };
    const html = { querySelectorAll: () => [button], querySelector: () => ({ dataset: { id: "Token.x" } }) };
    vi.stubGlobal("fromUuidSync", () => ({ actor: goblin }));
    activatePanicButtons({}, html as Any);
    await click({ preventDefault: () => {}, stopPropagation: () => {} });
  };

  it("frightens the target, for the DM only", async () => {
    const goblin = creature();
    (game.user as Any).isGM = false;
    await press(goblin);
    expect(panicStacks(goblin.effects)).toBe(0);
    (game.user as Any).isGM = true;
    await press(goblin);
    expect(panicStacks(goblin.effects)).toBe(1);
  });
});

describe("feats that use both actions", () => {
  const names = ["Vicious Swing", "Brutish Shove", "Intimidating Strike", "Point-Blank Shot"];
  const actor = { items: names.map((name) => ({ type: "ability", name, system: {} })) } as Any;
  const hands = { offhand: null, versatile: null, grip: 0 };
  const choices = (weapon: Any, type: string) => attackChoices(actor, weapon, type, hands) as Any;

  it("are offered for melee attacks, and Vicious Swing needs dice", () => {
    const offered = (weapon: Any, type: string) => choices(weapon, type).bothActions.map((f: Any) => f.value);
    expect(offered({ damage: "1d8" }, "melee")).toEqual(["vicious-swing", "brutish-shove", "intimidating-strike"]);
    expect(offered(undefined, "melee")).toEqual(["brutish-shove", "intimidating-strike"]);
    expect(offered({ damage: "1d6" }, "missile")).toEqual([]);
    expect(choices({ damage: "1d6" }, "missile").pointBlank).toBe(true);
    expect(readChoices({ bothActions: { value: "brutish-shove" } } as Any).bothActions).toBe("brutish-shove");
    expect(readChoices(null).bothActions).toBe("");
  });

  it("have buttons for characters, not a menu", () => {
    const fighter = { ...actor, type: "character" };
    expect((attackChoices(fighter, { damage: "1d8" }, "melee", hands) as Any).bothActions).toEqual([]);
    expect(readChoices(null, null, 0, "vicious-swing").bothActions).toBe("vicious-swing");
  });

  it("add one weapon die", () => {
    expect(["1d8", "2d6", "d10", "1", undefined].map((d: Any) => extraDie(d))).toEqual(["1d8", "1d6", "1d10", "", ""]);
  });

  it("push 5 feet, or 10 on a critical, and frighten on both", () => {
    const notes = (bothActions: string, outcome: string) =>
      attackNotes({} as Any, { bothActions } as Any, { isSuccess: outcome !== "miss", outcome }, 15).join();
    expect(notes("brutish-shove", "graze")).toBe("");
    expect(notes("brutish-shove", "hit")).toContain("back 5 feet");
    expect(notes("brutish-shove", "crit")).toContain("back 10 feet");
    const panic = (outcome: string) => givesPanic({ bothActions: "intimidating-strike" } as Any, { outcome });
    expect(["miss", "graze", "hit", "crit"].map(panic)).toEqual([false, false, true, true]);
  });
});

describe("damage on the attack card", () => {
  /** Roll an attack where the d20 shows `natural` and every damage die rolls its highest. */
  const attack = async (natural: number, type: string, form: Any, feats: string[]) => {
    class FakeRoll {
      formula: string;
      constructor(formula: string) {
        this.formula = String(formula);
      }
      async evaluate() {}
      async render() {
        return "";
      }
      get dice() {
        return [...this.formula.matchAll(/(\d+)d(\d+)/g)].map(([, n, f]) => ({
          number: Number(n),
          faces: Number(f),
          total: Number(f) === 20 ? natural : Number(n) * Number(f),
        }));
      }
      get total() {
        const flat = this.formula.replace(/\d+d\d+/g, "0").split("+");
        return [...flat.map(Number), ...this.dice.map((d) => d.total)].reduce((a, b) => a + b, 0);
      }
    }
    const render = vi.fn();
    vi.stubGlobal("Roll", FakeRoll);
    vi.stubGlobal("CONFIG", { ...(globalThis as Any).CONFIG, sounds: {} });
    vi.stubGlobal("foundry", { ...originals.foundry, applications: { handlebars: { renderTemplate: render } } });
    const actor = { items: feats.map((name) => ({ type: "ability", name, system: {} })), system: { feats: [] } };
    const weapon = { damage: "1d8", damageType: "slashing" };
    await OseDice.sendAttackRoll({
      parts: ["1d20"],
      data: {
        actor,
        item: { system: weapon },
        roll: {
          type,
          dmg: ["1d8"],
          target: null,
          grip: 0,
          offhand: null,
          weapon: { name: "Axe", type: "slashing", dmg: [] },
          choices: attackChoices(actor as Any, weapon, type, { offhand: null, versatile: null, grip: 0 }),
        },
      },
      form: { bonus: {}, rollMode: { value: "publicroll" }, ...form },
    } as Any);
    return render.mock.lastCall?.[1];
  };
  const swing = { bothActions: { value: "vicious-swing" } };

  it("Vicious Swing rolls one more die on a Graze, a Hit and a Critical", async () => {
    expect((await attack(15, "melee", {}, ["Vicious Swing"])).damage.total).toBe(8);
    expect((await attack(15, "melee", swing, ["Vicious Swing"])).damage.total).toBe(16);
    expect((await attack(8, "melee", swing, ["Vicious Swing"])).damage.total).toBe(8);
    expect((await attack(20, "melee", swing, ["Vicious Swing"])).damage.total).toBe(32);
  });

  it("Point-Blank Shot adds 1 at close range", async () => {
    const close = { rangeClose: { checked: true } };
    expect((await attack(15, "missile", close, ["Point-Blank Shot"])).damage.total).toBe(9);
    expect((await attack(15, "missile", {}, ["Point-Blank Shot"])).damage.total).toBe(8);
    expect((await attack(15, "missile", close, [])).damage.total).toBe(8);
  });

  it("Intimidating Strike puts the Panic button on the card", async () => {
    const strike = { bothActions: { value: "intimidating-strike" } };
    expect((await attack(15, "melee", strike, ["Intimidating Strike"])).panic).toBe(true);
    expect((await attack(8, "melee", strike, ["Intimidating Strike"])).panic).toBe(false);
  });
});
// biome-ignore-end lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
