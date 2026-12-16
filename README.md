# Syrin Next

[Tiếng Việt](README.vi.md) · [Download Latest ZIP](https://github.com/sovergarden-dev/syrin-next/releases/latest) · [Privacy](PRIVACY.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)

**Syrin Next 4.0.0** is a Facebook-first Chrome extension for continuous Facebook Reels playback, scoped sponsored-Reel skipping, and target-confirmed native author blocking, with optional Picture-in-Picture, background playback, exact-source downloads, and local library tools.

> **Download Extension Package (135 KB):** [**SyrinNext_4.0.0.zip**](https://github.com/sovergarden-dev/syrin-next/releases/download/4.0.0/SyrinNext_4.0.0.zip) · [All Releases](https://github.com/sovergarden-dev/syrin-next/releases/latest)
> Download the release ZIP above — do **not** use GitHub's **Code → Download ZIP** button (that downloads the raw source repository inside a nested folder). Currently installed manually via Developer Mode; a 1-click Chrome Web Store link will be added here once listed.

| On-video Facebook Reels toolbar | Quick toggle & 15-minute pause popup |
| --- | --- |
| ![Syrin Next on-video toolbar](store/screenshots/hud.en.png) | ![Syrin Next extension popup](store/screenshots/popup.en.png) |

## Install in 30 Seconds

Works on Google Chrome, Microsoft Edge, Brave, and other Chromium browsers (minimum Chrome 116):

1. **Download** [`SyrinNext_4.0.0.zip`](https://github.com/sovergarden-dev/syrin-next/releases/download/4.0.0/SyrinNext_4.0.0.zip) (or pick the newest build on the [Releases page](https://github.com/sovergarden-dev/syrin-next/releases/latest)).
2. **Extract** the ZIP into a permanent folder (for example `Documents\SyrinNext`). **Keep this folder in place** — if you delete or move it later, Chrome will remove the extension.
3. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`) and turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the folder that directly contains `manifest.json` (if extracting created an extra wrapper folder, open the inner folder first).
5. Click the puzzle-piece **Extensions** icon on your browser toolbar and **Pin** Syrin Next for quick access.

Open **Facebook Reels**: the on-video toolbar provides auto-next, next clip, manual Picture-in-Picture, native Facebook author blocking, and a tools menu. Open the extension popup anytime to toggle playback, pause auto-next for 15 minutes, open **Settings & library**, or open the built-in **Help** guide (`Alt + Shift` shortcuts and controls).

The interface automatically follows English or Vietnamese browser settings and can be switched in Settings. Facebook Reels is the primary experience; TikTok, YouTube Shorts, Instagram, and X are experimental opt-in adapters that request host access only when enabled.

Migrating from an older unpacked build or development beta? Follow [the installation and data-transfer guide](docs/ref/beta-install.md#english) first.

## Key Features

- Auto-advance when a clip finishes, with navigation verification, duplicate-advance guards, and pending-strategy cancellation when disabled.
- Independent switches for end-of-clip auto-next and sponsored-Reel skipping. Disabling the extension or pausing for 15 minutes suspends both; ad-only mode shows a dedicated status badge.
- Defaults to watching the full clip; early/late end-offset tuning is available under Advanced settings.
- Stalled or buffering playback shows a waiting status rather than skipping after 10 seconds; manual Next remains available.
- Scoped sponsored-label detection inside the active Reel container; holds the clip while typing, repeating, or handling an account action.
- Native Facebook blocking opens the selected author's profile in an owned tab and brings up Facebook's own confirmation dialog. Block history records an entry only after Facebook reports confirmation; uncertain outcomes are surfaced honestly.
- “Skip this author” is a local Syrin Next filter and does not modify your Facebook block list. Manage or undo Facebook blocks in Facebook's own settings.
- Document PiP follows replacement clips, including in lite mode, and only opens manually via the PiP control (never automatically on tab switches). Background playback can be enabled separately and restores cleanly when disabled.
- Exact-source video downloads resolve clip-bound progressive delivery URLs when present on the page (including Facebook HD entries). Download permission is optional; completion reflects Chrome's transfer status.
- Favorites and notes live on the private extension page; folders, playlists, advanced filters, and bulk link collection remain optional and off by default.
- Block history, Library, Advanced settings, Experimental platforms, and Data & diagnostics are collapsed by default. Remote URL blocklist subscriptions are retired while previously imported lists remain manageable via JSON.
- Versioned local full backups include settings, library, playback/HUD preferences, watched IDs, and block history with import preview, retained pre-restore copies, and resumable or cancellable interrupted restores.

Transfer completion does not claim independent frame-by-frame or audio verification. PiP and background playback depend on browser capabilities and policies. Facebook applies a block only to the selected profile, not to other profiles owned by the same person.

## Upgrading and Data

For an existing unpacked installation, **replace files inside the same folder and click Reload** in `chrome://extensions`, then reload open Facebook tabs to preserve its extension identity. Changing folders or reinstalling can assign a new ID; export a full backup first.

The official `SyrinNext_4.0.0.zip` release package is unkeyed so Chrome Web Store can assign its Store identity on upload; only development builds inject a separate pinned unpacked beta key. See [beta-install.md](docs/ref/beta-install.md#english) to preserve existing settings, library data, and history across installations.

Syrin Next retains a local pre-upgrade recovery copy and merges offline collection edits per item using logical revisions and deletion markers. Only complete snapshots are applied; if Chrome Sync capacity is exceeded or a write fails, local data stays intact and Settings reports local-only status. Saving to Chrome Sync does not prove delivery to another device.

Read [PRIVACY.md](PRIVACY.md). Diagnostic exports omit viewing URLs, authors, titles, account IDs, and free-form messages by default.

## Verification and Known Limits

Rebuilt from the Auto Next `3.20.0` baseline. Live Facebook testing on identical `4.0.0` runtime files covers native blocking, Document PiP, background playback, video downloads, and a 60-minute continuous soak (`3,607s`, `5,433 ms` max in-phase sample gap, 4 slow-network buffering recoveries) with measured limits recorded in [syrin-next-verification.md](docs/research/syrin-next-verification.md). On 2026-12-16 the owner dropped the 3–5 tester gate to prepare the official `4.0.0` release; live sponsored-Reel skipping (`NOT_VERIFIED`, 0 qualifying ads seen across 42 probe clips), physical speaker output, alternate Facebook layouts/languages, experimental non-Facebook adapters, and deferred Google Sync remain tracked in [beta-verification.md](docs/plan/beta-verification.md).

## Development and Verification

Requires Node.js 22.13+ and Python 3.11+.

```sh
npm ci
npx playwright install chromium
npm run check
npm test
npm run test:browser
npm run package
npm run test:package
npm run package:test-kit
```

`check` validates ES2023 syntax for runtime and tooling scripts, `manifest.json`, `_locales`, `ui.js` i18n keys, and local HTML links (including `#` fragments). Unit tests exercise runtime modules in isolated DOMs. Browser tests load the extension into isolated Chromium profiles with network-blocked Facebook fixtures and verify UI, native blocking, background playback, and Document PiP without using a live Facebook account.

Packages in `dist/` are deterministic (fixed timestamps, LF-normalized) and include only runtime files and root user documentation (`README.md`, `README.vi.md`, `PRIVACY.md`, `LICENSE`, `help.html`, `privacy.html`), excluding internal `docs/*` records, dev dependencies, and browser profiles.

Measure core navigation overhead on the Chromium fixture against the baseline commit (`c080527` required in local history):

```sh
node scripts/measure.mjs
```

## Documentation

- [Product scope](docs/biz/product.md)
- [Runtime and persistence](docs/arch/runtime.md)
- [Active verification plan](docs/plan/beta-verification.md)
- [Completed implementation and acceptance](docs/plan/done/syrin-next.md)
- [Verification record](docs/research/syrin-next-verification.md)
- [Beta installation and data transfer](docs/ref/beta-install.md#english)
- [Tester guide (EN)](docs/ref/beta-test.en.md) · [Feedback form](docs/ref/beta-feedback.md)
- [Changelog](CHANGELOG.md)
- [Legacy Auto Next 3.20.0 archive](https://github.com/sovergarden-dev/syrin-next/blob/c0805277e57e22fc18ecb663e2da49696030a36e/README.md)

## License

Licensed under the [MIT License](LICENSE).
