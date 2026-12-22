# Item Icons List

Every item that needs a picture, and which one it has. Claude updates this list as icons are chosen, added to the game, or new items are made.

**Last updated:** December 22, 2026

**Where the icons come from:** https://game-icons.net

**Style:** white drawing on a black square (black and white for now)

**What the status words mean**
- **Suggested:** Claude picked an icon; Eric hasn't approved it yet.
- **Approved:** Eric said yes; not in the game yet.
- **Done:** the icon is in the game files.
- **Needs an icon:** nothing picked yet.

**Progress:** 25 done, 17 waiting for the item to be made

---

## Weapons

| Item | Icon name | Artist | Status |
|---|---|---|---|
| Dagger | plain-dagger | Lorc | Done |
| Short Sword | gladius | Skoll | Done |
| Long Sword | broadsword | Lorc | Done |
| Great Sword | two-handed-sword | Delapouite | Done |
| Spear | spear-hook | Lorc | Done |
| Mace | flanged-mace | Delapouite | Done |
| Axe | battered-axe | Lorc | Done |
| Battle Axe | battle-axe | Lorc | Done |
| Maul | thor-hammer | Delapouite | Done |
| Bow | pocket-bow | Lorc | Done |
| Crossbow | crossbow | Carl Olsen | Done |

## Armor and helmets

| Item | Icon name | Artist | Status |
|---|---|---|---|
| Leather Armor | leather-armor | Delapouite | Done |
| Chain Mail | chain-mail | Willdabeast | Done |
| Plate Mail | breastplate | Lorc | Done |
| Leather Helmet | hood | Lorc | Done |
| Chain Helmet | light-helm | Delapouite | Done |
| Plate Helmet | visored-helm | Lorc | Done |

## Starter pictures

The picture Foundry gives a brand-new item before you choose one for it.

| Kind of item | Icon name | Artist | Status |
|---|---|---|---|
| Weapon | crossed-swords | Lorc | Done |
| Armor | checked-shield | Lorc | Done |
| Spell | spell-book | Delapouite | Done |
| Item | swap-bag | Lorc | Done |
| Container | backpack | Delapouite | Done |
| Ability | skills | Delapouite | Done |
| Class | battle-gear | Lorc | Done |
| Race | three-friends | Delapouite | Done |

## Not made yet (will need icons when they are)

| Item | Status |
|---|---|
| Shield | Needs an icon (there is no shield in the equipment compendium yet) |
| Arcane cantrips: Read/Write Arcane Magic, Read Languages, Light, Detect Magic | Need icons |
| Divine cantrips: Read/Write Divine Magic, Turn Undead, Remove Fear, Detect Evil | Need icons |
| Primal cantrips: Read/Write Primal Magic, Animal Friendship, Talk to Animals, Fog Cloud | Need icons |
| Occult cantrips: Read/Write Occult Magic, Hypnotism, Illusion, Detect Illusion | Need icons |

## Things to remember

- The artists are credited in `assets/icons/CREDITS.md`, which the icons' license (CC BY 3.0) asks for. Keep that file with the icons.
- A weapon or armor already on a character changes to the general starter picture (crossed swords or shield), not its own icon. Drag a fresh copy from the compendium to get its own icon.

## For Claude

- Get icons by cloning https://github.com/game-icons/icons (path: `artist/icon-name.svg`). Convert to 512×512 PNG, white on black.
- Item icons: `assets/icons/<item-name>.png`, set by the `img:` line in each `src/packs/_source/homebrew-gear/*.yml`.
- Starter pictures: `assets/default/*.png`, chosen in `defaultIcons` in `src/module/item/entity.ts`.
- Add every new icon to `assets/icons/CREDITS.md`.
- This list lives in the repository root as `ITEM-ICONS-LIST.md` and in the "VTT Game" Claude project; keep both copies the same.
