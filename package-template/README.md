# SimpleArch package template

SimpleArch's catalog is file-driven. Every package is one object in the `packages` array of a category file in [`data/categories/`](../data/categories/). `node scripts/compile-catalog.mjs` compiles those files into `src/data/catalog.json`, which the site and the script generator read. A package submission therefore comes down to **one `PackageItem` object added to the right category file**.

This folder holds:

```text
package-template/
├── metadata.json   # One PackageItem, in the exact shape of src/types/catalog.ts, ready to paste
├── README.md       # This guide
├── media/          # Optional: before/after screenshots for the "View Preview" button on the card
└── config/         # Optional: a baseline config to share with reviewers (not installed by the script)
```

---

## 1. Pick the category file

Add the package to the category it belongs to. The `id` column is the category id used everywhere else, for example in `dependsOn`. In `single` categories the user picks one package, and in `multi` categories they can pick several.

| File | Category `id` | Name | Selection |
| :--- | :--- | :--- | :--- |
| `01-installation-mode.json` | `installation-mode` | Installation Mode | single |
| `02-gpu-driver.json` | `gpu-driver` | GPU Graphics Drivers | single |
| `03-display-protocol.json` | `display-protocol` | Display Protocol | single |
| `04-desktop-architecture.json` | `desktop-architecture` | Desktop Architecture Paradigm | single |
| `05-desktop-environment.json` | `desktop-environment` | Integrated Desktop Environment | single |
| `06-compositor-wm.json` | `compositor-wm` | Compositor & Window Manager | single |
| `07-display-manager.json` | `display-manager` | Display & Login Manager | single |
| `08-aur-helper.json` | `aur-helper` | AUR Helper & Package Engine | single |
| `09-status-bar.json` | `status-bar` | Status Bar & Desktop Panels | single |
| `10-launcher.json` | `launcher` | Application Launcher & Command Palette | single |
| `11-notification.json` | `notification` | Notification Daemon & Notification Center | single |
| `12-osd.json` | `osd` | On-Screen Display (OSD) Overlays | single |
| `13-wallpaper.json` | `wallpaper` | Wallpaper Daemon & Visual Backgrounds | single |
| `14-idle-lock.json` | `idle-lock` | Idle Management & Screen Locker | single |
| `15-clipboard.json` | `clipboard` | Clipboard History & Managers | multi |
| `16-color-picker.json` | `color-picker` | Screen Color Picker & Eyedropper | multi |
| `17-screenshot.json` | `screenshot` | Screenshot & Annotation Utilities | multi |
| `18-screen-recorder.json` | `screen-recorder` | Hardware Screen Recording & Streaming | multi |
| `19-polkit.json` | `polkit` | Polkit Authentication Agent | single |
| `20-portal.json` | `portal` | XDG Desktop Portals | multi |
| `21-theming-tools.json` | `theming-tools` | Theming & Appearance Configuration | multi |
| `22-icons-cursors.json` | `icons-cursors` | Icon & Cursor Theme Packs | multi |
| `23-fonts.json` | `fonts` | Fonts, Typography & Nerd Font Glyphs | multi |
| `24-audio-stack.json` | `audio-stack` | Audio Server & Control Utilities | multi |
| `25-network.json` | `network` | Network Management | single |
| `26-bluetooth.json` | `bluetooth` | Bluetooth Management | multi |
| `27-brightness.json` | `brightness` | Backlight & Display Brightness Control | multi |
| `28-power.json` | `power` | Power & Battery Management | single |
| `29-browser.json` | `browser` | Web Browser | multi |
| `30-terminal.json` | `terminal` | Terminal Emulator | multi |
| `31-file-manager-gui.json` | `file-manager-gui` | Graphical File Manager (GUI) | multi |
| `32-file-manager-tui.json` | `file-manager-tui` | Terminal File Manager (TUI) | multi |
| `33-media-viewer.json` | `media-viewer` | Media, Video & Image Viewers | multi |
| `34-documents-notes.json` | `documents-notes` | Document & Markdown Editors | multi |
| `35-file-transfer.json` | `file-transfer` | Local Network File Transfer & Sharing | multi |
| `36-cli-modern.json` | `cli-modern` | Modern CLI Coreutils (Rust & Go Ergonomics) | multi |
| `37-git-tools.json` | `git-tools` | Git & Version Control Interfaces | multi |
| `38-containers.json` | `containers` | Containers & Virtualization | multi |
| `39-dev-runtimes.json` | `dev-runtimes` | Polyglot Runtimes & Version Managers | multi |
| `40-disk-tools.json` | `disk-tools` | Disk, Partition & Filesystem Tools | multi |
| `41-firewall.json` | `firewall` | Firewall & Security Interface | single |
| `42-ime.json` | `ime` | Input Method Editors (IME) & Asian Typography | single |

