import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OseDataModelMonster from "../../actor/data-model-monster";
import OseDice from "../../helpers-dice";
import { attackChoices, readChoices } from "../attack";
import { attackNotes, givesFear } from "../attack-notes";
import {
  activateFearButtons,
  addTimeButton,
  endFearOf,
  endUnseenFear,
  giveFear,
  onFearAdded,
  resistFear,
  stopForIntimidate,
} from "../fear";
import { extraDie, FEAR, fearStacks, hindrances } from "../rules";
import { lowerLevel, raiseLevel, setLevel } from "../stacks";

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
    effects,
    isOwner: true,
    rollMorale: vi.fn(),
    createEmbeddedDocuments: async (_kind: string, [data]: Any[], options = {}) => {
      made += 1;
      const effect = { ...data, id: `e${made}`, parent: actor };
      effects.push(effect);
      await onFearAdded(effect, options, "me");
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

describe("stacks of Fear", () => {
  it("take away 2, 4 and 6 DEF", () => {
    expect(FEAR.map((f) => f.def)).toEqual([0, 2, 4, 6]);
    expect(fearStacks([{ statuses: new Set(["prone"]) }, { statuses: new Set(["fear-2"]) }])).toBe(2);
    expect(fearStacks(undefined)).toBe(0);
  });

  it("start at 5, with one morale check from monsters", async () => {
    const goblin = creature();
    await giveFear(goblin);
    expect(goblin.effects.map((e: Any) => e.statuses)).toEqual([["fear", "fear-5"]]);
    expect(hindrances(goblin.effects).def).toBe(6);
    expect(goblin.rollMorale).toHaveBeenLastCalledWith({ bonus: -5 });
    await raiseLevel(goblin, "fear");
    expect(fearStacks(goblin.effects)).toBe(6);
    expect(goblin.rollMorale).toHaveBeenCalledTimes(1);
  });

  it("go back up to 5 when they're frightened again", async () => {
    const goblin = creature();
    await giveFear(goblin, "Scene.s.Token.a");
    await lowerLevel(goblin, "fear", 3);
    expect(goblin.effects[0].flags[FLAG].source).toBe("Scene.s.Token.a");
    await giveFear(goblin, "Scene.s.Token.b");
    expect(goblin.effects).toHaveLength(1);
    expect(fearStacks(goblin.effects)).toBe(5);
    expect(goblin.effects[0].flags[FLAG].source).toBe("Scene.s.Token.b");
    expect(info).not.toHaveBeenCalled();
  });

  it("don't call for morale when the DM lowers them", async () => {
    const goblin = creature();
    await setLevel(goblin, "fear", 3);
    goblin.rollMorale.mockClear();
    await lowerLevel(goblin, "fear");
    expect(fearStacks(goblin.effects)).toBe(2);
    expect(goblin.rollMorale).not.toHaveBeenCalled();
  });

  it("never make a player's character check morale", async () => {
    const mira = creature("character");
    await giveFear(mira);
    await giveFear(mira);
    expect(mira.rollMorale).not.toHaveBeenCalled();
    expect(say.mock.lastCall?.[0].content).not.toContain("morale");
  });

  it("lower a monster's DEF without changing the number the DM typed in", () => {
    const parent = { items: [], appliedEffects: [{ statuses: new Set(["fear-2"]) }], _source: { system: {} } };
    const def: Any = { value: 1 };
    // Only the DEF part is needed here, so stop at the next thing it looks at
    try {
      OseDataModelMonster.prototype.prepareDerivedData.call({ parent, def, dr: { value: 0 } } as Any);
    } catch {}
    expect(def).toEqual({ natural: 1, lost: 4, value: -3 });
  });
});

describe("line of sight", () => {
  /** A fight with the frightened goblin, whoever frightened it, and a wall that may be between them. */
  const scene = async (source?: string) => {
    const goblin = creature();
    const all: Any = { tokens: [], levels: new Map([["ground", { id: "ground" }]]) };
    const token = (id: string, x: number, actor: Any): Any => {
      const made = { uuid: `Scene.s.Token.${id}`, width: 1, height: 1, level: "ground", parent: all, actor, x };
      all.tokens.push(Object.assign(made, { getCenterPoint: () => ({ x: made.x, y: 50, elevation: 0 }) }));
      return made;
    };
    const tokens = { goblin: token("goblin", 50, goblin), mira: token("mira", 850, creature("character")) };
    const testCollision = vi.fn((_from: Any, _to: Any, _config: Any) => false);
    vi.stubGlobal("canvas", { ready: true, scene: all, grid: { size: 100 } });
    vi.stubGlobal("CONFIG", { Canvas: { polygonBackends: { sight: { testCollision } } }, OSE: { assetsPath: "" } });
    vi.stubGlobal("fromUuidSync", (uuid: string) => all.tokens.find((t: Any) => t.uuid === uuid) ?? null);
    const users = { activeGM: { isSelf: true } };
    Object.assign(game, { users, actors: [], scenes: { contents: [{ tokens: all.tokens }] } });
    await giveFear(goblin, source);
    say.mockClear();
    return { goblin, tokens, testCollision, users, all, token };
  };
  const MIRA = "Scene.s.Token.mira";

  it("keeps Fear while any part of them can be seen", async () => {
    const { goblin, testCollision } = await scene(MIRA);
    await endUnseenFear();
    expect(testCollision.mock.lastCall?.[2]).toEqual({ type: "sight", mode: "any", level: { id: "ground" } });
    // Only one corner shows
    testCollision.mockImplementation((_from, to) => !(to.x === 890 && to.y === 90));
    await endUnseenFear();
    expect(fearStacks(goblin.effects)).toBe(5);
  });

  it("ends Fear once when a wall is between them", async () => {
    const { goblin, testCollision } = await scene(MIRA);
    testCollision.mockReturnValue(true);
    await Promise.all([endUnseenFear(), endUnseenFear()]);
    expect(goblin.effects).toHaveLength(0);
    expect(say).toHaveBeenCalledTimes(1);
  });

  it("ends Fear on another floor, unless another of their tokens still sees", async () => {
    const { goblin, tokens, token } = await scene(MIRA);
    tokens.goblin.level = "cellar";
    const twin = token("twin", 150, goblin);
    await endUnseenFear();
    expect(fearStacks(goblin.effects)).toBe(5);
    twin.level = "cellar";
    await endUnseenFear();
    expect(goblin.effects).toHaveLength(0);
  });

  it("leaves Fear without a source, permanent Fear, and other scenes alone, and only one DM checks", async () => {
    const byHand = await scene();
    byHand.testCollision.mockReturnValue(true);
    await endUnseenFear();
    expect(fearStacks(byHand.goblin.effects)).toBe(5);

    const { goblin, tokens, testCollision, users } = await scene(MIRA);
    testCollision.mockReturnValue(true);
    users.activeGM.isSelf = false;
    await endUnseenFear();
    users.activeGM.isSelf = true;
    tokens.mira.parent = {};
    await endUnseenFear();
    tokens.mira.parent = tokens.goblin.parent;
    goblin.effects[0].flags[FLAG].permanent = true;
    await endUnseenFear();
    expect(fearStacks(goblin.effects)).toBe(5);
  });

  it("ends Fear when whoever caused it is removed from the map", async () => {
    const { goblin, tokens } = await scene(MIRA);
    await endFearOf(tokens.goblin);
    expect(fearStacks(goblin.effects)).toBe(5);
    await endFearOf(tokens.mira);
    expect(goblin.effects).toHaveLength(0);
  });
});

describe("the DM's button beside the map", () => {
  it("passes 10 minutes", async () => {
    const advance = vi.fn();
    (game as Any).time = { advance };
    const controls: Any = { tokens: { tools: { select: {} } } };
    addTimeButton(controls);
    expect(controls.tokens.tools.tenMinutes).toMatchObject({ button: true, visible: true, order: 1 });
    await controls.tokens.tools.tenMinutes.onChange();
    expect(advance).toHaveBeenCalledWith(600);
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
    expect(content).toContain('data-fear-dc="14"');
    expect(content).toContain('data-fear-target="Token.x"');
  });

  it("gives Fear only when the save is lower than STR", async () => {
    const roll = vi.spyOn(OseDice, "Roll");
    const target = creature("character", { system: { saveMods: { spell: 3 } } });
    roll.mockResolvedValue({ total: 14 } as Any);
    await resistFear(target, 14, "Mira");
    expect(roll.mock.calls[0]?.[0]).toMatchObject({
      parts: ["1d20", 3],
      data: { roll: { type: "above", target: 14 } },
    });
    expect(fearStacks(target.effects)).toBe(0);
    roll.mockResolvedValue(false as Any);
    await resistFear(target, 14, "Mira");
    expect(fearStacks(target.effects)).toBe(0);
    roll.mockResolvedValue({ total: 13 } as Any);
    await resistFear(target, 14, "Mira");
    expect(fearStacks(target.effects)).toBe(5);
  });
});

describe("the button on an attack card", () => {
  const press = async (goblin: Any) => {
    let click: Any;
    const button = { dataset: { fearAction: "give" }, addEventListener: (_: string, fn: Any) => (click = fn) };
    const html = { querySelectorAll: () => [button], querySelector: () => ({ dataset: { id: "Token.x" } }) };
    vi.stubGlobal("fromUuidSync", () => ({ actor: goblin }));
    activateFearButtons({ speaker: { scene: "s", token: "mira" } }, html as Any);
    await click({ preventDefault: () => {}, stopPropagation: () => {} });
  };

  it("frightens the target, for the DM only", async () => {
    const goblin = creature();
    (game.user as Any).isGM = false;
    await press(goblin);
    expect(fearStacks(goblin.effects)).toBe(0);
    (game.user as Any).isGM = true;
    await press(goblin);
    expect(fearStacks(goblin.effects)).toBe(5);
    expect(goblin.effects[0].flags[FLAG].source).toBe("Scene.s.Token.mira");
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
    const fear = (outcome: string) => givesFear({ bothActions: "intimidating-strike" } as Any, { outcome });
    expect(["miss", "graze", "hit", "crit"].map(fear)).toEqual([false, false, true, true]);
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

  it("Intimidating Strike puts the Fear button on the card", async () => {
    const strike = { bothActions: { value: "intimidating-strike" } };
    expect((await attack(15, "melee", strike, ["Intimidating Strike"])).fear).toBe(true);
    expect((await attack(8, "melee", strike, ["Intimidating Strike"])).fear).toBe(false);
  });
});
// biome-ignore-end lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
