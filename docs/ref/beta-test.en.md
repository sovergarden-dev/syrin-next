# Try Syrin Next beta

This guide is for a group of 3-5 desktop Chrome testers. Allow about 20-30 minutes. This is a development build, not a Chrome Web Store release. The test covers Facebook Reels; other platforms and Google Sync are outside this round.

## Install

1. Extract the test kit (containing the extension ZIP, guides, `beta-install.md` and `feedback.md`), then extract the extension ZIP into a permanent folder.
2. If you already use Auto Next or Syrin Next, export your data first. Keep the old installation but disable it. Do not enable both extensions on the same tab.
3. Open `chrome://extensions`, enable Developer mode, select Load unpacked and choose the extracted folder containing `manifest.json`.
4. Check `chrome://extensions`: the beta Extension ID must be `lpchpfodbnamfkompdindpcpdcghodno`. Reload Facebook and sign in yourself if necessary. Never send account credentials to the developer.
5. Open Syrin Next Settings and choose English or Vietnamese. Start with defaults and enable background playback or downloads only when needed below.

See `beta-install.md` in the test kit (or [docs/ref/beta-install.md](beta-install.md#english) in the repository) for data transfer instructions in English and Vietnamese. To return to the old installation, disable the beta, enable the old one and reload Facebook. Export new beta data before uninstalling it.

## Tasks

Record Pass, Problem or Not tested for each of the 8 numbered rows in `feedback.md`, including whether you needed help.

| Task | Action | Expected result |
| --- | --- | --- |
| 1. Auto-next | Finish 3-5 short Reels; also pause a clip and type in a comment field without submitting. | One transition at each completed clip; no automatic transition while intentionally holding the clip or typing. |
| 2. Sponsored Reels | Observe an actual Sponsored label if one appears while Skip sponsored Reels is enabled. | One skip; ordinary captions discussing ads do not trigger a skip. No sample means Not observed. |
| 3. Background playback | Enable Keep playing when switching tabs, use another tab for two minutes and minimize Chrome for two minutes. | Playback continues in the background; disabling the option or the extension removes the override. Note any visible stall. |
| 4. PiP picture and sound | Return to Reels, select Picture-in-Picture, verify sound and select Next clip twice. | PiP follows the correct clip, stays synchronized with play/pause and has no lost or overlapping audio. |
| 5. Correct download | Download one short clip, allowing the optional permission when prompted. Open the completed file in your usual player. | Correct clip with picture and sound. An unavailable-source message is not a successful download. |
| 6. Block target and cancellation | Select the red Block on Facebook (`⊘`) button on the on-video toolbar, check the target in Facebook's native dialog, then cancel. | Correct target, working cancellation and return to viewing. Confirm a real block only if you actually want that person blocked; local author skipping is a separate filter. |
| 7. Backup preview | Save a favorite, add a note in Settings → Library, export a full backup, select that file to preview a restore, then cancel. | Clear preview and unchanged data after cancellation. Keep the backup private. |
| 8. Cleanup preview and cancellation | Open Data & diagnostics → Manage retained local data. Review each group and cancel a deletion dialog if data exists. | Clear scope; cancellation preserves data. Delete only data you no longer need, after exporting anything you want to keep. |

Stop a task if data is lost, a block target is wrong or a download belongs to another clip. Record the steps; do not repeat a real account block to investigate.

## Feedback

Use the assigned T01-T05 code in `feedback.md`; no real name or email is needed. Send it privately to the project owner through your agreed channel. The extension sends no automatic report.

Copy diagnostics from the popup or Settings and review them before sharing. Do not include backups, cookies, account identifiers, private links or personal information in screenshots. Not tested and Not observed never count as Pass.
