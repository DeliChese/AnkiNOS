# AnkiNOS (`v1.1.0`)

**A customizable, glass-style study workspace for Anki Desktop.**

*Không gian học tập kính mờ có thể tùy chỉnh dành cho Anki máy tính.*

Manage decks, plan reviews, and track progress from one dashboard. Anki renders your flashcards and handles grading and FSRS.

> **Final stable release** · Anki Desktop 25.02 or later · Tested on Windows with Anki 26.05
>
> Development ends with v1.1.0. There will be no further official updates. Thank you for using AnkiNOS.
>
> **Bản chính thức cuối cùng.** AnkiNOS dừng phát triển tại v1.1.0 và sẽ không có bản cập nhật chính thức nào sau bản này. Cảm ơn bạn đã sử dụng AnkiNOS.

---

## v1.1.0 · 30/11/2026

- **Pomodoro** adds 25/5, 50/10, custom, and stopwatch modes. The timer works in the reviewer and in a floating window, with separate study and break alerts you can trim.
- **Pomodoro statistics** show your sessions by week, month, and year. `.nosbackup` includes timer settings, history, and custom alerts.
- **Layout designer** adds a guided tour, a movable editor, and a freeform canvas. Start from scratch or a preset, then add action buttons, resize blocks, and choose their colors and effects.
- **Anki statistics** add deck, time range, and Anki search filters with a shortcut to matching cards in the Browser. Today’s metrics follow the selected scope, and load errors appear on the Statistics page.
- The welcome screen and About introduction are shorter.

---

## Make Anki your own / Tùy chỉnh giao diện

- **Appearance** offers six layouts, 16 color palettes, and eight font presets. Preview panel colors, button colors, and glass blur or opacity before applying.
- **Layout Designer** walks you through building a layout from scratch or from a preset. Move and resize sections, add actions, and customize their colors and effects.
- **Reviewer controls and Media Studio** let you style the card frame and rating buttons, and crop wallpapers, profile covers, and avatars without changing the original images.

## Plan and track your study / Lên lịch và theo dõi việc học

- **Daily Schedule** helps you work through overdue reviews. Create a temporary filtered deck or move overdue review dates with Anki Undo and a rollback history.
- **Pomodoro** offers 25/5, 50/10, custom, and stopwatch modes. Use it in the reviewer or as a floating timer, customize study and break alerts, and track sessions by week, month, or year.
- **Anki statistics** include 13 native graph sections. Filter by deck, period, or Anki search, open matching cards in the Browser, and export a PDF report.
- **Quick Commands and Notebook** let you search decks, notes, resources, and actions with `Ctrl+K` (`Cmd+K` on Mac). The built-in notebook supports tags, checklists, and Markdown export.
- **Profile backups** use `.nosbackup` archives for settings, images, notes, Pomodoro history and sounds, and the schedule log. AnkiNOS creates a recovery backup before restoring.

---

## Installation & Quick Start / Cài đặt & Bắt đầu nhanh

1. Download [AnkiNOS-1.1.0.ankiaddon](https://github.com/DeliChese/AnkiNOS/releases/download/v1.1.0/AnkiNOS-1.1.0.ankiaddon). In Anki, open **Tools → Add-ons → Install from file**, select the file, and restart Anki.
2. Open **Appearance** in the sidebar to personalize the workspace. Select **Apply** to save your changes to the active profile.
3. Select the **i** icon for the User Guide. The AnkiNOS logo opens **About**, where you can see your installed version and changelog.

To install the version available on AnkiWeb, open **Tools → Add-ons → Get Add-ons**, enter code `1007517731`, and restart Anki. See compatibility details on the [AnkiWeb listing](https://ankiweb.net/shared/info/1007517731).

AnkiNOS follows Anki's language by default and is available in **English, Tiếng Việt, and 简体中文**. To return to Anki's standard interface, select **Profile → Use native Anki**.

To install from this repository, place the add-on folder in your Anki `addons21/` directory and restart Anki.

Use `Ctrl+Shift+K` to search the Deck Library, `Ctrl+,` to open AnkiNOS Settings, or `Alt+Shift+L` to cycle layouts.

---

## Issue history & translations / Lịch sử báo lỗi & bản dịch

- Browse existing reports and discussions on [GitHub Issues](https://github.com/DeliChese/AnkiNOS/issues).
- See how the language packs work in the [translation guide](docs/I18N-GUIDE.md).

---

## Acknowledgements / Lời cảm ơn

AnkiNOS would not exist without the open-source ecosystem and community around Anki:

- **[Anki](https://apps.ankiweb.net/) & Damien Elmes** — for building the spaced-repetition engine that powers everything underneath.
- **[FSRS](https://github.com/open-spaced-repetition/fsrs4anki) (Jarrett Ye & open-spaced-repetition contributors)** — for modern memory modeling and Retrievability metrics.
- **[Onigiri](https://github.com/thepeacemonk/Onigiri)** — for inspiring AnkiNOS's semantic light/dark palette architecture and welcoming polish (independent implementation; no Onigiri code or assets are bundled — see [THEME-NOTES.md](THEME-NOTES.md)).
- **Open-source color palette creators** — [Catppuccin](https://github.com/catppuccin/catppuccin), [Rosé Pine](https://rosepinetheme.com/palette/), [Nord](https://www.nordtheme.com/), [Solarized](https://ethanschoonover.com/solarized/), [Dracula](https://draculatheme.com/), [Gruvbox](https://github.com/morhetz/gruvbox), [Everforest](https://github.com/sainnhe/everforest), [Kanagawa](https://github.com/rebelot/kanagawa.nvim), and [Tokyo Night](https://github.com/enkia/tokyo-night-vscode-theme).

---

## Technical Docs & Verification / Tài liệu kỹ thuật & Kiểm thử

- Working guide & invariants: [AGENTS.md](AGENTS.md)
- Deep-dive reference docs: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/FILE-MAP.md](docs/FILE-MAP.md), [docs/BRIDGE-AND-DATA.md](docs/BRIDGE-AND-DATA.md), [docs/UI-THEMES-LAYOUTS.md](docs/UI-THEMES-LAYOUTS.md), [docs/I18N-GUIDE.md](docs/I18N-GUIDE.md), [docs/TESTING-AND-CI.md](docs/TESTING-AND-CI.md)
- Theme credits & contrast methodology: [THEME-NOTES.md](THEME-NOTES.md)

```powershell
# Fast checks (i18n parity, Python bytecode, unit tests)
node tests/i18n-check.mjs
python -m compileall -q .
python tests/run-unit.py

# Chromium UI & contrast suites (Node 22+ & local Chrome)
node tests/theme-check.mjs
node tests/tools-ui.mjs
node tests/ui-check.mjs

# Real Anki offscreen smoke test
python tests/anki-smoke.py

# Inspect clean release file list without writing an archive
python scripts/build-addon.py --dry-run
```

## Building the release / Đóng gói bản phát hành

Run `python scripts/build-addon.py` from the `v1.1.0` checkout to build `dist/AnkiNOS-1.1.0.ankiaddon`. The **Package AnkiNOS release** workflow builds the same add-on from the Git tag.

## License

Released under the [MIT License](LICENSE).
