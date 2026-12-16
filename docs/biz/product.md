# Syrin Next

> updated 2026-12-16 · 4.0.0

Syrin Next is a public Chrome extension for desktop Facebook Reels viewers who want continuous playback and direct control over unwanted authors. The first supported experience is Facebook Reels; other existing platform adapters remain experimental pending live verification.

The primary actions are auto-next, sponsored-Reel skipping and blocking the selected author on Facebook. Picture-in-Picture, background playback and current-video downloads are secondary, optional capabilities. Advanced libraries and filters must not impose continuous collection or UI complexity on the default experience.

The owner explicitly wants native account blocking, not merely skipping an author. “Blocked on Facebook” is a verified external result; “Skip this author” is a separate local filter. Failure must never silently substitute one for the other.

Public distribution is the intended direction. No pricing or billing change is part of this implementation. The product's differentiator is a verifiable viewing/control workflow; compatibility and performance claims require observed evidence.

Data stays in extension storage except for Chrome Sync when enabled and requested video downloads. Remote URL subscriptions are retired from the beta; imported lists remain available. Diagnostics must redact viewing URLs and author identities by default.

The owner selected MIT licensing on 2026-11-14. Syrin Next 4.0.0 remains focused on Facebook; other adapters and advanced library tools stay opt-in. Release packaging produces an unkeyed Store-ready `SyrinNext_4.0.0.zip` without injecting the unpacked beta key (which applies only to development builds). There is no published Chrome Web Store item yet.

The owner deferred Google Sync verification and, on 2026-12-16, dropped the 3-5 small-group tester gate to prepare the official 4.0.0 release package and Store assets. Local backup and restore provide the supported manual transfer path. Automatic PiP is retired; manual PiP remains. Expansion of playlists, bulk downloads and advanced filters remains paused while the core Facebook experience is verified. Store copy and 4.0.0 screenshots are prepared for owner review without publishing.
