# Syrin Next (Auto Next)

Manifest V3 browser extension for Chrome and Chromium browsers that automatically advances to the next short video when a clip ends on **Facebook Reels**, **Instagram Reels**, **TikTok**, **YouTube Shorts**, and **X (Twitter) Videos**.

[Tiếng Việt](README.vi.md) · [Latest Stable Release (v3.20.0)](https://github.com/sovergarden-dev/syrin-next/releases/tag/v3.20.0) · [Installation](#installation) · [Privacy & Permissions](PRIVACY.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)

<img src=".github/assets/popup-v3.20.0.png" width="328" alt="Top section of the Syrin Next v3.20.0 popup showing per-platform auto-advance toggles.">

## Key Features

- **Hands-free auto-advance** across Facebook Reels, Instagram Reels, TikTok, YouTube Shorts, and X Videos, with per-platform toggles in the popup.
- **Anti-stall watchdog** that detects buffering loops or frozen clips (>10s) and triggers multi-stage fallback navigation (Next button -> arrow key -> scroll -> simulated swipe, up to 8 verified retries).
- **Seamless pre-scroll (-0.5s)** and automatic video loop disabling so playback end events fire reliably, including when the tab is in the background (keep the window visible or use Picture-in-Picture; Chrome pauses videos in fully minimized windows).
- **Author & keyword filtering** with centralized blocklist management, batch checkbox unblock, JSON import/export, and optional remote JSON blocklist subscription via URL.
- **Native Facebook account actions & clip tools**, including hard-blocking accounts from Reels, saving favorites, and downloading selected clips through the browser download manager.
- **Multilingual UI button detection** (Vietnamese, English, French, Spanish, German, Japanese, Korean).

## Installation

Unpacked installation for Chrome, Edge, and Chromium browsers:

1. Download `AutoNext_v<version>.zip` from [GitHub Releases](https://github.com/sovergarden-dev/syrin-next/releases), or download the `main` branch ZIP via **Code -> Download ZIP**.
2. Extract the ZIP into a dedicated folder.
3. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
4. Click **Load unpacked** and select the folder that directly contains `manifest.json`, `background.js`, `content.js`, `features.js`, and `popup.html`.
5. Open Facebook Reels, Instagram Reels, TikTok, YouTube Shorts, or X — the extension icon displays the **ON** badge.

To update, extract the new release into the same folder, click **Reload** on the extension card, and refresh open video tabs.

## Unreleased Changes on `main`

- Hardened Facebook account unblock target matching ([PR #2](https://github.com/sovergarden-dev/syrin-next/pull/2)): requires exact normalized display-name matching inside `[role="listitem"]` rows and aborts safely on ambiguous or duplicate matches instead of clicking a partial match. Live Facebook verification for the next tagged release is tracked separately.

## Privacy & Verification

See [PRIVACY.md](PRIVACY.md) for the full breakdown of local vs. synced storage and why each Manifest V3 permission (`storage`, `tabs`, `scripting`, `downloads`) is used. No remote executable code is loaded.

To run the automated unit tests (Node.js 20.19+):

```sh
npm ci --ignore-scripts
npm test
```

## License

This project is licensed under the [MIT License](LICENSE).
