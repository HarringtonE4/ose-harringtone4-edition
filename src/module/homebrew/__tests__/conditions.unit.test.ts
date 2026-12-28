import { existsSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OseDataModelMonster from "../../actor/data-model-monster";
import OseDice from "../../helpers-dice";
import { slamAlwaysGives, slamGives } from "../attack-notes";
import {
  activateGiveButton,
  addStatuses,
  addTimeButton,
  endInvisible,
  fadeConditions,
  onConditionAdded,
  onTurnEnd,
  onTurnStart,
  startFading,
  stopBleeding,
  stopByCondition,
} from "../conditions";
import { actionsThisTurn, CONDITIONS, hindrances, statusLevel } from "../rules";
import { giveStatus, lowerLevel, raiseLevel, setLevel } from "../stacks";

// biome-ignore-start lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
type Any = any;

const FLAG = "ose-test";
const say = vi.fn();
const warn = vi.fn();
const lang = JSON.parse(readFileSync("src/lang/en.json", "utf8"));
const originals = { game: (globalThis as Any).game, foundry: (globalThis as Any).foundry };
const format = (key: string, data: Any = {}) =>
  (lang[key] ?? `missing ${key}`).replace(/\{(\w+)\}/g, (_: string, name: string) => String(data[name]));
const said = () => say.mock.calls.map(([message]) => message.content).join("\n");

beforeEach(() => {
  vi.stubGlobal("ui", { notifications: { warn, info: vi.fn() } });
  vi.stubGlobal("game", {
    ...originals.game,
    i18n: { format, localize: format, has: (key: string) => key in lang },
    system: { id: FLAG },
    user: { id: "me", isGM: true },
    users: { activeGM: { isSelf: true } },
    scenes: { contents: [] },
    actors: [],
    time: { worldTime: 100 },
  });
  vi.stubGlobal("foundry", { ...originals.foundry, utils: { escapeHTML: (s: string) => s } });
  vi.stubGlobal("ChatMessage", { create: say, getSpeaker: () => ({}) });
  vi.stubGlobal(
    "Roll",
    class {
      total = 3;
      evaluate = async () => this;
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/** Someone with these statuses. */
const creature = (...statuses: string[]): Any => {
  const effects: Any[] = [];
  let made = 0;
  const actor: Any = {
    documentName: "Actor",
    type: "monster",
    name: "Grik",
    effects,
    appliedEffects: effects,
    system: { hp: { value: 5, max: 5 } },
    update: vi.fn(async (changes: Any) => {
      actor.system.hp.value = changes["system.hp.value"];
    }),
    applyDamage: vi.fn(),
    createEmbeddedDocuments: async (_: string, [data]: Any[]) => {
      made += 1;
      effects.push({
        ...data,
        id: `e${made}`,
        parent: actor,
        getFlag: (scope: string, key: string) => data.flags?.[scope]?.[key],
      });
    },
    deleteEmbeddedDocuments: async (_: string, ids: string[]) => {
      for (const id of ids)
        effects.splice(
          effects.findIndex((e) => e.id === id),
          1,
        );
    },
  };
  for (const status of statuses) actor.createEmbeddedDocuments("ActiveEffect", [{ statuses: [status] }]);
  return actor;
};
const has = (actor: Any) => actor.effects.flatMap((e: Any) => [...e.statuses]);
const turn = (actor: Any) => onTurnStart({ actor, name: "Grik" } as Any);
const endTurn = (actor: Any, round = 1) => onTurnEnd({ actor, combat: { id: "c" } } as Any, { round, turn: 0 });

describe("the list of statuses", () => {
  const ids = Object.keys(CONDITIONS);
  const onOrOff = ids.filter((id) => CONDITIONS[id].stacks === false);
  const stacking = ids.filter((id) => !onOrOff.includes(id));
  const wanted = ["dead", "dying", ...onOrOff, "panic", "exhaustion", ...stacking];

  it("only has the ones Eric picked, in Foundry 14 and before", () => {
    const config = { ...(globalThis as Any).CONFIG, specialStatusEffects: { DEFEATED: "dead" } };
    vi.stubGlobal("CONFIG", { ...config, statusEffects: { dead: {}, sleep: {}, fear: {}, bless: {} } });
    addStatuses();
    expect([...onOrOff].sort()).toEqual(["grabbed", "immobilized", "invisible", "petrified", "prone", "unconscious"]);
    expect(Object.keys(CONFIG.statusEffects)).toEqual(wanted);
    vi.stubGlobal("CONFIG", { ...config, statusEffects: [{ id: "sleep" }, { id: "dead" }, { id: "curse" }] });
    addStatuses();
    expect((CONFIG as Any).statusEffects.map((s: Any) => s.id)).toEqual(wanted);
  });

  it("has a name, an explanation and a picture for each", () => {
    for (const id of Object.keys(CONDITIONS)) {
      expect(lang[`OSE.homebrew.condition.${id}.name`], id).toBeTruthy();
      expect(lang[`OSE.homebrew.condition.${id}.gained`], id).toBeTruthy();
      expect(existsSync(`assets/status/${id}.png`), id).toBe(true);
    }
  });
});

describe("what conditions take away", () => {
  const lost = (...statuses: string[]) => {
    const { saves, def, attack, speed } = hindrances([{ statuses }]);
    return { saves, def, attack, speed: speed(40) };
  };

  it("lowers saves, DEF, attack rolls and speed", () => {
    expect(lost()).toEqual({ saves: 0, def: 0, attack: 0, speed: 40 });
    expect(lost("blind")).toEqual({ saves: 0, def: 2, attack: 0, speed: 20 });
    expect(lost("prone")).toEqual({ saves: 0, def: 0, attack: 2, speed: 20 });
    expect(lost("sickened")).toEqual({ saves: 2, def: 0, attack: 2, speed: 40 });
    expect(lost("immobilized", "grabbed")).toEqual({ saves: 0, def: 2, attack: 0, speed: 0 });
    expect(lost("sleep", "constructor")).toEqual({ saves: 0, def: 0, attack: 0, speed: 40 });
  });

  it("adds up with Panic and Exhaustion", () => {
    expect(lost("panic-1", "exhaustion-3", "blind", "sickened")).toEqual({ saves: 4, def: 6, attack: 4, speed: 10 });
  });

  it("lowers a monster's numbers without changing what the DM typed in", () => {
    const parent = { items: [], appliedEffects: [{ statuses: ["blind"] }], _source: { system: {} } };
    const model: Any = { parent, def: { value: 1 }, dr: { value: 0 }, hp: { max: 8 } };
    // Only this part is needed here, so stop at the next thing it looks at
    try {
      OseDataModelMonster.prototype.prepareDerivedData.call(model);
    } catch {}
    expect(model.def).toEqual({ natural: 1, lost: 2, value: -1 });
    expect(model.exhausted).toEqual({ hp: false, speed: true });
    expect(model.hp.max).toBe(8);
  });

  it("stops attacks and spells", () => {
    expect(stopByCondition(creature("blind"), "cantAttack")).toBe(true);
    expect(warn).toHaveBeenLastCalledWith("Grik is Blinded, and can't attack.");
    expect(stopByCondition(creature("blind"), "cantAct")).toBe(false);
    expect(stopByCondition(creature("paralysis"), "cantAct")).toBe(true);
    expect(stopByCondition(creature("grabbed"), "cantAttack")).toBe(false);
    expect(stopByCondition(null, "cantAct")).toBe(false);
  });

  it("only lets someone with Fear move", () => {
    const goblin = creature("fear");
    expect(stopByCondition(goblin, "cantAttack")).toBe(true);
    expect(warn).toHaveBeenLastCalledWith("Grik has Fear, and can only move away from what frightened them.");
    expect(stopByCondition(goblin, "cantCast")).toBe(true);
    expect(actionsThisTurn(goblin.appliedEffects)).toBe(2);
    expect(lost("fear", "fear-5")).toEqual({ saves: 0, def: 0, attack: 0, speed: 40 });
  });
});

describe("attacks against someone with a condition", () => {
  const attack = (total: number, type: string, ...statuses: string[]) => {
    const actor = { system: { def: { value: 1 } }, appliedEffects: [{ statuses }] };
    const roll = { total, dice: [{ total: total === 1 ? 1 : 10 }] };
    return OseDice.digestAttackResult({ roll: { type, target: { actor } } } as Any, roll as Any);
  };

  it("are easier up close when they're prone, and harder from far away", () => {
    expect(attack(12, "melee", "prone")).toMatchObject({ total: 13, outcome: "hit" });
    expect(attack(12, "missile", "prone")).toMatchObject({ total: 9, outcome: "graze" });
    expect(attack(12, "melee", "prone").details).toContain("12 − 1 DEF + 2 Prone = 13");
  });

  it("get -4 when they're invisible", () => {
    expect(attack(15, "melee", "invisible")).toMatchObject({ total: 10, outcome: "graze" });
  });

  it("always hit up close when they're paralyzed or unconscious, and can still be a critical", () => {
    for (const status of ["paralysis", "unconscious"]) {
      expect(attack(1, "melee", status).outcome).toBe("hit");
      expect(attack(25, "melee", status).outcome).toBe("crit");
      expect(attack(1, "missile", status).outcome).toBe("critMiss");
    }
    expect(attack(1, "melee", "petrified").outcome).toBe("critMiss");
  });
});

describe("the start of a turn", () => {
  it("counts the actions", () => {
    const actions = (...statuses: string[]) => actionsThisTurn([{ statuses }]);
    expect(actions()).toBe(2);
    expect(actions("quickened")).toBe(3);
    expect(actions("slowed")).toBe(1);
    expect(actions("quickened", "slowed")).toBe(2);
    expect(actions("stunned", "stunned-1")).toBe(0);
    expect(actions("stunned", "quickened")).toBe(0);
  });

  it("takes the whole turn for each stack of Stunned", async () => {
    const goblin = creature();
    await raiseLevel(goblin, "stunned", 2);
    for (const left of [1, 0]) {
      say.mockClear();
      await turn(goblin);
      expect(said()).toContain("No actions this turn.");
      expect(stopByCondition(goblin, "cantAttack")).toBe(true);
      expect(stopByCondition(goblin, "cantAct")).toBe(true);
      await endTurn(goblin);
      expect(statusLevel(goblin.effects, "stunned")).toBe(left);
    }
    expect(said()).toContain("Grik is no longer Stunned.");
  });

  it("hurts someone bleeding or on fire", async () => {
    const goblin = creature("bleeding", "burning");
    await turn(goblin);
    expect(goblin.system.hp.value).toBe(4);
    expect(goblin.applyDamage).toHaveBeenCalledWith(3, 1, { damageType: "fire" });
  });

  it("doesn't hurt them again at 0 HP", async () => {
    const goblin = creature("bleeding", "burning");
    goblin.system.hp.value = 1;
    await turn(goblin);
    expect(goblin.system.hp.value).toBe(0);
    await turn(goblin);
    expect(goblin.update).toHaveBeenCalledTimes(1);
    expect(goblin.applyDamage).not.toHaveBeenCalled();
  });

  it("says nothing for people without conditions, and for the Start of Round entry", async () => {
    await turn(creature());
    await onTurnStart({ actor: null } as Any);
    expect(say).not.toHaveBeenCalled();
  });
});

describe("the end of a turn", () => {
  it("takes 1 round off what lasts for rounds, and leaves the rest", async () => {
    const goblin = creature();
    await raiseLevel(goblin, "blind", 2);
    await raiseLevel(goblin, "bleeding");
    for (const kind of ["prone", "grabbed", "invisible", "immobilized", "petrified"])
      await goblin.createEmbeddedDocuments("ActiveEffect", [{ statuses: [kind] }]);
    await raiseLevel(goblin, "exhaustion", 2);
    await raiseLevel(goblin, "fear");
    await endTurn(goblin);
    const levels = (...kinds: string[]) => kinds.map((kind) => statusLevel(goblin.effects, kind));
    expect(levels("blind", "bleeding")).toEqual([1, 0]);
    expect(levels("prone", "grabbed", "invisible", "immobilized", "petrified")).toEqual([1, 1, 1, 1, 1]);
    expect(levels("fear", "exhaustion")).toEqual([4, 2]);
    expect(said()).toBe("<p>Grik is no longer Bleeding.</p>");
    await endTurn(goblin);
    expect(levels("blind")).toEqual([0]);
  });

  it("waits when they only got it during this turn", async () => {
    const goblin = creature();
    await setLevel(goblin, "quickened", 1, { [FLAG]: { gained: "c.1.0" } });
    await endTurn(goblin, 1);
    expect(statusLevel(goblin.effects, "quickened")).toBe(1);
    await endTurn(goblin, 2);
    expect(goblin.effects).toHaveLength(0);
  });

  it("leaves permanent ones, and ones with their own time", async () => {
    const goblin = creature();
    await setLevel(goblin, "blind", 1, { [FLAG]: { permanent: true } });
    await goblin.createEmbeddedDocuments("", [{ statuses: ["deaf"], duration: { value: 3 } }]);
    await endTurn(goblin);
    expect(has(goblin)).toEqual(["blind", "blind-1", "deaf"]);
  });
});

describe("how conditions end", () => {
  it("ends Invisible after an attack or a spell, and Bleeding after healing", async () => {
    const goblin = creature("invisible", "bleeding", "prone");
    await endInvisible(goblin);
    expect(has(goblin)).toEqual(["bleeding", "prone"]);
    await stopBleeding(goblin);
    expect(has(goblin)).toEqual(["prone"]);
    await stopBleeding(goblin);
    expect(say).toHaveBeenCalledTimes(2);
  });

  it("never ends what's permanent", async () => {
    const goblin = creature();
    const flags = { [FLAG]: { permanent: true, since: 0 } };
    for (const kind of ["invisible", "bleeding", "stunned"]) await setLevel(goblin, kind, 1, flags);
    (game as Any).actors = [goblin];
    await endInvisible(goblin);
    await stopBleeding(goblin);
    await fadeConditions(9000);
    await turn(goblin);
    expect(goblin.effects).toHaveLength(3);
    // More stacks of it are permanent too, and the DM can still take them off
    await raiseLevel(goblin, "bleeding");
    await stopBleeding(goblin);
    expect(statusLevel(goblin.effects, "bleeding")).toBe(2);
    await lowerLevel(goblin, "bleeding", 2);
    expect(goblin.effects).toHaveLength(2);
  });

  it("ends some after 10 minutes, unless they have their own time", async () => {
    const goblin = creature("prone", "grabbed");
    const add = (statuses: string[], more = {}) =>
      goblin.createEmbeddedDocuments("", [{ statuses, flags: { [FLAG]: { since: 0 } }, ...more }]);
    await add(["blind"]);
    await add(["stunned", "stunned-2"]);
    await add(["paralysis"], { duration: { seconds: 3600 } });
    (game as Any).actors = [goblin];
    await fadeConditions(599);
    expect(goblin.effects).toHaveLength(5);
    await fadeConditions(600);
    expect(has(goblin)).toEqual(["prone", "grabbed", "paralysis"]);
    expect(said()).toContain("Grik is no longer Blinded.");
    expect(said()).toContain("Grik is no longer Stunned.");
  });

  it("remembers when the ones that wear off started", () => {
    (game as Any).combat = { id: "c", started: true, round: 2, turn: 3 };
    const start = (...statuses: string[]) => {
      const effect = { statuses, getFlag: () => undefined, updateSource: vi.fn() };
      startFading(effect as Any);
      return effect.updateSource;
    };
    expect(start("sickened")).toHaveBeenCalledWith({ flags: { [FLAG]: { since: 100, gained: "c.2.3" } } });
    expect(start("prone")).not.toHaveBeenCalled();
  });
});

describe("Fear", () => {
  it("starts at 5, has a note, and loses 1 each round", async () => {
    const goblin = creature();
    await giveStatus(goblin, "fear");
    expect(statusLevel(goblin.effects, "fear")).toBe(5);
    expect(goblin.effects[0].description).toContain("line of sight");
    await turn(goblin);
    expect(said()).toContain("only move away");
    await endTurn(goblin);
    expect(statusLevel(goblin.effects, "fear")).toBe(4);
    // Frightened again
    await giveStatus(goblin, "fear");
    expect(goblin.effects).toHaveLength(1);
    expect(statusLevel(goblin.effects, "fear")).toBe(5);
    for (let i = 0; i < 5; i++) await endTurn(goblin);
    expect(goblin.effects).toHaveLength(0);
    expect(said()).toContain("Grik is no longer afraid.");
  });

  it("stays permanent when they're frightened again", async () => {
    const goblin = creature();
    await setLevel(goblin, "fear", 2, { [FLAG]: { permanent: true } });
    await giveStatus(goblin, "fear");
    expect(goblin.effects[0].flags).toEqual({ [FLAG]: { permanent: true } });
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

describe("getting a condition", () => {
  it("says what it does, but not at 0 HP or when a level goes down", async () => {
    const goblin = creature();
    const gain = (statuses: string[], options = {}) => onConditionAdded({ parent: goblin, statuses }, options, "me");
    await gain(["prone"]);
    expect(said()).toContain("Grik is Prone.");
    await gain(["stunned", "stunned-2"]);
    expect(said()).toContain("Grik is Stunned.");
    expect(say).toHaveBeenCalledTimes(2);
    await gain(["stunned", "stunned-1"], { oseLevelBefore: 2 });
    await gain(["panic", "panic-1"]);
    goblin.system.hp.value = 0;
    await gain(["unconscious"]);
    expect(say).toHaveBeenCalledTimes(2);
  });

  it("Shield Slam's button gives Slowed after a Hit, and Stunned after a Critical", async () => {
    const weapon: Any = { slam: true };
    const gives = (outcome: string) => slamGives(weapon, { outcome });
    expect(["miss", "graze", "hit", "crit"].map(gives)).toEqual(["", "", "slowed", "stunned"]);
    expect(slamGives({} as Any, { outcome: "crit" })).toBe("");
    expect(["hit", "crit"].map((outcome) => slamAlwaysGives(weapon, { outcome }))).toEqual(["", "slowed"]);
    const goblin = creature();
    vi.stubGlobal("fromUuidSync", () => ({ actor: goblin }));
    const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    const press = async (giveCondition: string) => {
      let click: Any;
      const button = { dataset: { giveCondition }, addEventListener: (_: string, fn: Any) => (click = fn) };
      activateGiveButton(null, {
        querySelectorAll: () => [button],
        querySelector: (selector: string) => (selector === ".chat-target" ? { dataset: { id: "x" } } : button),
      } as Any);
      await click(event);
    };
    await press("slowed");
    expect(has(goblin)).toEqual(["slowed", "slowed-1"]);
    await press("stunned");
    await press("stunned");
    expect(statusLevel(goblin.effects, "stunned")).toBe(2);
    (game as Any).user.isGM = false;
    await press("slowed");
    expect(warn).toHaveBeenCalled();
    expect(statusLevel(goblin.effects, "slowed")).toBe(1);
    for (const kind of ["slowed", "stunned"]) {
      expect(lang[`OSE.homebrew.condition.${kind}.give`]).toBeTruthy();
      expect(lang[`OSE.homebrew.note.slam.${kind}`]).toBeTruthy();
    }
  });
});
// biome-ignore-end lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
