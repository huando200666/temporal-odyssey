# Temporal Odyssey 2.0 — implementation audit

Base: `a1cb5cc`, the existing `feature/chapter-01-sources` branch, includes the live Rồng Tiên WebGL2 demo. The supplied Word file is a product/design specification. The user's message explicitly authorizes publication after completion; development remains isolated on `feature/timeline-chibi-uneti` before updating `gh-pages`.

Preserve unchanged: official game logo, 61 legacy event IDs (including 33 myth entries), event gameplay definitions, quiz bank, three original video URLs, account/session keys, guest profile key, journal IDs, category development gates, XP and existing adventure idempotency markers. No destructive migration is planned.

Existing runtime: classic SPA `static/js/app.js`; API overrides `api-layer.js`; guest overrides `guest-mode.js`; Pages has an additional `static-pages.js` transport with the already configured Google Apps Script endpoint. `adventure-entry.js` dynamically loads the Three.js engine. `adventure/video.js` uses native media events; `study.js` and the backend validate learning transitions. The existing source book already distinguishes the chronicle, oral tradition and educational interpretation. NPCs use articulated geometry; player models currently also use historical clothing and need replacement.

Change plan: additive chapter/event metadata and stable legacy aliases; timeline and grouped event UI; original generated chapter covers; two original skinned glTF player models, matching runtime animation, rotating selection preview and account-scoped character preference. Reuse existing world collision, desktop/touch input, video playback, notebook and assessment. No geometry or pixels copied from the document concepts.

Read-only source of truth for completion: journal/event_progress, not category play count. Broad historical events spanning multiple periods retain one canonical ID and an overlap note. Undated folktales belong to a culture collection outside dated history. Empty periods remain explorable catalogs explicitly marked as developing.

Deployment: preserve the live Pages adapter, video library and configured backend. Update built assets in a worktree of `gh-pages` with an ordinary fast-forward commit, without force pushes or branch deletion. Save source on the feature branch. Rollback is the preceding Pages commit; account/guest data live in their existing storage and are not rewritten by deployment.
