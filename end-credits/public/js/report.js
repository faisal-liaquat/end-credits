/*
 * The full stats page: every number, chart and film on one scrolling page.
 */
(function (root) {
  "use strict";

  const EC = (root.EC = root.EC || {});
  const { h } = EC;

  const LOG_STEP = 40;

  const section = (theme, title, note, ...content) =>
    h("section", { class: `report-section theme-${theme}` }, h("div", { class: "report-inner" }, h("h2", { class: "headline" }, title), note && h("p", { class: "lead" }, note), content));

  const block = (title, ...content) => h("div", { class: "report-block" }, h("h3", null, title), content);

  function numbers(stats) {
    const hasTime = stats.minutes > 0;
    const items = [
      [EC.formatNumber(stats.total), stats.total === 1 ? "film watched" : "films watched"],
      [EC.formatNumber(stats.unique), "different films"],
      hasTime && [EC.formatNumber(stats.minutes / 60), "hours of film"],
      stats.averageRating && [stats.averageRating.toFixed(2), "average rating"],
      [EC.formatNumber(stats.rewatchCount), stats.rewatchCount === 1 ? "rewatch" : "rewatches"],
      [EC.formatNumber(stats.likedCount), stats.likedCount === 1 ? "film liked" : "films liked"],
      [EC.formatNumber(stats.fiveStar), stats.fiveStar === 1 ? "five star film" : "five star films"],
      [EC.formatNumber(stats.activeDays), stats.activeDays === 1 ? "day with a film" : "days with a film"],
      [EC.formatNumber(stats.streak.length), "day longest streak"],
      stats.gap.length > 1 && [EC.formatNumber(stats.gap.length), "day longest break"],
      [stats.perWeek.toFixed(1), "films a week"],
      hasTime && [EC.formatNumber(stats.averageRuntime), "minutes on average"],
      [EC.formatNumber(stats.releasedThisYear), `released in ${stats.year}`],
      stats.directors.length > 0 && [EC.formatNumber(stats.directors.length), "directors"],
      stats.countries.length > 0 && [EC.formatNumber(stats.countries.length), "countries"],
      stats.languages.length > 0 && [EC.formatNumber(stats.languages.length), "languages"],
      stats.reviews.length > 0 && [EC.formatNumber(stats.reviews.length), stats.reviews.length === 1 ? "review" : "reviews"],
      stats.reviewWords > 0 && [EC.formatNumber(stats.reviewWords), "words written"],
      stats.watchlistAdded > 0 && [EC.formatNumber(stats.watchlistAdded), "added to your watchlist"],
    ].filter((item) => item && item[0] !== "0");
    return h("dl", { class: "numbers" }, items.map(([value, label]) => h("div", null, h("dt", null, label), h("dd", null, value))));
  }

  function records(stats) {
    const items = [
      stats.longest && ["Longest", stats.longest, EC.formatRuntime(stats.longest.meta.runtime)],
      stats.shortest && stats.shortest !== stats.longest && ["Shortest", stats.shortest, EC.formatRuntime(stats.shortest.meta.runtime)],
      stats.oldest && ["Oldest", stats.oldest, stats.oldest.year],
      stats.newest && stats.newest !== stats.oldest && ["Newest", stats.newest, stats.newest.year],
      stats.leastKnown && ["Least known", stats.leastKnown, `${EC.formatNumber(stats.leastKnown.meta.votes)} public votes`],
      stats.mostKnown && stats.mostKnown !== stats.leastKnown && ["Best known", stats.mostKnown, `${EC.formatNumber(stats.mostKnown.meta.votes)} public votes`],
      stats.ratedCount > 1 && ["Highest rated", stats.favourites[0], `${stats.favourites[0].rating} out of 5`],
      stats.ratedCount > 1 && ["Lowest rated", stats.lowest[0], `${stats.lowest[0].rating} out of 5`],
    ].filter(Boolean);
    return h("div", { class: "records" }, items.map(([label, film, value]) => h("div", { class: "mini" }, EC.posterButton(film, stats), h("div", null, h("span", { class: "mini-label" }, label), h("b", null, film.title), h("span", null, value)))));
  }

  function filmLog(stats) {
    const sorters = {
      newest: ["Newest first", (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)],
      oldest: ["Oldest first", (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)],
      rating: ["Highest rated", (a, b) => (b.rating || 0) - (a.rating || 0)],
      low: ["Lowest rated", (a, b) => (a.rating || 9) - (b.rating || 9)],
      title: ["Title", (a, b) => a.title.localeCompare(b.title)],
      released: ["Release year", (a, b) => (a.year || 0) - (b.year || 0)],
    };
    const filters = {
      all: ["All films", () => true],
      rewatch: ["Rewatches", (entry) => entry.rewatch],
      liked: ["Liked", (entry) => entry.liked],
      five: ["Five stars", (entry) => entry.rating === 5],
      review: ["With a review", (entry) => entry.review],
    };
    const select = (label, options) => h("select", { class: "field", "aria-label": label, onchange: () => render(true) }, Object.entries(options).map(([value, [name]]) => h("option", { value }, name)));
    const search = h("input", { type: "search", class: "field", placeholder: "Search your films", "aria-label": "Search your films", oninput: () => render(true) });
    const sort = select("Sort films", sorters);
    const filter = select("Filter films", filters);
    const count = h("p", { class: "log-count", "aria-live": "polite" });
    const list = h("ul", { class: "log" });
    const more = h("button", { type: "button", class: "button button-line", onclick: () => {
      limit += LOG_STEP;
      render(false);
    } }, "Show more");
    let limit = LOG_STEP;

    function render(reset) {
      if (reset) limit = LOG_STEP;
      const term = search.value.trim().toLowerCase();
      const matches = stats.entries
        .filter((entry) => {
          if (!filters[filter.value][1](entry)) return false;
          if (!term) return true;
          const film = stats.filmOf(entry);
          const names = [entry.title, entry.year, ...(film.meta ? [...film.meta.directors.map((item) => item.name), ...film.meta.genres] : [])];
          return names.some((name) => String(name).toLowerCase().includes(term));
        })
        .sort(sorters[sort.value][1]);
      count.textContent = matches.length ? EC.plural(matches.length, "entry", "entries") : "No films match. Try another word or filter.";
      list.replaceChildren(
        ...matches.slice(0, limit).map((entry) => {
          const film = stats.filmOf(entry);
          return h(
            "li",
            null,
            h(
              "button",
              { type: "button", class: "log-row", onclick: () => EC.openFilm(film, stats) },
              EC.poster(film, { size: "w92" }),
              h("span", { class: "log-title" }, h("b", null, entry.title), h("span", null, [entry.year, film.meta && film.meta.directors.map((item) => item.name).join(", ")].filter(Boolean).join(", "))),
              h("span", { class: "log-rating" }, entry.rating && EC.stars(entry.rating)),
              h("span", { class: "log-date" }, EC.formatDate(entry.date), entry.rewatch && h("span", null, "Rewatch"))
            )
          );
        })
      );
      more.hidden = matches.length <= limit;
    }
    render(true);
    return h("div", null, h("div", { class: "log-tools" }, search, sort, filter), count, list, more);
  }

  function createReport(container, stats, actions) {
    const name = stats.source === "sample" ? "Sample data" : stats.name;
    const hasDetails = stats.detailCount > 0;
    const nodes = [
      h(
        "header",
        { class: "report-head theme-black" },
        h(
          "div",
          { class: "report-inner" },
          name && h("p", { class: "report-name" }, name),
          h("h1", { tabindex: "-1" }, `${stats.year} in film`),
          h(
            "div",
            { class: "report-actions" },
            h("button", { type: "button", class: "button button-solid", onclick: actions.onStory }, "Watch the story"),
            h("button", { type: "button", class: "button button-line", onclick: () => container.querySelector("#card").scrollIntoView({ behavior: EC.reducedMotion() ? "auto" : "smooth" }) }, "Share card"),
            h("button", { type: "button", class: "button button-line", onclick: actions.onChange }, stats.source === "export" ? "Change year" : "Use my own data")
          ),
          stats.source === "feed" && h("p", { class: "notice" }, "This only covers your most recent diary entries. For the full year, use your export file."),
          !hasDetails && h("p", { class: "notice" }, "Posters, genres, directors and runtimes could not be loaded, so those parts are hidden."),
          hasDetails && stats.detailCount < stats.unique && h("p", { class: "notice" }, `Details were found for ${stats.detailCount} of ${stats.unique} films. The rest still count in your totals.`),
          numbers(stats)
        )
      ),
      section(
        "pink",
        "When you watched",
        null,
        block("By month", EC.columns(stats.months, stats, { frames: stats.topMonth.value <= 45, selected: stats.months.indexOf(stats.topMonth), describe: (item) => `${EC.plural(item.value, "film")} in ${item.label}` })),
        block("By day of the week", EC.columns(stats.weekdays, stats, { selected: stats.weekdays.indexOf(stats.topWeekday), describe: (item) => `${EC.plural(item.value, "film")} on a ${item.label}` }))
      ),
      section("teal", "Every day of the year", "Tap a day to see what you watched.", EC.calendar(stats)),
      stats.ratedCount > 0 &&
        section(
          "gold",
          "Your ratings",
          `${EC.plural(stats.ratedCount, "film")} rated. The average is ${stats.averageRating.toFixed(2)}.`,
          EC.columns(stats.ratingBars, stats, { selected: stats.ratingBars.indexOf(stats.topRating), describe: (item) => `${EC.plural(item.value, "film")} rated ${item.rating} out of 5` }),
          block("Highest rated", EC.shelf(stats.favourites.filter((film) => film.rating), stats, 12)),
          stats.ratedCount > 12 && block("Lowest rated", EC.shelf(stats.lowest, stats, 12))
        ),
      stats.genres.length > 0 && h("section", { class: "report-section theme-black report-genres" }, h("div", { class: "report-inner" }, h("h2", { class: "headline" }, "Genres"), h("p", { class: "lead" }, "One film can have more than one genre. Tap a band to see its films.")), EC.genreBands(stats, 10)),
      stats.directors.length > 0 &&
        section("red", "People", null, h("div", { class: "report-pair" }, block("Directors", EC.rankList(stats.directors, stats, { limit: 10 })), stats.cast.length > 0 && block("Cast", EC.rankList(stats.cast, stats, { limit: 10 })))),
      stats.countries.length > 0 &&
        section(
          "navy",
          "Places and languages",
          null,
          h("div", { class: "report-pair" }, block("Countries", EC.rankList(stats.countries, stats, { limit: 10, nameOf: (item) => EC.countryName(item.name) })), block("Original languages", EC.rankList(stats.languages, stats, { limit: 10, nameOf: (item) => EC.languageName(item.name) })))
        ),
      stats.decades.length > 0 &&
        section("green", "Release years", stats.releasedThisYear > 0 && `${EC.plural(stats.releasedThisYear, "film")} came out in ${stats.year}.`, EC.columns(stats.decades, stats, { selected: stats.decades.indexOf(stats.topDecade), describe: (item) => `${EC.plural(item.value, "film")} from the ${item.label}` })),
      stats.higher.length + stats.lower.length > 0 &&
        section(
          "silver",
          "You and everyone else",
          null,
          h("div", { class: "report-pair" }, stats.higher.length > 0 && block("You liked these more", EC.versusList(stats.higher.slice(0, 5), stats)), stats.lower.length > 0 && block("You liked these less", EC.versusList(stats.lower.slice(0, 5), stats)))
        ),
      section("black", "Records", null, records(stats)),
      stats.taste.length > 1 && section("gold", "Your taste", null, EC.tasteLines(stats)),
      (stats.mostWatched.length > 0 || stats.tags.length > 0) &&
        section("teal", "Repeats and tags", null, h("div", { class: "report-pair" }, stats.mostWatched.length > 0 && block("Watched more than once this year", EC.rankList(stats.mostWatched.map((film) => ({ name: film.title, count: film.count, films: [film] })), stats, { limit: 8, unit: "viewing" })), stats.tags.length > 0 && block("Your tags", EC.rankList(stats.tags, stats, { limit: 8, unit: "entry" })))),
      stats.reviews.length > 0 &&
        section(
          "silver",
          "In your words",
          `${EC.plural(stats.reviews.length, "review")} and ${EC.plural(stats.reviewWords, "word")}.`,
          h("div", { class: "reviews" }, stats.reviews.slice(0, 6).map(({ film, entry, words }) => h("article", null, EC.posterButton(film, stats), h("div", null, h("h3", null, film.title), h("p", { class: "review-meta" }, `${EC.formatDate(entry.date)}, ${EC.plural(words, "word")}`), h("p", { class: "review-text" }, entry.review)))))
        ),
      h("section", { class: "report-section theme-navy", id: "card" }, h("div", { class: "report-inner" }, EC.cardStudio(stats))),
      section("black", "All your films", null, filmLog(stats)),
    ];
    container.replaceChildren(...nodes.filter(Boolean));
  }

  EC.createReport = createReport;
})(globalThis);
