import assert from "node:assert/strict";
import { test } from "node:test";
import { EC } from "./load.mjs";

const entry = (title, year, date, extra = {}) => ({ key: EC.filmKey(title, year), title, year, date, rating: null, rewatch: false, liked: false, tags: [], review: "", link: "", tmdb: null, ...extra });
const library = (entries, extra = {}) => ({ source: "export", name: "", entries, marked: [], watchlist: [], details: null, ...extra });
const meta = (extra = {}) => ({ id: 1, poster: null, runtime: 100, genres: ["Drama"], directors: [{ name: "A", photo: null }], cast: [], countries: ["Japan"], language: "ja", score: 8, votes: 500, ...extra });

test("totals, repeats, months and streaks", () => {
  const stats = EC.computeStats(
    library([
      entry("One", 2020, "2026-01-31", { rating: 4 }),
      entry("Two", 1954, "2026-02-01", { rating: 5, liked: true }),
      entry("One", 2020, "2026-02-02", { rating: 4.5, rewatch: true }),
      entry("Three", 2026, "2026-06-10"),
      entry("Old", 1999, "2025-12-31"),
      entry("Next", 1999, "2027-01-01"),
    ]),
    2026,
    { today: "2026-12-31" }
  );
  assert.equal(stats.total, 4);
  assert.equal(stats.unique, 3);
  assert.equal(stats.rewatchCount, 1);
  assert.equal(stats.previousTotal, 1);
  assert.deepEqual(stats.streak, { length: 3, start: "2026-01-31", end: "2026-02-02" });
  assert.equal(stats.gap.length, 127);
  assert.equal(stats.topMonth.label, "February");
  assert.equal(stats.averageRating, 4.75, "the latest rating of a film counts");
  assert.equal(stats.oldest.title, "Two");
  assert.equal(stats.releasedThisYear, 1);
  assert.equal(stats.decades.length, 8, "empty decades in between are kept");
  assert.equal(stats.mostWatched[0].count, 2);
  assert.equal(stats.favourites[0].title, "Two");
  assert.equal(stats.weekdays.reduce((total, day) => total + day.value, 0), 4);
});

test("weekdays start on Monday", () => {
  assert.equal(EC.weekdayIndex("2026-12-28"), 0);
  assert.equal(EC.weekdayIndex("2026-12-27"), 6);
});

test("film details: hours count repeats, people count films", () => {
  const entries = [entry("One", 2020, "2026-01-01", { rating: 5 }), entry("One", 2020, "2026-01-02", { rating: 5 }), entry("Two", 2021, "2026-01-03", { rating: 2 }), entry("No details", 2021, "2026-01-04")];
  const details = new Map([
    [entries[0].key, meta({ runtime: 90 })],
    [entries[2].key, meta({ runtime: 120, score: 9 })],
  ]);
  const stats = EC.computeStats(library(entries), 2026, { details, today: "2026-12-31" });
  assert.equal(stats.minutes, 300);
  assert.equal(stats.directors[0].count, 2);
  assert.equal(stats.longest.title, "Two");
  assert.equal(stats.detailCount, 2);
  assert.deepEqual(stats.higher.map((item) => item.film.title), ["One"]);
  assert.deepEqual(stats.lower.map((item) => item.film.title), ["Two"]);
});

test("a single film with no rating or year does not break anything", () => {
  const stats = EC.computeStats(library([entry("Solo", null, "2026-02-28")]), 2026, { today: "2026-03-01" });
  assert.equal(stats.total, 1);
  assert.equal(stats.averageRating, null);
  assert.equal(stats.oldest, null);
  assert.equal(stats.topDecade, null);
  assert.equal(stats.streak.length, 1);
});

test("films marked as watched are only added on request", () => {
  const data = library([entry("One", 2020, "2026-01-01")], { marked: [entry("Two", 2021, "2026-01-05")] });
  assert.equal(EC.computeStats(data, 2026).total, 1);
  assert.equal(EC.computeStats(data, 2026, { includeMarked: true }).total, 2);
});

test("the sample diary is the same every time", () => {
  const first = EC.sampleLibrary();
  assert.deepEqual(first, EC.sampleLibrary());
  assert.equal(first.entries.length, 101);
  assert.ok(first.entries.every((item) => first.details.has(item.key)));
});
