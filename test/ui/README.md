# Journey and legend map redesign

Changes are scoped to journey selection and the myth map. The existing 33 event IDs, names, order, story content, dates, three explicit event locks, category development gates, XP APIs and play consumption rules are retained. The map uses a single native scrolling viewport and a continuous SVG path. The four display states are derived from event locks and the user's real journal, never from the category play counter. Event previews do not spend resources or create journal activity.

`GET /api/profile` now includes an additive, read-only `event_progress` projection of the full journal. The normal journal preview remains at 60 entries. The Apps Script profile returns the same field. There are no database migrations or new progress storage keys. Deploy the updated backend alongside the frontend for complete historical progress; older backends fall back to known journal entries without guessing missing completions.

## Local checks

Use Python 3 and Node.js. Browser tests need Playwright and a Chromium installation. You can use an existing installation through `TEMPORAL_PLAYWRIGHT` (module path) and `TEMPORAL_CHROMIUM` (browser executable). All browser tests run isolated local fixture servers and synthetic profiles, with no access to production accounts or databases.

```sh
node test/ui/journey-smoke.cjs
node test/ui/landing-smoke.cjs
node test/ui/guest-smoke.cjs
node test/ui/brand-music-smoke.cjs
node test/ui/pages-smoke.cjs
node test/ui/gas-progress.cjs
python test/ui/profile_projection_test.py
python -m py_compile main.py auth.py database.py schemas.py
```

- Desktop 1440×900: three cards, all 33 map events, unique art, no label overlap.
- Tablet 820×1180: two columns, then one centered card.
- Phone 390×844 and 844×390: readable map nodes, visible arrows, native touch swiping, current-event positioning and landscape readability.
- Actual event completion IDs, out-of-order completion, replay counts, all complete, explicit locks and no-progress profiles.
- Preview without writes, start/replay, exhausted and unlimited plays, journal and upgrade navigation.
- Mouse dragging, keyboard Home/End and arrows, reduced motion and saved light-effects preference.
- GitHub Pages project subpath, separate API origin, deep links, refresh and browser history.
- Backend projection executed with an isolated query double, including completion older than the 60-entry preview and a later replay. Python dependencies for a live FastAPI integration run are not installed in this workspace; no real backend integration is claimed by these tests.

Screenshots are written to the ignored `_shots_journey/` directory. Asset files and generation prompts are documented in [ASSETS.md](../../static/assets/images/legends/ASSETS.md).

The landing regression checks centered content and visible start/introduction buttons at eight desktop, tablet, phone and landscape sizes, with normal and reduced motion. It also checks start navigation and scrolling on a very short viewport. Its screenshots are saved in `_shots_landing/`.

Guest play keeps a separate browser profile (`temporal_guest_profile_v1`) and active marker. It never creates a server account, bearer token, or leaderboard entry. XP, plays, journal and event completion stay on this browser; clearing site data removes them. Signing out preserves the guest profile for the next **Chơi ngay** session. Account login and registration use their existing APIs and do not merge guest progress.

The guest smoke test checks entry, phone/landscape layout, gameplay, reload persistence, map completion, journal, logout/resume and existing account login/registration. Screenshots go to `_shots_guest/`. To additionally test the existing GitHub Pages Google Apps Script adapter, set `TEMPORAL_PAGES_ADAPTER` to its local `static-pages.js` path. All Apps Script requests are intercepted with fixtures. The deployed adapter's delayed `checkAuth` callback must delegate to `temporalGuest.checkAuth()` when guest mode is active, as do the main app and API layer.

The brand/music smoke test uses the supplied MP3 itself and checks real decoding/playback, 12% volume, looping, on/off preference across reloads, video pause/resume, responsive controls, the shared logo and absence of a duplicated navigation logo. Screenshots go to `_shots_brand_music/`.

## GitHub Pages

This is a build of the existing frontend, not a new application:

```sh
node scripts/build-pages.cjs
```

Publish the contents of `dist/` as your GitHub Pages artifact. The entry is `dist/index.html`. Assets use relative paths; navigation uses `#/catselect`, `#/map/myth` and `#/event/<id>` so refresh works under a project subpath. Normal FastAPI serving keeps the existing path routes.

Before building, set `window.TEMPORAL_API_BASE` in `static/runtime-config.js` to the URL of the **existing FastAPI backend**. Include the Pages origin, such as `https://<account>.github.io`, in that backend's existing `ALLOWED_ORIGINS` configuration. The origin has no project path. HTTPS is required when serving the frontend over HTTPS. No secrets belong in runtime-config.js. GitHub Pages does not run Python; the frontend continues to use the existing backend for login, profile, XP, quiz and journal. This build does not create offline accounts or migrate account data. Existing Google Apps Script deployments retain their transport and need the updated `Code.gs` profile projection if used.
