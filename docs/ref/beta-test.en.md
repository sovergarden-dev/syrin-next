# Try Syrin Next beta

This guide is for a group of 3–5 desktop Chrome testers. Allow about 20–30 minutes. This is a development build, not a Chrome Web Store release. The test covers Facebook Reels; other platforms and Google Sync are outside this round.

## Install

1. Extract the test kit, then extract the extension ZIP into a permanent folder.
2. If you already use Auto Next or Syrin Next, export your data first. Keep the old installation but disable it. Do not enable both extensions on the same tab.
3. Open `chrome://extensions`, enable Developer mode, select Load unpacked and choose the extracted folder containing `manifest.json`.
4. The beta ID must be `lpchpfodbnamfkompdindpcpdcghodno`. Reload Facebook and sign in yourself if necessary. Never send account credentials to the developer.
5. Choose English or Vietnamese in Settings. Start with defaults and enable background playback or downloads only when needed below.

The extension includes `docs/ref/beta-install.md` for data transfer. To return to the old installation, disable the beta, enable the old one and reload Facebook. Export new beta data before uninstalling it.

## Tasks

Record Pass, Problem or Not tested for each task, including whether you needed help.

| Task | Action | Expected result |
| --- | --- | --- |
| Auto-next | Finish 3–5 short Reels; also pause a clip and type in a comment field without submitting. | One transition at each completed clip; no automatic transition while intentionally holding the clip or typing. |
| Sponsored Reels | Observe an actual Sponsored label if one appears while ad skipping is enabled. | One skip; ordinary captions discussing ads do not trigger a skip. No sample means Not observed. |
| Background and PiP | Enable background playback, use another tab for two minutes and minimize Chrome for two minutes. Open PiP, then select Next twice. | Playback continues; PiP follows the correct clip with sound and no overlapping audio. Note any visible stall. |
| Download | Download one short clip, allowing the optional permission when prompted. Open the completed file in your usual player. | Correct clip with picture and sound. An unavailable-source message is not a successful download. |
| Facebook blocking | Open the selected author's native Facebook block dialog, check the target, then cancel. | Correct target, working cancellation and return to viewing. Confirm a real block only if you actually want that person blocked; local author skipping is a separate filter. |
| Backup | Save a favorite and note, export a full backup, select that file to preview a restore, then cancel. | Clear preview and unchanged data after cancellation. Keep the backup private. |
| Cleanup | Open Data & diagnostics → Manage retained local data. Review each group and cancel a deletion dialog if data exists. | Clear scope; cancellation preserves data. Delete only data you no longer need, after exporting anything you want to keep. |

Stop a task if data is lost, a block target is wrong or a download belongs to another clip. Record the steps; do not repeat a real account block to investigate.

## Feedback

Use the assigned T01–T05 code in `feedback.md`; no real name or email is needed. Send it privately to the project owner through your agreed channel. The extension sends no automatic report.

Copy diagnostics from the popup or Settings and review them before sharing. Do not include backups, cookies, account identifiers, private links or personal information in screenshots. Not tested and Not observed never count as Pass.
