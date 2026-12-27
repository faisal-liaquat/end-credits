/*
 * Turns a Letterboxd export (zip, folder or loose CSV files) or a public feed
 * into one simple "library" object that the rest of the site uses.
 */
(function (root) {
  "use strict";

  const EC = (root.EC = root.EC || {});

  const KNOWN_FILES = ["diary", "watched", "ratings", "reviews", "watchlist", "profile", "films"];

  class UserError extends Error {}
  EC.UserError = UserError;

  /** Parse CSV text into objects keyed by the header row. Handles quotes and line breaks in quotes. */
  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

    for (let i = 0; i < source.length; i++) {
      const char = source[i];
      if (quoted) {
        if (char !== '"') field += char;
        else if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else if (char === '"') quoted = true;
      else if (char === ",") {
        row.push(field);
        field = "";
      } else if (char === "\n" || char === "\r") {
        if (char === "\r" && source[i + 1] === "\n") i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else field += char;
    }
    if (field !== "" || row.length) {
      row.push(field);
      rows.push(row);
    }
    if (!rows.length) return [];

    const header = rows[0].map((name) => name.trim());
    return rows
      .slice(1)
      .filter((cells) => cells.some((cell) => cell.trim() !== ""))
      .map((cells) => {
        const record = {};
        header.forEach((name, index) => {
          record[name] = (cells[index] || "").trim();
        });
        return record;
      });
  }

  function filmKey(title, year) {
    return `${String(title).normalize("NFC").trim().toLowerCase()}|${year || ""}`;
  }

  /** Keep only real calendar dates in YYYY-MM-DD form. */
  function cleanDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || "");
    if (!match) return "";
    const date = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
    return date.toISOString().slice(0, 10) === match[0] ? match[0] : "";
  }

  function cleanRating(value) {
    const number = Number.parseFloat(value);
    return number >= 0.5 && number <= 5 ? Math.round(number * 2) / 2 : null;
  }

  function cleanYear(value) {
    const number = Number.parseInt(value, 10);
    return number > 1870 && number < 2200 ? number : null;
  }

  function plainText(html) {
    return String(html || "")
      .replace(/<br\s*\/?>|<\/p>/gi, "\n")
      .replace(/<[a-z/][^>]*>/gi, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;|&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function safeLink(value) {
    return /^https:\/\/(boxd\.it|letterboxd\.com)\//.test(value || "") ? value : "";
  }

  /**
   * Work out which export file a path is. Returns "" for files we do not use.
   * The export also holds "deleted" and "orphaned" folders with the same file
   * names. Those must be ignored or removed entries would be counted.
   */
  function fileRole(path) {
    const parts = path.replace(/\\/g, "/").toLowerCase().split("/").filter(Boolean);
    const name = parts.pop() || "";
    if (name.startsWith("._") || !name.endsWith(".csv")) return "";
    if (parts.some((part) => ["deleted", "orphaned", "lists", "__macosx"].includes(part))) return "";
    const base = name.slice(0, -4).replace(/\s*\(\d+\)$/, "").replace(/[ _-]\d$/, "");
    if (!KNOWN_FILES.includes(base)) return "";
    const parent = parts[parts.length - 1];
    if (parent === "likes") return base === "films" ? "likes" : "";
    return base === "films" ? "likes" : base;
  }

  /** Read whatever the person picked or dropped into { role: csvText }. */
  async function readPickedFiles(picked) {
    const roles = {};
    const add = (path, text) => {
      const role = fileRole(path);
      if (role && !roles[role]) roles[role] = text;
    };

    for (const { path, file } of picked) {
      const isZip = /\.zip$/i.test(file.name) || /zip/.test(file.type);
      if (isZip) {
        let files;
        try {
          files = EC.readZip(await file.arrayBuffer(), (name) => fileRole(name) !== "");
        } catch (error) {
          throw new UserError(`${error.message} Try downloading your Letterboxd export again.`);
        }
        for (const [name, text] of files) add(name, text);
      } else if (fileRole(path)) {
        add(path, await file.text());
      }
    }
    return roles;
  }

  function buildLibrary(roles) {
    if (!roles.diary && !roles.watched) {
      throw new UserError("We could not find your diary in that file. Choose the zip file that Letterboxd gives you when you export your data.");
    }
    const table = (role) => (roles[role] ? parseCsv(roles[role]) : []);

    const ratings = new Map();
    for (const row of table("ratings")) {
      const rating = cleanRating(row.Rating);
      if (row.Name && rating) ratings.set(filmKey(row.Name, cleanYear(row.Year)), rating);
    }

    const likes = new Set(table("likes").filter((row) => row.Name).map((row) => filmKey(row.Name, cleanYear(row.Year))));

    const reviews = new Map();
    for (const row of table("reviews")) {
      const date = cleanDate(row["Watched Date"]) || cleanDate(row.Date);
      const review = plainText(row.Review);
      if (row.Name && review) reviews.set(`${filmKey(row.Name, cleanYear(row.Year))}|${date}`, review);
    }
    // Hand each review out once, so two entries on one day do not share it.
    const takeReview = (key, date) => {
      const id = `${key}|${date}`;
      const review = reviews.get(id) || "";
      reviews.delete(id);
      return review;
    };

    const entries = [];
    const inDiary = new Set();
    for (const row of table("diary")) {
      const date = cleanDate(row["Watched Date"]) || cleanDate(row.Date);
      if (!row.Name || !date) continue;
      const year = cleanYear(row.Year);
      const key = filmKey(row.Name, year);
      inDiary.add(key);
      entries.push({
        key,
        title: row.Name,
        year,
        date,
        rating: cleanRating(row.Rating) || ratings.get(key) || null,
        rewatch: /^(yes|true)$/i.test(row.Rewatch || ""),
        liked: likes.has(key),
        tags: (row.Tags || "").split(",").map((tag) => tag.trim()).filter(Boolean),
        review: takeReview(key, date),
        link: safeLink(row["Letterboxd URI"]),
        tmdb: null,
      });
    }

    // Films marked as watched that never got a diary date.
    const marked = [];
    for (const row of table("watched")) {
      const date = cleanDate(row.Date);
      if (!row.Name || !date) continue;
      const year = cleanYear(row.Year);
      const key = filmKey(row.Name, year);
      if (inDiary.has(key)) continue;
      marked.push({
        key,
        title: row.Name,
        year,
        date,
        rating: ratings.get(key) || null,
        rewatch: false,
        liked: likes.has(key),
        tags: [],
        review: takeReview(key, date),
        link: safeLink(row["Letterboxd URI"]),
        tmdb: null,
      });
    }

    const watchlist = table("watchlist")
      .map((row) => cleanDate(row.Date))
      .filter(Boolean);

    const profile = table("profile")[0] || {};
    const library = {
      source: "export",
      name: profile["Given Name"] || profile.Username || "",
      entries,
      marked,
      watchlist,
      details: null,
    };
    if (!entries.length && !marked.length) {
      throw new UserError("Your export opened, but it has no watched films in it yet. Log a film on Letterboxd, then export again.");
    }
    return library;
  }

  /** Build a library from the public RSS feed. It only holds recent entries. */
  function libraryFromFeed(xml, username) {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (doc.querySelector("parsererror")) throw new UserError("Letterboxd sent something we could not read. Try again later, or use your export file.");
    const read = (item, name) => {
      const node = item.getElementsByTagName(name)[0];
      return node ? node.textContent.trim() : "";
    };
    const entries = [];
    for (const item of doc.getElementsByTagName("item")) {
      const title = read(item, "letterboxd:filmTitle");
      const date = cleanDate(read(item, "letterboxd:watchedDate"));
      if (!title || !date) continue;
      const year = cleanYear(read(item, "letterboxd:filmYear"));
      const tmdb = Number.parseInt(read(item, "tmdb:movieId"), 10);
      const isReview = read(item, "guid").includes("-review-");
      const body = plainText(read(item, "description")).replace(/^\s*This review may contain spoilers\.\s*/i, "");
      entries.push({
        key: filmKey(title, year),
        title,
        year,
        date,
        rating: cleanRating(read(item, "letterboxd:memberRating")),
        rewatch: /^yes$/i.test(read(item, "letterboxd:rewatch")),
        liked: /^yes$/i.test(read(item, "letterboxd:memberLike")),
        tags: [],
        review: isReview ? body : "",
        link: safeLink(read(item, "link")),
        tmdb: tmdb > 0 ? tmdb : null,
      });
    }
    if (!entries.length) {
      throw new UserError(`We found ${username}, but there are no public diary entries to show. Use the export file instead.`);
    }
    return {
      source: "feed",
      name: read(doc, "dc:creator") || username,
      entries,
      marked: [],
      watchlist: [],
      details: null,
    };
  }

  /** Years with data, newest first. */
  function listYears(library) {
    const years = new Map();
    const bump = (date, field) => {
      const year = Number(date.slice(0, 4));
      if (!years.has(year)) years.set(year, { year, diary: 0, marked: 0 });
      years.get(year)[field]++;
    };
    library.entries.forEach((entry) => bump(entry.date, "diary"));
    library.marked.forEach((entry) => bump(entry.date, "marked"));
    return [...years.values()].sort((a, b) => b.year - a.year);
  }

  Object.assign(EC, { parseCsv, filmKey, cleanDate, plainText, fileRole, readPickedFiles, buildLibrary, libraryFromFeed, listYears });
})(globalThis);
