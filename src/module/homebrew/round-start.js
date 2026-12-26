/**
 * @file Homebrew: the "Start of Round" entry in the combat tracker.
 *
 * Every fight gets one, and it always goes first. On its turn, a window opens for the DM with what happens at the
 * start of a round: lair actions, lasting effects, and whether the monsters need to check morale.
 * What the DM writes there is kept with the fight, in the "roundNotes" flag.
 */
import OSE from "../config";
import { moraleQuestion, rollGroupMorale } from "./morale";

const say = (key, data = {}) => game.i18n.format(`OSE.homebrew.roundStart.${key}`, data);
const safe = (text) => foundry.utils.escapeHTML(String(text));
const WINDOW_ID = "ose-round-start";
const EMPTY_ROWS = 3;

/** Add the entry to a new fight. Only one GM's computer does it. (Foundry hook "createCombat") */
export const addRoundStart = async (combat) => {
  if (!game.users.activeGM?.isSelf || combat.combatants.some((c) => c.isRoundStart)) return;
  await combat.createEmbeddedDocuments("Combatant", [
    {
      name: say("name"),
      img: `${OSE.assetsPath}/status/round-start.png`,
      flags: { [game.system.id]: { roundStart: true } },
    },
  ]);
};

/**
 * Sort the DM's notes into those still going and those that just ran out.
 *
 * @param {{ text: string, until: number | null }[]} notes - "until" is the round they end in, or null for never
 * @param {number} round - The round that's starting
 */
export const sortNotes = (notes, round) => ({
  going: notes.filter((n) => n.until === null || n.until > round),
  ended: notes.filter((n) => n.until !== null && n.until <= round),
});

/**
 * Turn the window's rows into notes. Rows without text are dropped.
 *
 * @param {{ text: string, left: string }[]} rows - What was typed in
 * @param {number} round - The round that's starting
 */
export const readNotes = (rows, round) =>
  rows
    .map(({ text, left }) => ({ text: text.trim(), left: Number.parseInt(left, 10) }))
    .filter(({ text }) => text)
    .map(({ text, left }) => ({ text, until: left > 0 ? round + left : null }));

const noteRow = ({ text = "", until = null }, round) => `
  <div class="flexrow round-note">
    <input type="text" name="text" value="${safe(text)}" placeholder="${safe(say("notePlaceholder"))}" aria-label="${safe(say("note"))}" />
    <input type="number" name="left" min="1" step="1" style="flex: 0 0 90px" value="${until === null ? "" : until - round}"
      placeholder="–" aria-label="${safe(say("left"))}" />
  </div>`;

const readForm = (form) => ({
  rows: [...form.querySelectorAll(".round-note")].map((row) => ({
    text: row.querySelector("[name=text]").value,
    left: row.querySelector("[name=left]").value,
  })),
  who: [...form.querySelectorAll("input[name=who]:checked")].map((box) => box.value),
});

/**
 * Open the window. "Done" and "Roll morale" save the notes, then move on to the next turn.
 *
 * @param {Combat} combat - The fight
 */
export const openRoundStart = async (combat) => {
  const round = Math.max(1, combat.round);
  const scope = game.system.id;
  const saved = combat.getFlag(scope, "roundNotes") ?? [];
  const { going, ended } = sortNotes(saved, round);
  // Nobody can be down before the first round
  const morale = round > 1 ? moraleQuestion(combat) : null;

  const rows = [...going, ...Array.from({ length: EMPTY_ROWS }, () => ({}))].map((note) => noteRow(note, round));
  const button = (action, label, icon, more = {}) => ({
    action,
    label,
    icon,
    ...more,
    callback: (_event, target) => ({ action, ...readForm(target.form) }),
  });

  // Last round's window may still be open
  await foundry.applications.instances.get(WINDOW_ID)?.close();
  const answer = await foundry.applications.api.DialogV2.wait({
    id: WINDOW_ID,
    window: { title: say("title", { round }) },
    position: { width: 480 },
    content: `
      ${ended.map(({ text }) => `<p><strong>${say("ended", { text: safe(text) })}</strong></p>`).join("")}
      <h3>${say("notes")}</h3>
      <p>${say("notesHint")}</p>
      <div class="flexrow"><span>${say("note")}</span><span style="flex: 0 0 90px">${say("left")}</span></div>
      ${rows.join("")}
      ${morale ? morale.content : ""}`,
    buttons: [
      ...(morale ? [button("morale", say("rollMorale"), "fas fa-dice-d20")] : []),
      button("done", say("done"), "fas fa-forward", { default: true }),
    ],
    rejectClose: false,
  });
  // Closed without a button, or the fight ended meanwhile
  if (!answer?.action || !game.combats.has(combat.id)) return;

  const notes = readNotes(answer.rows, round);
  if (JSON.stringify(notes) !== JSON.stringify(saved)) await combat.setFlag(scope, "roundNotes", notes);
  if (answer.action === "morale") await rollGroupMorale(combat, morale, answer.who);
  // It can also be opened in the middle of a round, and then nobody's turn is skipped
  if (combat.combatant?.isRoundStart && combat.round === round) await combat.nextTurn();
};

/** Open the window when the entry's turn comes. Only one GM's computer does it. (Foundry hook "updateCombat") */
export const onRoundStart = (combat, changed, options) => {
  if (!game.users.activeGM?.isSelf || !("turn" in changed || "round" in changed) || options?.direction === -1) return;
  if (combat.round > 0 && combat.combatant?.isRoundStart) return openRoundStart(combat);
};
