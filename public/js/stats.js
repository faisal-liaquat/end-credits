/*
 * All the numbers. Takes a library, a year and film details, and returns one
 * plain object. No page code in here, so it can be tested on its own.
 */
(function (root) {
  "use strict";

  const EC = (root.EC = root.EC || {});

  const DAY_MS = 86400000;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const MIN_VOTES = 50;

  const dayNumber = (date) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
  const dayToDate = (day) => new Date(day * DAY_MS).toISOString().slice(0, 10);
  const weekdayIndex = (date) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  const sum = (list) => list.reduce((total, value) => total + value, 0);
  const mean = (list) => (list.length ? sum(list) / list.length : null);
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  function median(list) {
    if (!list.length) return null;
    const sorted = [...list].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  /** Best first: rating, then liked, then times watched, then most recent. */
  function byFavourite(a, b) {
    return (
      (b.rating || 0) - (a.rating || 0) ||
      Number(b.liked) - Number(a.liked) ||
      b.count - a.count ||
      (b.lastDate > a.lastDate ? 1 : b.lastDate < a.lastDate ? -1 : 0)
    );
  }

  function selectEntries(library, year, includeMarked) {
    const inYear = (entry) => entry.date.startsWith(`${year}-`);
    const chosen = library.entries.filter(inYear);
    if (includeMarked) chosen.push(...library.marked.filter(inYear));
    return chosen
      .map((entry, index) => ({ entry, index }))
      .sort((a, b) => (a.entry.date < b.entry.date ? -1 : a.entry.date > b.entry.date ? 1 : a.index - b.index))
      .map(({ entry }) => entry);
  }

  /** One record per film, with all of its entries for the year. */
  function groupFilms(entries, details) {
    const films = new Map();
    for (const entry of entries) {
      let film = films.get(entry.key);
      if (!film) {
        film = {
          key: entry.key,
          title: entry.title,
          year: entry.year,
          link: entry.link,
          tmdb: entry.tmdb,
          rating: null,
          liked: false,
          count: 0,
          entries: [],
          firstDate: entry.date,
          lastDate: entry.date,
          meta: (details && details.get(entry.key)) || null,
        };
        films.set(entry.key, film);
      }
      film.count++;
      film.entries.push(entry);
      film.lastDate = entry.date;
      film.liked = film.liked || entry.liked;
      if (entry.rating) film.rating = entry.rating;
    }
    return films;
  }

  /** Count films per name, such as per genre or per director. */
  function rank(films, namesOf) {
    const groups = new Map();
    for (const film of films) {
      const seen = new Set();
      for (const item of namesOf(film)) {
        const name = typeof item === "string" ? item : item.name;
        if (!name || seen.has(name)) continue;
        seen.add(name);
        if (!groups.has(name)) groups.set(name, { name, photo: null, films: [] });
        const group = groups.get(name);
        group.films.push(film);
        if (item.photo) group.photo = item.photo;
      }
    }
    return [...groups.values()]
      .map((group) => {
        group.films.sort(byFavourite);
        return { ...group, count: group.films.length, average: mean(group.films.map((f) => f.rating).filter(Boolean)) };
      })
      .sort((a, b) => b.count - a.count || (b.average || 0) - (a.average || 0) || a.name.localeCompare(b.name));
  }

  function longestStreak(days) {
    let best = { length: 0, start: null, end: null };
    let start = null;
    let previous = null;
    for (const day of days) {
      if (previous === null || day !== previous + 1) start = day;
      const length = day - start + 1;
      if (length > best.length) best = { length, start: dayToDate(start), end: dayToDate(day) };
      previous = day;
    }
    return best;
  }

  function longestGap(days) {
    let best = { length: 0, start: null, end: null };
    for (let i = 1; i < days.length; i++) {
      const length = days[i] - days[i - 1] - 1;
      if (length > best.length) best = { length, start: dayToDate(days[i - 1]), end: dayToDate(days[i]) };
    }
    return best;
  }

  function buildTaste({ year, films, entries, averageRating, ratedCount, weekdays }) {
    const axes = [];
    const dated = films.filter((film) => film.year);
    if (dated.length) {
      const recent = dated.filter((film) => film.year >= year - 2).length / dated.length;
      const middle = Math.round(median(dated.map((film) => film.year)));
      axes.push({ low: "Older films", high: "New releases", value: recent, note: `Half of your films came out in ${middle} or later` });
    }
    if (ratedCount >= 5) {
      axes.push({ low: "Tough ratings", high: "Generous ratings", value: clamp((averageRating - 2) / 2.5, 0, 1), note: `Your average rating is ${averageRating.toFixed(1)} out of 5` });
    }
    const votes = films.map((film) => film.meta && film.meta.votes).filter((count) => count > 0);
    if (votes.length >= 5) {
      const middle = median(votes);
      const value = clamp((Math.log10(middle) - 2) / 2.3, 0, 1);
      const share = Math.round((votes.filter((count) => count >= 5000).length / votes.length) * 100);
      axes.push({ low: "Lesser known", high: "Widely seen", value, note: `${share}% of your films are big, well known titles` });
    }
    const runtimes = films.map((film) => film.meta && film.meta.runtime).filter(Boolean);
    if (runtimes.length >= 5) {
      const average = Math.round(mean(runtimes));
      axes.push({ low: "Short films", high: "Long films", value: clamp((average - 75) / 90, 0, 1), note: `Your average film runs ${average} minutes` });
    }
    if (entries.length >= 5) {
      const weekend = (weekdays[5].value + weekdays[6].value) / 2;
      const midweek = sum(weekdays.slice(0, 5).map((day) => day.value)) / 5;
      const share = Math.round(((weekdays[5].value + weekdays[6].value) / entries.length) * 100);
      axes.push({ low: "Weekdays", high: "Weekends", value: weekend / (weekend + midweek), note: `${share}% of your films were on a Saturday or Sunday` });
    }
    return axes;
  }

  /**
   * @param {object} library from EC.buildLibrary
   * @param {number} year
   * @param {{ includeMarked?: boolean, details?: Map<string, object>, today?: string }} options
   */
  function computeStats(library, year, options = {}) {
    const { includeMarked = false, details = null, today = new Date().toISOString().slice(0, 10) } = options;
    const entries = selectEntries(library, year, includeMarked);
    const filmMap = groupFilms(entries, details);
    const films = [...filmMap.values()];
    const filmsOf = (list) => [...new Set(list.map((entry) => filmMap.get(entry.key)))];

    // Dates
    const months = MONTHS.map((label) => ({ label, short: label.slice(0, 3), entries: [] }));
    const weekdays = WEEKDAYS.map((label) => ({ label, short: label.slice(0, 3), entries: [] }));
    const byDay = new Map();
    for (const entry of entries) {
      months[Number(entry.date.slice(5, 7)) - 1].entries.push(entry);
      weekdays[weekdayIndex(entry.date)].entries.push(entry);
      if (!byDay.has(entry.date)) byDay.set(entry.date, []);
      byDay.get(entry.date).push(entry);
    }
    for (const group of [...months, ...weekdays]) {
      group.value = group.entries.length;
      group.films = filmsOf(group.entries);
      delete group.entries;
    }
    const topOf = (list) => list.reduce((best, item) => (item.value > best.value ? item : best), list[0]);
    const days = [...byDay.keys()].sort().map(dayNumber);
    const busiest = [...byDay.entries()].reduce((best, [date, list]) => (list.length > best.count ? { date, count: list.length, films: filmsOf(list) } : best), { date: null, count: 0, films: [] });

    const firstDay = dayNumber(`${year}-01-01`);
    const lastDay = dayNumber(`${year}-12-31`);
    const endDay = clamp(dayNumber(today), firstDay, lastDay);
    const lastEntryDay = days.length ? days[days.length - 1] : firstDay;
    const daysSoFar = Math.max(endDay, lastEntryDay) - firstDay + 1;

    // Ratings
    const ratedFilms = films.filter((film) => film.rating);
    const ratingBars = Array.from({ length: 10 }, (_, index) => {
      const rating = (index + 1) / 2;
      const group = ratedFilms.filter((film) => film.rating === rating).sort(byFavourite);
      return { label: `${rating} out of 5`, short: String(rating), rating, value: group.length, films: group };
    });
    const averageRating = mean(ratedFilms.map((film) => film.rating));

    // Runtime
    const minutesOf = (entry) => {
      const meta = filmMap.get(entry.key).meta;
      return (meta && meta.runtime) || 0;
    };
    const timed = films.filter((film) => film.meta && film.meta.runtime).sort((a, b) => b.meta.runtime - a.meta.runtime);
    const minutes = sum(entries.map(minutesOf));

    // Release years
    const dated = films.filter((film) => film.year).sort((a, b) => a.year - b.year || byFavourite(a, b));
    const decadeMap = new Map();
    for (const film of dated) {
      const decade = Math.floor(film.year / 10) * 10;
      if (!decadeMap.has(decade)) decadeMap.set(decade, []);
      decadeMap.get(decade).push(film);
    }
    const decades = [];
    if (dated.length) {
      const firstDecade = Math.floor(dated[0].year / 10) * 10;
      const lastDecade = Math.floor(dated[dated.length - 1].year / 10) * 10;
      for (let decade = firstDecade; decade <= lastDecade; decade += 10) {
        const group = (decadeMap.get(decade) || []).sort(byFavourite);
        decades.push({ label: `${decade}s`, short: String(decade), suffix: "s", value: group.length, films: group });
      }
    }

    // People, places and genres
    const withDetails = films.filter((film) => film.meta);
    const genres = rank(withDetails, (film) => film.meta.genres);
    const directors = rank(withDetails, (film) => film.meta.directors);
    const cast = rank(withDetails, (film) => film.meta.cast);
    const countries = rank(withDetails, (film) => film.meta.countries);
    const languages = rank(withDetails, (film) => (film.meta.language ? [film.meta.language] : []));

    // Your rating next to the public average
    const compared = ratedFilms
      .filter((film) => film.meta && film.meta.votes >= MIN_VOTES && film.meta.score > 0)
      .map((film) => ({ film, yours: film.rating, theirs: film.meta.score / 2, gap: film.rating - film.meta.score / 2 }));
    const higher = compared.filter((item) => item.gap >= 0.5).sort((a, b) => b.gap - a.gap || byFavourite(a.film, b.film));
    const lower = compared.filter((item) => item.gap <= -0.5).sort((a, b) => a.gap - b.gap || byFavourite(a.film, b.film));
    const known = withDetails.filter((film) => film.meta.votes > 0).sort((a, b) => a.meta.votes - b.meta.votes);

    // Reviews and tags
    const reviews = entries
      .filter((entry) => entry.review)
      .map((entry) => ({ film: filmMap.get(entry.key), entry, words: entry.review.split(/\s+/).filter(Boolean).length }))
      .sort((a, b) => b.words - a.words);
    const tagMap = new Map();
    for (const entry of entries) {
      for (const tag of new Set(entry.tags)) {
        if (!tagMap.has(tag)) tagMap.set(tag, []);
        tagMap.get(tag).push(entry);
      }
    }
    const tags = [...tagMap.entries()]
      .map(([name, list]) => ({ name, count: list.length, films: filmsOf(list) }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    const previousTotal = selectEntries(library, year - 1, includeMarked).length;
    const favourites = [...films].sort(byFavourite);

    return {
      year,
      source: library.source,
      name: library.name,
      inProgress: Number(today.slice(0, 4)) === year && today.slice(5) < "12-31",
      entries,
      films,
      filmOf: (entry) => filmMap.get(entry.key),
      total: entries.length,
      unique: films.length,
      rewatchCount: entries.filter((entry) => entry.rewatch).length,
      likedCount: films.filter((film) => film.liked).length,
      previousTotal,
      perWeek: entries.length / Math.max(1, daysSoFar / 7),
      first: entries[0] || null,
      last: entries[entries.length - 1] || null,
      months,
      topMonth: topOf(months),
      weekdays,
      topWeekday: topOf(weekdays),
      byDay,
      activeDays: days.length,
      busiest,
      streak: longestStreak(days),
      gap: longestGap(days),
      ratedCount: ratedFilms.length,
      averageRating,
      ratingBars,
      topRating: topOf(ratingBars),
      fiveStar: ratedFilms.filter((film) => film.rating === 5).length,
      favourites,
      lowest: [...ratedFilms].sort((a, b) => a.rating - b.rating || byFavourite(a, b)),
      minutes,
      timedCount: timed.length,
      longest: timed[0] || null,
      shortest: timed[timed.length - 1] || null,
      averageRuntime: mean(timed.map((film) => film.meta.runtime)),
      oldest: dated[0] || null,
      newest: dated[dated.length - 1] || null,
      releasedThisYear: films.filter((film) => film.year === year).length,
      decades,
      topDecade: decades.length ? topOf(decades) : null,
      genres,
      directors,
      cast,
      countries,
      languages,
      higher,
      lower,
      leastKnown: known[0] || null,
      mostKnown: known[known.length - 1] || null,
      mostWatched: films.filter((film) => film.count > 1).sort((a, b) => b.count - a.count || byFavourite(a, b)),
      rewatched: filmsOf(entries.filter((entry) => entry.rewatch)).sort((a, b) => b.count - a.count || byFavourite(a, b)),
      reviews,
      reviewWords: sum(reviews.map((review) => review.words)),
      tags,
      watchlistAdded: library.watchlist.filter((date) => date.startsWith(`${year}-`)).length,
      watchlistTotal: library.watchlist.length,
      detailCount: withDetails.length,
      taste: buildTaste({ year, films, entries, averageRating, ratedCount: ratedFilms.length, weekdays }),
    };
  }

  Object.assign(EC, { MONTHS, WEEKDAYS, computeStats, byFavourite, weekdayIndex });
})(globalThis);
