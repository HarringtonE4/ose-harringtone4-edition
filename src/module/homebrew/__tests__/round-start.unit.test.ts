import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addRoundStart, onRoundStart, openRoundStart, readNotes, sortNotes } from "../round-start";

// biome-ignore-start lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
type Any = any;

const wait = vi.fn();
const close = vi.fn();
const originals = { game: (globalThis as Any).game, foundry: (globalThis as Any).foundry };

beforeEach(() => {
  vi.stubGlobal("game", {
    ...originals.game,
    system: { id: "ose-test" },
    users: { activeGM: { isSelf: true } },
    combats: new Map([["fight", {}]]),
  });
  vi.stubGlobal("foundry", {
    ...originals.foundry,
    utils: { ...originals.foundry.utils, escapeHTML: (s: string) => s.replaceAll("<", "&lt;") },
    applications: { instances: new Map([["ose-round-start", { close }]]), api: { DialogV2: { wait } } },
  });
  vi.stubGlobal("CONST", { TOKEN_DISPOSITIONS: { FRIENDLY: 1 } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const orc = {
  id: "orc",
  name: "Orc",
  isDefeated: false,
  token: { disposition: -1 },
  actor: { type: "monster", system: { hp: { value: 4, max: 4 } } },
};
const fight = (round: number, notes?: Any[], more = {}): Any => ({
  id: "fight",
  round,
  combatant: { isRoundStart: true },
  combatants: [{ isRoundStart: true }, orc],
  getFlag: (_: string, key: string) => (key === "roundNotes" ? notes : undefined),
  setFlag: vi.fn(),
  nextTurn: vi.fn(),
  createEmbeddedDocuments: vi.fn(),
  ...more,
});

describe("the Start of Round entry", () => {
  it("is added once to every fight, by one DM's computer", async () => {
    const fresh = fight(0, [], { combatants: [] });
    await addRoundStart(fresh);
    const [, [entry]] = fresh.createEmbeddedDocuments.mock.lastCall;
    expect(entry).toMatchObject({ name: "Start of Round", flags: { "ose-test": { roundStart: true } } });
    expect(existsSync("assets/status/round-start.png")).toBe(true);

    const copied = fight(0);
    await addRoundStart(copied);
    (game as Any).users.activeGM.isSelf = false;
    const elsewhere = fight(0, [], { combatants: [] });
    await addRoundStart(elsewhere);
    expect(copied.createEmbeddedDocuments).not.toHaveBeenCalled();
    expect(elsewhere.createEmbeddedDocuments).not.toHaveBeenCalled();
  });

  it("opens its window only when its turn comes and the fight moves forward", async () => {
    const forward = { direction: 1 };
    await onRoundStart(fight(2), { flags: {} } as Any, forward as Any);
    await onRoundStart(fight(2), { turn: 0 } as Any, { direction: -1 } as Any);
    await onRoundStart(fight(2, [], { combatant: orc }), { turn: 1 } as Any, forward as Any);
    expect(wait).not.toHaveBeenCalled();
    await onRoundStart(fight(2), { round: 2, turn: 0 } as Any, forward as Any);
    expect(wait).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe("its window", () => {
  const buttons = () => wait.mock.lastCall?.[0].buttons.map((b: Any) => b.action);

  it("asks about morale from round 2, while monsters are standing", async () => {
    await openRoundStart(fight(1));
    expect(buttons()).toEqual(["done"]);
    await openRoundStart(fight(2));
    expect(buttons()).toEqual(["morale", "done"]);
    expect(wait.mock.lastCall?.[0].content).toContain("Do the monsters need to make a morale check?");
  });

  it("shows what's still going, and says once when something has ended", async () => {
    const notes = [
      { text: "<Fog", until: 5 },
      { text: "Web", until: 3 },
      { text: "Lava", until: null },
    ];
    await openRoundStart(fight(3, notes));
    const { content } = wait.mock.lastCall?.[0] as Any;
    expect(content).toContain('value="&lt;Fog"');
    expect(content).toContain('value="2"');
    expect(content).toContain("This has ended: Web");
    expect(content).toContain('value="Lava"');
  });

  it("saves the notes and moves on, but only on its own turn", async () => {
    wait.mockResolvedValue({ action: "done", rows: [{ text: " Fog ", left: "3" }], who: [] });
    const combat = fight(2);
    await openRoundStart(combat);
    expect(combat.setFlag).toHaveBeenCalledWith("ose-test", "roundNotes", [{ text: "Fog", until: 5 }]);
    expect(combat.nextTurn).toHaveBeenCalledTimes(1);

    const later = fight(2, [{ text: "Fog", until: 5 }], { combatant: orc });
    await openRoundStart(later);
    expect(later.setFlag).not.toHaveBeenCalled();
    expect(later.nextTurn).not.toHaveBeenCalled();
  });

  it("changes nothing when it's closed", async () => {
    wait.mockResolvedValue(null);
    const combat = fight(2);
    await openRoundStart(combat);
    expect(combat.setFlag).not.toHaveBeenCalled();
    expect(combat.nextTurn).not.toHaveBeenCalled();
  });
});

describe("the notes", () => {
  it("last the number of rounds that was typed in", () => {
    const notes = readNotes(
      [
        { text: "Fog", left: "2" },
        { text: "Lava", left: "" },
        { text: "  ", left: "4" },
      ],
      1,
    );
    expect(notes).toEqual([
      { text: "Fog", until: 3 },
      { text: "Lava", until: null },
    ]);
    expect(sortNotes(notes, 2).going).toHaveLength(2);
    expect(sortNotes(notes, 3)).toEqual({ going: [notes[1]], ended: [notes[0]] });
  });
});
// biome-ignore-end lint/suspicious/noExplicitAny: small stand-ins for Foundry documents
