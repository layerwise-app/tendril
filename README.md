<a href="https://layerwise.app"><img src="https://layerwise.app/powered-by.png" alt="Powered by Layerwise" width="174" height="28" /></a>

# Tendril

A habit tracker where every habit is a plant that grows with what you did. A
missed day never wipes out your progress.

It opens straight into the app, works without an account or a connection, and
can be installed on a phone. An optional account keeps the same garden on every
device.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm install` | Installs the packages |
| `pnpm run db:migrate` | Applies the migrations to the local database |
| `pnpm dev` | Starts the app. Inside Layerwise, the preview is already running |
| `pnpm test` | Runs the tests |
| `pnpm lint` | Runs the linter; a warning fails it |
| `pnpm run check-types` | Checks the types |
| `pnpm build` | Checks the types and builds, including the offline worker |
| `pnpm preview` | Serves the build. Use it to try the app offline: the offline worker isn't part of `pnpm dev` |

## Make it yours

Everything that is a choice lives in `src/config/tendril.ts`: the 8 species, the
8 flower colors, the limits, week start, day end, the suggested habits, and the
sample garden.

### Replace a sample habit

1. Open `src/config/tendril.ts` and find `SAMPLE.habits`.
2. Change an entry. `name`, `kind`, `goal`, `unit`, `schedule`, `species`, and
   `color` describe the habit. `keep` is the chance of a day being done, from 0
   to 1; `streak`, `gaps`, and `notes` shape the 120 days.
3. Save. The new habit is in every sample garden loaded from then on: Today,
   Habit, Year, Reflect, exports, and the calendar event.

A garden that is already loaded keeps its habits. Press Undo, or use Settings →
Erase the garden here, and load the sample again. The vine on `/about` is drawn
from the 4th entry.

### Other changes

- **Name, description, and share image:** `src/lib/site.ts` and
  `public/og-image.jpg`. The name is also in `src/components/brand.tsx`, the
  page titles in `src/routes/`, and `public/site.webmanifest`.
- **Colors, type, and radii:** `src/styles/design-system.css`. The plants' inks
  are in `src/garden/palette.ts`, because a canvas can't read CSS variables
  while it draws.
- **How plants look:** `src/garden/draw.ts` has 1 function per leaf and bloom
  shape. `src/garden/grow.ts` decides what a week of history grows into.
- **Where plants stand:** `src/garden/bed-plan.ts`. If you add a species or
  redraw one, update how far it reaches there; `pnpm test` says when a plant no
  longer fits.
- **Logo:** `public/logo.svg` is the source. Every icon in `public/` is made
  from it.

## Where things are

| Path | What's there |
| --- | --- |
| `src/core/` | Dates, streaks, strength, merging, import, export, and calendar events. No browser or server code, so all of it is tested |
| `src/garden/` | The plants and vines, as functions from a history to a drawing |
| `src/app/` | The store, IndexedDB, sync, sound, and pictures in the browser |
| `src/server/`, `src/routes/api/` | Sync and account deletion on the server |
| `src/components/`, `src/routes/` | The screens |
| `src/sw.js` | The offline worker; the build fills in its list of files |
| `src/db/schema.ts`, `drizzle/` | Tables and generated migrations |
| `tests/` | The tests |

## How it works

**Plants.** Weeks are counted from the first completed day. Each week is 1 leaf,
each completed day is 1 part of it, the space below a leaf shows how full the
week was, and every second steady week opens a flower. The only inputs are the
history and the species, so the same history always draws the same plant.

**Strength.** A number from 0 to 100. Each scheduled day moves it a fixed share
of the way toward 100 or 0; for a daily habit, 14 days cover half the distance.
Days off, skips, and breaks don't move it.

**Days.** A check belongs to a calendar day such as `2026-05-14`, never to a
moment, so travel and clock changes can't move it.

**Sync.** Every change is a small operation: a key, a field, a value, a time,
and an id. For each field the latest edit wins, on the device and on the server,
so the order of arrival doesn't matter and sending 1 twice is safe. The server
reads the account from the session on every request. Details of a deleted habit
are erased after 30 days.

**Without an account,** no habit data is sent anywhere. The hosting service may
count page visits.

**Email.** The app sends 3 emails, all with a 6-digit code: sign-in, email
confirmation, and password reset. In the local preview they land in Email →
Local. There are no notifications, reminder emails, or scheduled tasks.

## Fonts

Self-hosted through Fontsource. Both use the SIL Open Font License 1.1; the
texts are in `licenses/`.

- [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk), for
  everything except plant names
- [Newsreader](https://github.com/productiontype/Newsreader) italic, for plant
  names

## Photos

Both are cropped and color-graded to match, and saved as WebP in
`public/photos/`.

| File | Source | Author | License |
| --- | --- | --- | --- |
| `tendril-wire` | [Passiflora edulis (Passion fruit) tendril](https://commons.wikimedia.org/wiki/File:Passiflora_edulis_(Passion_fruit)_tendril.jpg) | Obsidian Soul | CC0 1.0 |
| `coil-flower` | [Passiflore - Parc floral](https://commons.wikimedia.org/wiki/File:Passiflore_-_Parc_floral.JPG) | Dinkum | CC0 1.0 |

The plants, vines, logo, share image, and the 2 check sounds are original and
made in code.
