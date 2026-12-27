import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateRawSync } from "node:zlib";
import { EC } from "./load.mjs";

/** Build a small zip in memory. */
function makeZip(files, { method = 8, level = 6 } = {}) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = Buffer.from(path);
    const data = Buffer.from(text);
    const packed = method === 8 ? deflateRawSync(data, { level }) : data;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, packed);
    centrals.push(central, name);
    offset += 30 + name.length + packed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, directory, end])).buffer;
}

const DIARY = 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n';

test("zip: reads packed and stored files", () => {
  const long = Array.from({ length: 5000 }, (_, i) => `row ${i % 97}, value ${(i * 7919) % 1000}`).join("\n");
  for (const options of [{}, { level: 1 }, { level: 9 }, { level: 0 }, { method: 0 }]) {
    const files = EC.readZip(makeZip({ "a.csv": long, "é.csv": "x", "empty.csv": "" }, options), () => true);
    assert.equal(files.get("a.csv"), long);
    assert.equal(files.get("é.csv"), "x");
    assert.equal(files.get("empty.csv"), "");
  }
});

test("zip: refuses files that are not zips or are cut short", () => {
  assert.throws(() => EC.readZip(new TextEncoder().encode("hello, this is not a zip file at all").buffer, () => true));
  assert.throws(() => EC.readZip(new ArrayBuffer(0), () => true));
  const whole = makeZip({ "a.csv": "some text ".repeat(500) });
  const damaged = new Uint8Array(whole.slice(0));
  damaged.fill(255, 40, 60);
  assert.throws(() => EC.readZip(damaged.buffer, () => true));
});

test("csv: quotes, commas and line breaks inside a field", () => {
  const rows = EC.parseCsv('\ufeffName,Review\r\n"Paris, Texas","He said ""hi""\nand left"\r\nM,\r\n');
  assert.deepEqual(rows, [
    { Name: "Paris, Texas", Review: 'He said "hi"\nand left' },
    { Name: "M", Review: "" },
  ]);
  assert.deepEqual(EC.parseCsv(""), []);
});

test("files: picks the right ones and skips deleted, orphaned and list files", () => {
  assert.equal(EC.fileRole("diary.csv"), "diary");
  assert.equal(EC.fileRole("letterboxd-me-2026/diary.csv"), "diary");
  assert.equal(EC.fileRole("diary (1).csv"), "diary");
  assert.equal(EC.fileRole("likes/films.csv"), "likes");
  assert.equal(EC.fileRole("films.csv"), "likes");
  assert.equal(EC.fileRole("deleted/diary.csv"), "");
  assert.equal(EC.fileRole("orphaned/reviews.csv"), "");
  assert.equal(EC.fileRole("lists/watched.csv"), "");
  assert.equal(EC.fileRole("likes/reviews.csv"), "");
  assert.equal(EC.fileRole("__MACOSX/._diary.csv"), "");
  assert.equal(EC.fileRole("notes.txt"), "");
});

test("library: joins diary, ratings, likes, reviews and watched films", () => {
  const library = EC.buildLibrary({
    diary: `${DIARY}2026-01-02,Heat,1995,https://boxd.it/a,4.5,,"cinema, 35mm",2026-01-01\n2026-02-02,Heat,1995,https://boxd.it/b,,Yes,,2026-02-01\n2026-03-01,Bad Date,2000,javascript:alert(1),3,,,2026-02-31\n`,
    ratings: "Date,Name,Year,Letterboxd URI,Rating\n2026-01-02,Heat,1995,u,4\n2026-01-02,Alien,1979,u,5\n",
    likes: "Date,Name,Year,Letterboxd URI\n2026-01-02,Heat,1995,u\n",
    reviews: 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Review,Tags,Watched Date\n2026-01-02,Heat,1995,u,4.5,,"<b>Great</b> film",,2026-01-01\n',
    watched: "Date,Name,Year,Letterboxd URI\n2026-01-02,Heat,1995,u\n2026-05-05,Alien,1979,https://boxd.it/c\n",
    profile: "Date Joined,Username,Given Name\n2020-01-01,me,Faisal\n",
  });
  assert.equal(library.name, "Faisal");
  assert.equal(library.entries.length, 3);
  const [first, second, third] = library.entries;
  assert.deepEqual([first.date, first.rating, first.liked, first.review, first.tags], ["2026-01-01", 4.5, true, "Great film", ["cinema", "35mm"]]);
  assert.deepEqual([second.rating, second.rewatch], [4, true]);
  assert.equal(third.date, "2026-03-01", "a date that does not exist falls back to the log date");
  assert.equal(third.link, "", "only Letterboxd links are kept");
  assert.deepEqual(library.marked.map((entry) => [entry.title, entry.rating]), [["Alien", 5]]);
  assert.deepEqual(EC.listYears(library), [{ year: 2026, diary: 3, marked: 1 }]);
});

test("library: explains missing and empty exports", () => {
  assert.throws(() => EC.buildLibrary({ ratings: "Name\nx\n" }), EC.UserError);
  assert.throws(() => EC.buildLibrary({ diary: DIARY }), EC.UserError);
});
