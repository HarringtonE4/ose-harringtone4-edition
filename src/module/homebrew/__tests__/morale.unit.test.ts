import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askMorale, checkMorale } from "../morale";
import { fade, halfDown } from "../rules";

// biome-ignore-start lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
type Any = any;

const say = vi.fn();
const wait = vi.fn();
const close = vi.fn();
const originals = { game: (globalThis as Any).game, foundry: (globalThis as Any).foundry };
let dice: number[] = [];
let formulas: string[] = [];

beforeEach(() => {
  dice = [];
  formulas = [];
  vi.stubGlobal("game", {
    ...originals.game,
    system: { id: "ose-test" },
    user: { id: "me" },
    users: { activeGM: { isSelf: true } },
    settings: { get: () => "publicroll" },
    combats: new Map([["fight", {}]]),
  });
  vi.stubGlobal("foundry", {
    ...originals.foundry,
    utils: { escapeHTML: (s: string) => s.replaceAll("<", "&lt;") },
    applications: { instances: new Map([["ose-morale-check", { close }]]), api: { DialogV2: { wait } } },
  });
  vi.stubGlobal("CONST", { TOKEN_DISPOSITIONS: { FRIENDLY: 1, HOSTILE: -1 } });
  vi.stubGlobal("CONFIG", { ...(globalThis as Any).CONFIG, sounds: { dice: "" } });
  vi.stubGlobal("ChatMessage", { create: say, getWhisperRecipients: () => ["dm"] });
  vi.stubGlobal(
    "Roll",
    class {
      total = 0;
      constructor(formula: string) {
        formulas.push(formula);
      }
      async evaluate() {
        this.total = dice.shift() ?? 0;
        return this;
      }
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const monster = (id: string, more: Any = {}): Any => ({
  id,
  name: id,
  isDefeated: false,
  hasPlayerOwner: false,
  token: { disposition: -1 },
  actor: { type: "monster", system: { hp: { value: 4, max: 4 }, saves: { spell: { value: 13 } } } },
  ...more,
});
const fight = (combatants: Any[], flags: Any = {}): Any => ({
  id: "fight",
  combatants,
  getFlag: (_: string, key: string) => flags[key],
  setFlag: vi.fn(),
});

describe("a morale check", () => {
  it("is a Will save for each monster, on one card", async () => {
    dice = [13, 12, 20];
    const noSave = monster("Slime");
    noSave.actor.system.saves.spell.value = 0;
    await checkMorale([monster("Grik"), monster("<b>Snag"), noSave]);
    expect(formulas).toEqual(["1d20", "1d20", "1d20"]);
    expect(say).toHaveBeenCalledTimes(1);
    const rows = say.mock.lastCall?.[0].content.match(/<li>.*?<\/li>/g);
    expect(rows[0]).toContain("keeps fighting");
    expect(rows[1]).toContain("&lt;b>Snag");
    expect(rows[1]).toContain("loses its nerve");
    expect(rows[2]).toContain("the DM decides");
  });

  it("can have a penalty from Fear", async () => {
    dice = [10];
    await checkMorale([monster("Grik")], -5);
    expect(formulas).toEqual(["1d20 + -5"]);
    expect(say.mock.lastCall?.[0].content).toContain("-5");
  });

  it("stays hidden when the DM's rolls are private", async () => {
    (game as Any).settings.get = () => "gmroll";
    await checkMorale([monster("Grik")]);
    expect(say.mock.lastCall?.[0].whisper).toEqual(["dm"]);
  });
});

describe("the question at the start of a round", () => {
  const next = { direction: 1 };

  it("comes from round 2, only when the fight moves forward and a monster is standing", async () => {
    const combat = fight([monster("Grik")]);
    await askMorale(combat, { round: 1 } as Any, next as Any);
    await askMorale(combat, { turn: 2 } as Any, next as Any);
    await askMorale(combat, { round: 2 } as Any, { direction: -1 } as Any);
    await askMorale(fight([monster("Grik", { isDefeated: true })]), { round: 2 } as Any, next as Any);
    (game as Any).users.activeGM.isSelf = false;
    await askMorale(combat, { round: 2 } as Any, next as Any);
    expect(wait).not.toHaveBeenCalled();
    (game as Any).users.activeGM.isSelf = true;
    await askMorale(combat, { round: 2 } as Any, next as Any);
    expect(wait).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("lists the monsters still standing, and says when half are down", async () => {
    const dead = monster("Dead");
    dead.actor.system.hp.value = 0;
    const hero = monster("Mira", { actor: { type: "character" } });
    const ally = monster("Guard", { token: { disposition: 1 } });
    wait.mockResolvedValue(["Grik"]);
    dice = [15];
    const combat = fight([dead, monster("Grik"), hero, ally]);
    await askMorale(combat, { round: 2 } as Any, next as Any);
    const { content } = wait.mock.lastCall?.[0] as Any;
    expect(content.match(/value="(\w+)"/g)).toEqual(['value="Grik"']);
    expect(content).toContain("1 of 2 monsters are down");
    expect(content).toContain("a check is due.");
    expect(formulas).toHaveLength(1);
    expect(combat.setFlag).toHaveBeenCalledWith("ose-test", "halfChecked", true);
  });

  it("doesn't ask for the same half twice, and rolls nothing for No check", async () => {
    wait.mockResolvedValue([]);
    const combat = fight([monster("Dead", { isDefeated: true }), monster("Grik")], { halfChecked: true });
    await askMorale(combat, { round: 3 } as Any, next as Any);
    expect(wait.mock.lastCall?.[0].content).toContain("already checked");
    expect(say).not.toHaveBeenCalled();
    expect(combat.setFlag).not.toHaveBeenCalled();
  });
});

describe("the numbers", () => {
  it("half is reached at exactly half, and rounds up for odd groups", () => {
    expect([halfDown(0, 1), halfDown(1, 2), halfDown(1, 3), halfDown(2, 3)]).toEqual([false, true, false, true]);
  });
  it("a status loses 1 every 10 minutes and never goes below 0", () => {
    expect(fade(3, 1300)).toEqual({ left: 1, spent: 1200 });
    expect(fade(1, 6000)).toEqual({ left: 0, spent: 600 });
    expect(fade(2, -600)).toEqual({ left: 2, spent: 0 });
  });
});
// biome-ignore-end lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