If nothing fits, say so in your issue or PR. A new category is a new `NN-<id>.json` file with the `Category` fields from `src/types/catalog.ts`, so the maintainer should agree on it first.

## 2. Fill in `metadata.json`

`metadata.json` is a single `PackageItem` (see `src/types/catalog.ts`). Field names and casing must match exactly, because the object is pasted into the category's `packages` array unchanged. Remove the optional fields you don't need.

| Field | Required | What it is |
| :--- | :---: | :--- |
| `id` | yes | Unique across **all** categories, kebab-case (e.g. `foot`, `swaync`). Tests fail on duplicates. |
| `name` | yes | Display name on the card. |
| `packageName` | yes | Exact pacman/AUR package name. Several packages go in one string, separated by spaces (`"pipewire pipewire-pulse wireplumber"`). |
| `source` | yes | `"repo"` (official Arch repos, installed with pacman) or `"aur"` (installed with the AUR helper). |
| `description` | yes | One or two sentences. |
| `pros` / `cons` | recommended | Short strings: 2–4 pros, 1–3 honest cons. Every current entry has both. |
| `stabilityScore` | recommended | Integer from 1 to 10 (release maturity, upstream stability). |
| `tags` | recommended | Free-form lowercase strings shown as context, e.g. `wayland`, `x11`, `rust`, `tui`, `gui`. Look at the target file for the tags its neighbours use. |
| `recommended` | optional | `true` puts it in the "Recommended" preset. Use it sparingly; maintainers decide. |
| `websiteUrl`, `githubUrl` | optional | Shown as the "site" / "src" links on the card. |
| `targetConfigPath` | optional | Where the tool's config lives, shown on the card (e.g. `~/.config/foot/foot.ini`). Display only; the generated script does not write configs. |
| `services` / `userServices` | optional | systemd system / user units the generated script enables (e.g. `["bluetooth"]`). |
| `envVars` | optional | Environment variables the script exports, as an object of strings. |
| `hardwareRequirements` | optional | `{ "ancient_hardware_friendly": bool, "gpu_compositing_required": bool }`. |
| `media` | optional | Preview images for the card. See step 3. |

`isOmarchyDefault`, `defaultConfigRepo` and `dotfiles` also exist in the type. They are maintainer-managed, so leave them out of a submission.

## 3. Media (optional)

The card's "View Preview" button shows `media.before_ricing.file` as an image. The site is a static export, so the path must be one the site serves: images go in `public/media/<package-id>/` in the repository and are referenced as `/media/<package-id>/<file>` (as in the template). `media.after_ricing` takes a list of `{ title, description, file, type }` with `type` one of `image`, `gif`, `video`.

Use `.png` or `.webp` for stills, keep each file under about 5 MB, and use only a throwaway/dummy setup, with no personal data visible in screenshots.

## 4. Submit

**Option A: pull request (preferred).**

1. Add your `metadata.json` object to the `packages` array of the category file from step 1. Keep the file's existing order and formatting.
2. If you have media, add it under `public/media/<package-id>/`.
3. Run `node scripts/compile-catalog.mjs` and commit the regenerated `src/data/catalog.json` with your change. CI recompiles and fails on drift.
4. Run `npm test`, which checks that ids are unique and that the required fields and `source` are valid.
5. Open the PR and fill in the PR template.

**Option B: issue with a zip.** If you'd rather not touch the repository, copy this folder, fill in `metadata.json`, add any screenshots to `media/`, zip it and open an issue titled `[Package Submission] <name>` with the zip attached and the target category id. A maintainer turns it into the Option A change: the object goes into the category file, the media into `public/media/<package-id>/`, and the catalog is regenerated.

Either way, the maintainers check the package names against the Arch repos/AUR and test the generated script before merging.
