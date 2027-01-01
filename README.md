# Tracker

A one-tap iPhone tracker for water, caffeine, sugar, saturated fat, alcohol and nicotine,
plus daily check-offs for stretching and supplements.
It is a web app added to the home screen. Entries are saved on the phone first, then in a
Google Sheet through a small Apps Script.

## Run it on a Mac

Needs Node 22 or newer.

```sh
npm install
npm run dev
```

Open the "Local" address in a browser, or the "Network" address on an iPhone on the same
Wi-Fi. Both reload when a file changes. Offline use and the home screen version need HTTPS,
so test those on the hosted page.

```sh
npm test        # tests, including the real Apps Script code against a fake sheet
npm run build   # type check and production build
```

## Connect a Google Sheet

Do this once for real data, and once more with a second sheet for testing. Each web address
(localhost, hosted) remembers its own connection, so test entries never reach the real sheet.

1. Create a spreadsheet at [sheets.new](https://sheets.new).
2. Open **Extensions > Apps Script**, replace the code with [`apps-script/Code.gs`](apps-script/Code.gs) and save.
3. Choose `setup` next to **Run**, run it and allow access. Google warns that the app is not
   verified, because it is your own: **Advanced > Go to (project)**. The log shows the key.
4. **Deploy > New deployment > Web app**, with **Execute as: Me** and **Who has access: Anyone**.
   Copy the web app address, which ends in `/exec`.
5. In the app, tap **Not connected** at the top and paste the address and the key.

After changing `Code.gs`, use **Deploy > Manage deployments > Edit > New version**. That keeps
the address.

## Several at once

The three dots on a card open all presets. Pick how many first, then the preset. Each one
becomes its own row, and **Undo** takes back all of them.

## Daily habits

Stretching and supplements are done once a day or not at all. Tap the circle to mark today,
tap again to take it back. Tap the name for a calendar, where any past day can be changed.
A done day is one row with amount 1. A day without a row was missed. Habits do not count as
logging for the averages.

## Fix a mistake

**Undo** at the bottom reverses the last change. The pencil on a card rewrites today's amount
(it replaces today's entries with one) or opens a single entry. Older entries are in the
tracker's own page.

## Keys

This repository is public. **Never commit the key or the script address.** They belong only in
the script's properties and on the phone. A test fails if either ends up in a file here. If the
key leaks, run `changeKey` in the script editor and enter the new one in the app.

## The sheet

- **Entries:** one row per entry. Water is in ml, caffeine and nicotine in mg, sugar and
  saturated fat in g, alcohol in g of pure alcohol (10 g is one unit). `day` ends at 05:00.
- **Settings:** limits and presets. Edit or add rows there and the app picks them up at the
  next sync. The first preset of a tracker is its one-tap default.

Rules for averages: the 7-day average covers the seven finished days before today. Days
without entries count as zero for caffeine, alcohol and nicotine. For water, sugar and
saturated fat they count as zero only if something else was logged that day.

## Code

| File | What it does |
|---|---|
| `src/trackers.ts` | Trackers, default presets and limits |
| `src/stats.ts`, `src/day.ts` | Totals, averages, zero days, the 05:00 day |
| `src/habits.ts` | Stretching and supplements |
| `src/store.ts`, `src/sync.ts` | Storage on the phone and the queue to the sheet |
| `src/main.ts`, `src/charts.ts` | Screens |
| `apps-script/Code.gs` | The script behind the sheet |
