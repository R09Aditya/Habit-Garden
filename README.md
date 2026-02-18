# Habit Garden (Frontend-Only)

A calm, frontend-only habit garden where each habit is a plant. Tap a plant once per day to help it grow. No penalties, no streak pressure.

## Run It

- Open `index.html` in a modern browser.
- Optional (recommended if your browser blocks `file://` scripts): run a tiny static server from this folder.
  - If you have Python: `python -m http.server 5173`
  - Then open `http://localhost:5173`

## How It Works

- Add a habit with a name and plant type.
- Care (grow) a plant by tapping the plant area.
  - Each plant can grow once per calendar day.
  - If you skip days, nothing decays (no penalty).
- Habit Journal
  - Open a plant journal to edit its name, plant type, and a short reflection note.
  - Each successful care action adds a Care Log entry (no dates shown).
  - You can clear a habit's log from the journal.

## Garden Controls

- Search by habit name or reflection note.
- Filter by plant type.
- Shuffle randomizes the garden layout.
- Drag and drop reorders plants manually.
  - Reordering is enabled only when search is empty and filter is set to "All plants".

## Gentle Messages (Rare)

On some app opens (roughly every 3-4 opens), a gentle observation may appear:

- "Some plants grow quietly."
- "This garden doesn't rush."
- "Returning is enough."

These are never tied to performance.

## Seasonal Themes + Offline Weather (No APIs)

The garden subtly changes without user action:

- Daypart: morning feels brighter; evening feels warmer.
- Season palette (by month) and offline weather overlays:
  - July-Aug: light rain animation
  - Nov-Feb: mist overlay

No external weather services are used.

## Snapshot (Export PNG)

Use Snapshot PNG to download an image of the current garden.

- Implemented via `html2canvas` (loaded from a CDN in `index.html`).
- If you are offline, snapshot may not work unless the script is already cached.

## Backup / Restore (Local JSON)

- Backup JSON downloads a `.json` file of your garden.
- Restore JSON imports a previously exported backup.

The importer accepts either:

- `{ "habits": [...] }` (the app's export format), or
- `[...]` (a raw array of habit objects)

## Data Storage (localStorage)

All data is stored in your browser under:

- `habitGarden:habits` - array of habit objects
- `habitGarden:meta` - small metadata (open count, next gentle message open, last saved day, etc.)

Each habit looks like:

```json
{
  "id": "habit-...",
  "name": "Morning reading",
  "type": "bloom",
  "stage": 0,
  "lastGrowthDay": "YYYY-MM-DD",
  "note": "",
  "pinned": false,
  "logs": [
    { "id": "log-...", "dayKey": "YYYY-MM-DD", "text": "...", "createdAt": 0 }
  ]
}
```

## Project Files

- `index.html` - layout + controls
- `styles.css` - theme, plant cards, animations, overlays
- `app.js` - state management, localStorage, rendering, interactions

## Troubleshooting

- Habits saved but no plants visible:
  - Hard refresh (`Ctrl+F5`) to clear cached JS/CSS.
  - Open DevTools Console and look for errors (missing elements or script blocked by `file://`).
  - If using `file://` causes issues, run a local server (see "Run It").
