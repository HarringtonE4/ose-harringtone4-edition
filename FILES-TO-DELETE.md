# Files to Delete

A one-time checklist for removing the files that came from the official OSE project and don't apply to this homebrew. Nothing in the game breaks if you do this slowly, so go at your own pace.

**How:** click a link, then:

- **For a folder:** click the **…** button at the top right of the page, choose **Delete directory**, then **Commit changes**.
- **For a single file:** click the **…** button at the top right of the file (or the trash can icon), choose **Delete file**, then **Commit changes**.

---

## 1. Do this one first

It belongs to the Quick-Start, which is gone. Until it's deleted, one of the automatic checks fails. The game itself works either way.

- [src/module/migration/__tests__/quick-start.unit.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/migration/__tests__/quick-start.unit.test.ts)

## 2. Folders (11)

These hold most of the files (over 280), so they're the biggest clean-up.

- [.devcontainer](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/.devcontainer)
- [.github/ISSUE_TEMPLATE](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/.github/ISSUE_TEMPLATE)
- [.vscode](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/.vscode)
- [assets/covers](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/assets/covers)
- [assets/quickstart](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/assets/quickstart)
- [docs](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/docs)
- [packages](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/packages)
- [scripts](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/scripts)
- [src/module/welcome](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/src/module/welcome)
- [src/packs/_source/quickstart](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/src/packs/_source/quickstart)
- [src/packs/quickstart](https://github.com/HarringtonE4/ose-harringtone4-edition/tree/main/src/packs/quickstart)

## 3. Other languages (11)

- [src/lang/ca.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/lang/ca.json)
- [src/lang/de.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/lang/de.json)
- [src/lang/es.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/lang/es.json)
- [src/lang/fr.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/lang/fr.json)
- [src/lang/it.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/lang/it.json)
- [src/lang/ko.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/lang/ko.json)
- [src/lang/pl.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/lang/pl.json)
- [src/lang/pt-BR.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/lang/pt-BR.json)
- [src/lang/ru.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/lang/ru.json)
- [src/lang/sv.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/lang/sv.json)
- [src/lang/zh-CN.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/lang/zh-CN.json)

## 4. Welcome screen and Quick-Start leftovers (7)

- [LICENSE.QUICKSTART](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/LICENSE.QUICKSTART)
- [assets/official-content.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/assets/official-content.json)
- [src/module/journal/__tests__/sheet-tour.unit.test.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/journal/__tests__/sheet-tour.unit.test.ts)
- [src/module/journal/sheet-tour.ts](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/module/journal/sheet-tour.ts)
- [src/scss/welcome.scss](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/scss/welcome.scss)
- [src/templates/apps/welcome-content.hbs](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/templates/apps/welcome-content.hbs)
- [src/templates/apps/welcome-main.hbs](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/src/templates/apps/welcome-main.hbs)

## 5. GitHub automation for the official project (4)

- [.github/workflows/lint.yml](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/.github/workflows/lint.yml)
- [.github/workflows/pre-release.yml](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/.github/workflows/pre-release.yml)
- [.github/workflows/publish-types.yml](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/.github/workflows/publish-types.yml)
- [.github/workflows/test.yml](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/.github/workflows/test.yml)

## 6. Notes and setup files for the official project's developers (10)

- [.all-contributorsrc](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/.all-contributorsrc)
- [.gitconfig.example](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/.gitconfig.example)
- [CHANGELOG.md](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/CHANGELOG.md)
- [CONTRIBUTING.md](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/CONTRIBUTING.md)
- [crowdin.yml](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/crowdin.yml)
- [dev-ose.lock](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/dev-ose.lock)
- [foundryconfig.json.example](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/foundryconfig.json.example)
- [rollup.types.config.js](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/rollup.types.config.js)
- [tools/symlink.js](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/tools/symlink.js)
- [tsconfig.types.json](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/tsconfig.types.json)

## 7. Last of all

- [FILES-TO-DELETE.md](https://github.com/HarringtonE4/ose-harringtone4-edition/blob/main/FILES-TO-DELETE.md) (this checklist)
