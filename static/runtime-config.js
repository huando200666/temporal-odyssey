// On GitHub Pages, point this at the EXISTING FastAPI backend (no trailing /).
// Leave empty when FastAPI serves the frontend itself. Never put secrets here.
window.TEMPORAL_API_BASE = window.TEMPORAL_API_BASE || '';

// Disable the optional mode without touching the original story or its videos.
window.TEMPORAL_ADVENTURE = window.TEMPORAL_ADVENTURE !== false;

// Set true only after publishing the matching chapter handler to Apps Script.
window.TEMPORAL_SHEETS_CHAPTER = window.TEMPORAL_SHEETS_CHAPTER === true;
