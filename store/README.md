# Chrome Web Store submission draft

Updated 2026-12-16 (originally prepared 2026-11-14) for owner review. No Store item exists and no upload, publication or push is authorized by this preparation. The product scope is [Facebook-first viewing](../docs/biz/product.md).

## Copy and assets

- [Vietnamese listing](listing.vi.txt) and [English listing](listing.en.txt): the first line is the name, the next paragraph is the short description, and the remaining paragraphs are the detailed description.
- Use the existing [128-pixel icon](../icons/icon128.png).
- `screenshots/hud.vi.png`, `screenshots/hud.en.png`, `screenshots/popup.vi.png`, `screenshots/popup.en.png`, `screenshots/settings.vi.png`, `screenshots/settings.en.png`, `screenshots/restore.vi.png`, `screenshots/restore.en.png`: intended 1280 × 800 captures of the actual extension UI (HUD on a synthetic offline Reel fixture, centered popup, settings and restore preview with synthetic sample records, never a live account or real block result). Capture verification is recorded in `artifacts/store-capture.json`.
- [Privacy text](../PRIVACY.md) and the installed [privacy page](../privacy.html) must remain consistent with the Dashboard disclosures.
- [Support](https://github.com/sovergarden-dev/syrin-next/issues) exists on the public repository. The new local issue template will become available after an authorized push; no report has been posted.

Recreate the screenshots with `node scripts/capture-store.mjs` from the repository root (set `SYRIN_HEADED=1` if headed mode is needed on Windows). This uses an isolated, network-blocked Chromium profile, captures the actual UI and removes its own profile. `SYRIN_EXTENSION_PATH` can select an extracted package. Recapture after the release version or visible UI changes; current captures are development-build drafts.

Google requires a narrowly defined single purpose and a minimally distracting interface. Its listing guide requires an icon and at least one screenshot. These drafts describe viewing controls for Facebook Reels and retain the distinction between native blocking and local filtering. References checked 2026-11-14: [quality guidelines](https://developer.chrome.com/docs/webstore/program-policies/quality-guidelines), [listing requirements](https://developer.chrome.com/docs/webstore/cws-dashboard-listing).

## Privacy practices worksheet

Single purpose: give desktop Facebook Reels viewers control over clip advancement, sponsored-Reel skipping and unwanted authors, with optional viewing and library tools.

| Access or data | Actual use |
| --- | --- |
| `storage` | Settings, local library and history, migration/recovery copies, and compact collection membership in Chrome Sync. |
| `scripting` | Supported-page controls and reversible background-play handling; no remote executable code. |
| Facebook hosts | Reel context and owned author-profile tabs for native blocking. A Reels-only path would not cover the profile confirmation flow. |
| Other platform hosts | Optional access requested when that experimental platform is enabled. |
| `downloads` | Optional current-video or selected collection downloads through Chrome. |
| Website content and browsing activity | Current Reel URLs, media, author identity and user-saved favorites; new watched history only when its switch is enabled. |
| Account identifier | The Facebook account ID available in `c_user` associates local block history with an account. Passwords, full cookie strings and authentication tokens are not stored or sent to a developer server. |
| User notes and backup files | Notes stay local. A user-selected full backup includes settings, collections, preferences, viewing history and block history. Imports never execute account actions. |
| Chrome Sync | Settings and compact collection identifiers use Chrome's sync area under browser/account preferences. Cloud transport has not been independently verified and is excluded from the current test pass at the owner's request. |
| Support reports | Users review and submit diagnostics themselves. The extension does not automatically send reports, analytics or backup contents. |

Select the Dashboard's current data categories based on this worksheet and the actual form; do not declare that no data is handled merely because it stays local. Google's [data-handling FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), checked 2026-11-14, explicitly covers local processing and privacy-policy disclosure. No paid service, advertising, data sale or unrelated data use is implemented.

## Compatibility and publication gates

The manifest's minimum is Chrome 116, matching the [Document PiP API floor](https://developer.chrome.com/docs/web-platform/document-picture-in-picture), checked 2026-11-14; it is not a runtime test receipt for Chrome 116. The observed installed browser is Google Chrome 152.0.7977.76 on Windows. Automated tests use the installed Playwright Chromium build. Only measured versions and cases may be described as tested.

The current ZIP is deterministic, LF-normalized and contains only runtime files and root user docs (`README.md`, `PRIVACY.md`, `LICENSE`, `help.html`, `privacy.html`), excluding internal `docs/*` and `store/*`. For development builds it injects a separate unpacked beta key and a development label. A separately authorized draft upload creates the Store item; Google's [identity procedure](https://developer.chrome.com/docs/extensions/reference/manifest/key), checked 2026-11-14, then exposes its public key in the Package tab without publishing. Prepare that upload without the unpacked beta key, record the resulting Store ID, and verify the matching development build before publication. Choose the release version under the existing release process and follow [data transfer](../docs/ref/beta-install.md). The unpacked beta ID is not a reserved Store item. No private signing key belongs in this folder.

The proposed public privacy URL is the repository's rendered `PRIVACY.md` on the release branch after an authorized push. The local privacy document and new issue template are not yet published; verify their public URLs before submission.

The pre-refinement runtime completed a 3,609-second Facebook watch, including 20 minutes minimized, 10 minutes in PiP and a bounded slow-network phase. The final PiP playback-state refinement was then checked in a separate 215-second live probe that matched the final runtime hashes and verified pause/resume together. The longest page-sample gap was 33.283 seconds, and later tab-activation notifications became stale; this is not a claim of seamless playback under every browser policy. Decoded audio was measured separately; physical speaker output was not verified. See the [verification record](../docs/research/syrin-next-verification.md).

Open evidence gates include an independently identifiable live sponsored-Reel sample, new-tester feedback, alternate native Facebook layouts/languages and experimental non-Facebook adapters. Google Sync is deferred, not passed. This preparation does not assert Store approval or stable-release readiness.

This folder is excluded from the unpacked extension ZIP; its assets are for the Store listing only.
