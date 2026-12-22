/**
 * @file Monster archetypes: ready-made ability scores for the "Generate Saves" window.
 *
 * To add one, copy a block below, then change its key (the word before the colon), its label and its scores.
 * Any score that isn't listed becomes 10.
 */
export const ARCHETYPES = {
  soldier: { label: "Soldier", scores: { str: 15, con: 15, dex: 8, int: 8 } },
  caster: { label: "Caster", scores: { int: 16, cha: 14, con: 8, str: 8 } },
};

/** What a score is when an archetype doesn't mention it. */
export const NORMAL_SCORE = 10;

/**
 * All six scores for an archetype, or null if there's no such archetype.
 *
 * @param {string} key - A key from ARCHETYPES
 * @returns {Record<string, { value: number }> | null}
 */
export const archetypeScores = (key) => {
  const archetype = ARCHETYPES[key];
  if (!archetype) return null;
  return Object.fromEntries(
    ["str", "int", "wis", "dex", "con", "cha"].map((s) => [s, { value: archetype.scores[s] ?? NORMAL_SCORE }]),
  );
};

/**
 * The menu entries, e.g. "Soldier (STR 15, CON 15, DEX 8, INT 8)".
 *
 * @returns {Record<string, string>}
 */
export const archetypeOptions = () =>
  Object.fromEntries(
    Object.entries(ARCHETYPES).map(([key, { label, scores }]) => [
      key,
      `${label} (${Object.entries(scores)
        .map(([s, n]) => `${s.toUpperCase()} ${n}`)
        .join(", ")})`,
    ]),
  );
