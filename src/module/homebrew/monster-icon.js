/**
 * @file Homebrew: the picture a new monster starts with, and the colour each one gets on the map.
 *
 * The picture is white on a black disc. Foundry can tint a token, which only colours the white part.
 * Monsters with a picture of their own are never tinted.
 */

/** Bright colours that are easy to tell apart on black. */
export const TINTS = [
  "#ff4d4d",
  "#ff9933",
  "#ffe14d",
  "#a6e22e",
  "#33cc66",
  "#33e0d0",
  "#4db8ff",
  "#6680ff",
  "#b366ff",
  "#ff66d9",
  "#ffb3b3",
  "#c49a6c",
];

const NO_TINT = "#ffffff";

/** Foundry's own picture for anyone without one. */
export const NOBODY = "icons/svg/mystery-man.svg";

export const monsterIcon = () => `systems/${game.system.id}/assets/icons/monster.png`;

/**
 * Monsters made before this had Foundry's picture, so they get the new one. Changes `source` itself.
 *
 * @param {object} source - A saved actor
 */
export const replaceOldIcon = (source) => {
  if (source?.type !== "monster") return;
  if (source.img === NOBODY) source.img = monsterIcon();
  const texture = source.prototypeToken?.texture;
  if (texture?.src === NOBODY) texture.src = monsterIcon();
};

const tintOf = (token) => String(token._source?.texture?.tint ?? NO_TINT).toLowerCase();

/**
 * Give a monster a random colour when it's placed on the map, from the ones used least there.
 * A copy of a token gets a new colour too. (Foundry hook "preCreateToken")
 *
 * @param {TokenDocument} token - The token being placed
 * @param {object} _data
 * @param {object} options - Shared by all the tokens placed at the same time
 */
export const tintMonster = (token, _data, options) => {
  if (token.actor?.type !== "monster" || !token.texture?.src?.endsWith(monsterIcon())) return;
  options.oseTints ??= [...(token.parent?.tokens ?? [])].map(tintOf);
  const used = options.oseTints;
  const current = tintOf(token);
  // Keep a colour the DM picked, or one that nobody here has
  const keep = current !== NO_TINT && (!TINTS.includes(current) || !used.includes(current));
  if (!keep) {
    const uses = (tint) => used.filter((t) => t === tint).length;
    const fewest = Math.min(...TINTS.map(uses));
    const free = TINTS.filter((tint) => uses(tint) === fewest);
    token.updateSource({ "texture.tint": free[Math.floor(Math.random() * free.length)] });
  }
  used.push(tintOf(token));
};
