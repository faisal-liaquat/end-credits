/*
 * The story: full screen chapters with letterbox bars, colour wipes, autoplay,
 * taps, swipes and keys. Chapters without enough data are left out.
 */
(function (root) {
  "use strict";

  const EC = (root.EC = root.EC || {});
  const { h, s } = EC;

  const DEFAULT_SECONDS = 9;
  const WIPE_IN_MS = 380;
  const WIPE_OUT_MS = 420;
  const MAX_CREDITS = 150;

  const headline = (...parts) => h("h2", { class: "headline", tabindex: "-1" }, parts);
  const lead = (...parts) => h("p", { class: "lead" }, parts);
  const big = (value) => h("span", { class: "big" }, EC.countUp(value));
  const text = (...parts) => h("div", { class: "slide-text" }, parts);
  const visual = (...parts) => h("div", { class: "slide-visual" }, parts);

  /* ---------- Chapters ---------- */

  function openingChapter(stats) {
    const layer = (name) => h("span", { class: `print print-${name}`, "aria-hidden": "true" }, stats.year);
    return {
      theme: "silver",
      seconds: 6,
      build: () => [
        h(
          "div",
          { class: "opening" },
          h("h2", { class: "opening-year", tabindex: "-1" }, h("span", { class: "sr-only" }, stats.year), layer("yellow"), layer("magenta"), layer("cyan")),
          h("p", { class: "opening-name" }, stats.source === "sample" ? "A sample year in film" : stats.name ? `${stats.name}, this was your year in film` : "This was your year in film")
        ),
      ],
      className: "slide-opening",
    };
  }

  function totalChapter(stats) {
    return {
      theme: "red",
      className: "slide-total",
      build: (picture) => {
        const width = picture.clientWidth || 390;
        const height = picture.clientHeight || 640;
        const films = stats.films;
        const across = Math.min(14, Math.max(4, Math.round(Math.sqrt((Math.min(films.length, 90) * 1.5 * width) / height))));
        const down = Math.ceil(height / ((width / across) * 1.5)) + 1;
        const wall = Array.from({ length: across * down }, (_, index) => {
          const node = EC.poster(films[index % films.length], { size: "w154", eager: true });
          node.style.setProperty("--delay", `${((index * 37) % 23) * 45}ms`);
          return node;
        });
        const change = stats.total - stats.previousTotal;
        const notes = [];
        if (stats.unique !== stats.total) notes.push(`${EC.plural(stats.unique, "different film")}, with ${EC.plural(stats.total - stats.unique, "repeat viewing")}.`);
        if (stats.source === "export" && stats.previousTotal >= 10 && change !== 0) {
          notes.push(`That is ${EC.formatNumber(Math.abs(change))} ${change > 0 ? "more" : "fewer"} than in ${stats.year - 1}.`);
        } else if (stats.total >= 10) {
          notes.push(`About ${stats.perWeek.toFixed(1)} a week.`);
        }
        return [
          h("div", { class: "wall", style: { "--across": across }, "aria-hidden": "true" }, wall),
          h(
            "div",
            { class: "total-panel" },
            h("h2", { class: "headline", tabindex: "-1" }, stats.source === "feed" ? "Your recent diary holds " : "You watched ", big(stats.total), stats.total === 1 ? " film" : " films"),
            notes.length > 0 && lead(notes.join(" "))
          ),
        ];
      },
    };
  }

  function timeChapter(stats) {
    if (stats.timedCount < 3 || stats.timedCount < stats.unique * 0.5) return null;
    const complete = stats.timedCount >= stats.unique * 0.95;
    const hours = Math.round(stats.minutes / 60);
    const row = (label, film) =>
      h("div", { class: "mini" }, EC.posterButton(film, stats), h("div", null, h("span", { class: "mini-label" }, label), h("b", null, film.title), h("span", null, EC.formatRuntime(film.meta.runtime))));
    return {
      theme: "gold",
      className: "slide-split",
      build: () => [
        text(
          headline(complete ? "You spent " : "You spent at least ", big(hours), " hours watching films"),
          hours >= 24 && lead(`That is ${EC.formatDays(stats.minutes)} of screen time.`)
        ),
        visual(
          h(
            "div",
            { class: "time-visual" },
            s(
              "svg",
              { class: "leader-dial", viewBox: "0 0 100 100", "aria-hidden": "true" },
              s("circle", { class: "dial-sweep", cx: 50, cy: 50, r: 23, pathLength: 100 }),
              s("path", { class: "dial-lines", d: "M50 0V100M0 50H100" }),
              s("circle", { class: "dial-ring", cx: 50, cy: 50, r: 46 }),
              s("circle", { class: "dial-ring", cx: 50, cy: 50, r: 38 })
            ),
            h("div", { class: "minis" }, row("Longest", stats.longest), stats.shortest !== stats.longest && row("Shortest", stats.shortest))
          )
        ),
      ],
    };
  }

  function bookendsChapter(stats) {
    const first = stats.filmOf(stats.first);
    const last = stats.filmOf(stats.last);
    if (first === last || stats.source === "feed") return null;
    const side = (entry, film, label) =>
      h("figure", { class: "bookend" }, EC.posterButton(film, stats, { size: "w342", eager: true }), h("figcaption", null, h("span", null, label), h("b", null, film.title), h("span", null, EC.formatDate(entry.date))));
    return {
      theme: "navy",
      className: "slide-split slide-wide",
      build: () => [
        text(headline(stats.inProgress ? "Your first film, and your latest" : "Your first film, and your last")),
        visual(h("div", { class: "bookends" }, side(stats.first, first, "First"), side(stats.last, last, stats.inProgress ? "Latest" : "Last"))),
      ],
    };
  }

  function monthsChapter(stats) {
    if (stats.total < 5 || stats.months.filter((month) => month.value).length < 2) return null;
    return {
      theme: "pink",
      build: () => [
        text(headline(`${stats.topMonth.label} was your biggest month`), lead("Each block is one film. Tap a month to see what you watched.")),
        EC.columns(stats.months, stats, {
          frames: stats.topMonth.value <= 45,
          selected: stats.months.indexOf(stats.topMonth),
          describe: (item) => `${EC.plural(item.value, "film")} in ${item.label}`,
        }),
      ],
    };
  }

  function calendarChapter(stats) {
    if (stats.activeDays < 5) return null;
    const { streak, busiest } = stats;
    return {
      theme: "teal",
      className: "slide-split slide-calendar",
      build: () => [
        text(
          headline(streak.length >= 2 ? ["Your longest streak was ", streak.length, " days in a row"] : `You watched films on ${stats.activeDays} days`),
          lead(
            streak.length >= 2 && `It ran from ${EC.formatDate(streak.start)} to ${EC.formatDate(streak.end)}. `,
            busiest.count > 1 && `Your busiest day was ${EC.formatDate(busiest.date)} with ${EC.plural(busiest.count, "film")}.`
          )
        ),
        visual(EC.calendar(stats)),
      ],
    };
  }

  function genresChapter(stats) {
    if (stats.genres.length < 3) return null;
    return {
      theme: "black",
      className: "slide-bands",
      build: () => [h("h2", { class: "bands-title", tabindex: "-1" }, `${stats.genres[0].name} was your top genre`), EC.genreBands(stats)],
    };
  }

  function personCard(person, size) {
    const url = EC.posterUrl(person.photo, size);
    const initials = person.name.split(/\s+/).map((part) => part[0]).filter(Boolean);
    const face = h("span", { class: "face", "aria-hidden": "true" }, `${initials[0]}${initials.length > 1 ? initials[initials.length - 1] : ""}`);
    if (url) {
      const image = h("img", { alt: "", decoding: "async", onerror: () => image.remove() });
      image.src = url;
      face.append(image);
    }
    return face;
  }

  function directorsChapter(stats) {
    const ranked = stats.directors;
    if (!ranked.length || ranked[0].count < 2) return null;
    const top = ranked[0];
    const ties = ranked.filter((item) => item.count === top.count);
    const shared = ties.length > 1 && ties.length <= 3;
    const others = ranked.filter((item) => item.count < top.count).slice(0, 2);
    const list = () => EC.rankList(ranked, stats, { limit: 5 });

    if (ties.length > 1 || others.length < 2) {
      return {
        theme: "red",
        className: "slide-split",
        build: () => [
          text(
            headline(shared ? `${EC.joinWords(ties.map((item) => item.name))} share the top spot` : `${top.name} was your top director`),
            lead(`${EC.plural(top.count, "film")}${shared ? " each" : ""} this year.`)
          ),
          visual(list()),
        ],
      };
    }
    // Same order every time, and not always the same button.
    const options = [top, ...others].sort((a, b) => a.name.localeCompare(b.name));
    return {
      theme: "red",
      hold: true,
      build: (picture, story) => {
        const title = headline("Which director did you watch the most?");
        const note = lead("Take a guess.");
        const area = h("div", { class: "guess-area" });
        const answer = (choice) => {
          title.textContent = `${top.name} was your top director`;
          note.textContent = choice === top ? `You got it. ${EC.plural(top.count, "film")} this year.` : `You picked ${choice.name}, with ${EC.plural(choice.count, "film")}. ${top.name} had ${top.count}.`;
          area.replaceChildren(list());
          story.release();
          title.focus({ preventScroll: true });
        };
        area.append(
          h(
            "div",
            { class: "guess" },
            options.map((option) => h("button", { type: "button", class: "guess-option", "data-keep-playing": true, onclick: () => answer(option) }, personCard(option, "h632"), h("span", null, option.name)))
          )
        );
        return [text(title, note), area];
      },
    };
  }

  function castChapter(stats) {
    const ranked = stats.cast.filter((item) => item.count >= 2);
    if (ranked.length < 3) return null;
    return {
      theme: "black",
      className: "slide-cast",
      build: () => [
        headline("The faces you saw the most"),
        h(
          "div",
          { class: "cast" },
          ranked.slice(0, 5).map((person, index) =>
            h(
              "button",
              { type: "button", class: "cast-row", style: { "--order": index }, onclick: () => EC.openFilmList(person.name, person.films, stats) },
              personCard(person, "w185"),
              h("span", { class: "cast-name" }, person.name),
              h("span", { class: "cast-count" }, EC.plural(person.count, "film"))
            )
          )
        ),
      ],
    };
  }

  function ratingsChapter(stats) {
    if (stats.ratedCount < 5) return null;
    return {
      theme: "gold",
      build: () => [
        text(headline("Your average rating was ", h("span", { class: "nowrap" }, stats.averageRating.toFixed(1))), lead(`You used ${stats.topRating.rating} out of 5 the most. Tap a column to see the films.`)),
        EC.columns(stats.ratingBars, stats, {
          selected: stats.ratingBars.indexOf(stats.topRating),
          describe: (item) => `${EC.plural(item.value, "film")} rated ${item.rating} out of 5`,
        }),
      ],
    };
  }

  function favouritesChapter(stats) {
    const films = stats.favourites.filter((film) => film.rating >= 4 || film.liked).slice(0, 8);
    if (films.length < 3) return null;
    return {
      theme: "navy",
      className: "slide-favourites",
      build: () => [
        text(headline("The films you loved"), lead(stats.fiveStar ? `You gave ${EC.plural(stats.fiveStar, "film")} five stars.` : "Your highest rated films of the year.")),
        h("div", { class: "favourites", "data-count": films.length }, films.map((film, index) => h("div", { class: "favourite", style: { "--order": index } }, EC.posterButton(film, stats, { size: "w342", eager: true }), film.rating && EC.stars(film.rating)))),
      ],
    };
  }

  function versusChapter(stats) {
    const items = [...stats.higher.slice(0, 2), ...stats.lower.slice(0, 2)];
    if (items.length < 2) return null;
    return {
      theme: "silver",
      className: "slide-split",
      build: () => [
        text(headline("You and everyone else"), lead(stats.higher.length && stats.lower.length ? "The films you liked more than most people, and the ones you liked less." : stats.higher.length ? "The films you liked more than most people." : "The films you liked less than most people.")),
        visual(EC.versusList(items, stats)),
      ],
    };
  }

  function decadesChapter(stats) {
    if (stats.decades.length < 3) return null;
    return {
      theme: "green",
      build: () => [
        text(headline(`You went back to ${stats.oldest.year}`), lead(`${stats.oldest.title} was your oldest film. The ${stats.topDecade.label} were your top decade.`)),
        EC.columns(stats.decades, stats, {
          selected: stats.decades.indexOf(stats.topDecade),
          describe: (item) => `${EC.plural(item.value, "film")} from the ${item.label}`,
        }),
      ],
    };
  }

  function worldChapter(stats) {
    if (stats.countries.length < 3) return null;
    return {
      theme: "pink",
      className: "slide-split",
      build: () => [
        text(headline("Your films came from ", big(stats.countries.length), " countries"), lead(`You heard ${EC.plural(stats.languages.length, "original language")}.`)),
        visual(EC.rankList(stats.countries, stats, { limit: 5, nameOf: (item) => EC.countryName(item.name) })),
      ],
    };
  }

  function repeatsChapter(stats) {
    const films = stats.mostWatched.slice(0, 3);
    if (!films.length) {
      if (stats.rewatched.length < 3) return null;
      return {
        theme: "teal",
        className: "slide-favourites",
        build: () => [
          text(headline(`You went back to ${EC.plural(stats.rewatched.length, "film")}`), lead("Old favourites you watched again this year.")),
          h("div", { class: "favourites", "data-count": Math.min(8, stats.rewatched.length) }, stats.rewatched.slice(0, 8).map((film, index) => h("div", { class: "favourite", style: { "--order": index } }, EC.posterButton(film, stats, { size: "w342", eager: true })))),
        ],
      };
    }
    return {
      theme: "teal",
      className: "slide-split slide-wide",
      build: () => [
        text(headline("The ones you watched again"), lead(`${films[0].title} was on your screen ${films[0].count} times this year.`)),
        visual(h(
          "div",
          { class: "repeats" },
          films.map((film) =>
            h(
              "figure",
              { class: "repeat" },
              h("div", { class: "repeat-stack" }, Array.from({ length: Math.min(4, film.count) - 1 }, (_, index) => h("span", { class: "repeat-copy", style: { "--step": Math.min(4, film.count) - 1 - index }, "aria-hidden": "true" })), EC.posterButton(film, stats, { size: "w342", eager: true })),
              h("figcaption", null, h("b", null, film.title), h("span", null, `${film.count} times`))
            )
          )
        )),
      ],
    };
  }

  function wordsChapter(stats) {
    if (stats.reviewWords < 50) return null;
    const longest = stats.reviews[0];
    const words = longest.entry.review.split(/\s+/);
    const short = words.length > 45 ? `${words.slice(0, 45).join(" ")}...` : longest.entry.review;
    return {
      theme: "silver",
      className: "slide-split",
      build: () => [
        text(headline("You wrote ", big(stats.reviewWords), " words about films"), lead(`Across ${EC.plural(stats.reviews.length, "review")}.`)),
        visual(h("figure", { class: "quote" }, h("blockquote", null, short), h("figcaption", null, EC.posterButton(longest.film, stats), h("span", null, "Your longest review, on ", h("b", null, longest.film.title))))),
      ],
    };
  }

  function tasteChapter(stats) {
    if (stats.taste.length < 3) return null;
    return { theme: "gold", className: "slide-split", build: () => [text(headline("Your taste this year"), lead("Where your films and ratings landed.")), visual(EC.tasteLines(stats))] };
  }

  function creditsChapter(stats) {
    const active = stats.months.filter((month) => month.value);
    const limit = stats.unique > MAX_CREDITS ? Math.max(6, Math.floor(MAX_CREDITS / active.length)) : Infinity;
    let seconds = 20;
    let motion = null;
    return {
      theme: "black",
      className: "slide-credits",
      get seconds() {
        return seconds;
      },
      build: () => [
        h(
          "div",
          { class: "credits" },
          h("h2", { class: "credits-title", tabindex: "-1" }, `Your ${stats.year} in film`),
          active.map((month) =>
            h(
              "section",
              null,
              h("h3", null, month.label),
              h("ul", null, month.films.slice(0, limit).map((film) => h("li", null, h("span", null, film.title), h("span", null, film.meta && film.meta.directors.length ? film.meta.directors.map((item) => item.name).join(", ") : film.year || "")))),
              month.films.length > limit && h("p", null, `and ${month.films.length - limit} more`)
            )
          ),
          h("p", { class: "credits-end" }, "The end")
        ),
      ],
      onShow: (slide) => {
        const roll = slide.querySelector(".credits");
        const distance = roll.scrollHeight + slide.clientHeight;
        if (EC.reducedMotion() || !roll.animate) {
          slide.classList.add("is-still");
          return;
        }
        seconds = Math.min(60, Math.max(12, distance / 95));
        motion = roll.animate([{ transform: `translateY(${slide.clientHeight * 0.4}px)` }, { transform: `translateY(${-roll.scrollHeight + slide.clientHeight * 0.55}px)` }], { duration: (seconds - 1) * 1000, fill: "both", easing: "linear" });
      },
      onPause: (paused) => {
        if (!motion || motion.playState === "finished") return;
        if (paused) motion.pause();
        else motion.play();
      },
    };
  }

  function shareChapter(stats, actions) {
    return {
      theme: "red",
      className: "slide-share",
      end: true,
      build: (picture, story) => [
        EC.cardStudio(stats, { compact: true }),
        h(
          "div",
          { class: "share-actions" },
          h("button", { type: "button", class: "button button-ink", onclick: actions.onReport }, "See all your stats"),
          h("button", { type: "button", class: "button button-line", onclick: () => story.go(0) }, "Watch again")
        ),
      ],
    };
  }

  function buildChapters(stats, actions) {
    return [
      openingChapter(stats),
      totalChapter(stats),
      timeChapter(stats),
      bookendsChapter(stats),
      monthsChapter(stats),
      calendarChapter(stats),
      genresChapter(stats),
      directorsChapter(stats),
      castChapter(stats),
      ratingsChapter(stats),
      favouritesChapter(stats),
      versusChapter(stats),
      decadesChapter(stats),
      worldChapter(stats),
      repeatsChapter(stats),
      wordsChapter(stats),
      tasteChapter(stats),
      creditsChapter(stats),
      shareChapter(stats, actions),
    ].filter(Boolean);
  }

  /* ---------- Player ---------- */

  /** The chapter title without the parts that only exist for show. */
  function spokenTitle(slide) {
    const title = slide.querySelector("h2");
    if (!title) return "";
    const copy = title.cloneNode(true);
    copy.querySelectorAll("[aria-hidden]").forEach((node) => node.remove());
    return copy.textContent;
  }

  function createStory(container, stats, actions) {
    const chapters = buildChapters(stats, actions);
    let index = -1; // the chapter on screen
    let target = -1; // the chapter we are on or moving to
    let elapsed = 0;
    let lastTick = 0;
    let paused = EC.reducedMotion();
    let waiting = false;
    let moving = false;
    let destroyed = false;
    let frameRequest = 0;
    let timers = [];

    const fills = chapters.map(() => h("span"));
    const progress = h("div", { class: "progress", "aria-hidden": "true" }, fills.map((item) => h("i", null, item)));
    const counter = h("span", { class: "counter" });
    const status = h("p", { class: "sr-only", "aria-live": "polite" });
    const pauseButton = h("button", { type: "button", class: "control", onclick: () => setPaused(!paused) });
    const previousButton = h("button", { type: "button", class: "control", "aria-label": "Previous", onclick: () => go(target - 1) }, EC.icon("left"));
    const nextButton = h("button", { type: "button", class: "control", "aria-label": "Next", onclick: () => go(target + 1) }, EC.icon("right"));
    const picture = h("div", { class: "picture" });
    const wipe = h("div", { class: "wipe", "aria-hidden": "true" }, Array.from({ length: 5 }, (_, order) => h("span", { style: { "--order": order } })));
    const frame = h(
      "div",
      { class: "story", role: "region", "aria-label": `Your ${stats.year} in film` },
      h("div", { class: "letterbox letterbox-top" }, progress, h("div", { class: "letterbox-row" }, h("span", { class: "story-year" }, `End Credits ${stats.year}`), h("button", { type: "button", class: "text-button", onclick: actions.onReport }, "Skip to all stats"))),
      h("div", { class: "screen" }, picture, wipe, h("div", { class: "grain", "aria-hidden": "true" })),
      h("div", { class: "letterbox letterbox-bottom" }, counter, h("div", { class: "controls" }, previousButton, pauseButton, nextButton)),
      status
    );

    const later = (callback, delay) => timers.push(setTimeout(callback, delay));
    const clearTimers = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };
    const dialogOpen = () => document.querySelector("dialog[open]") !== null;

    function setPaused(value) {
      paused = value;
      pauseButton.setAttribute("aria-label", paused ? "Play" : "Pause");
      pauseButton.replaceChildren(EC.icon(paused ? "play" : "pause"));
      frame.classList.toggle("is-paused", paused);
      syncMotion();
    }

    function syncMotion() {
      const chapter = chapters[index];
      if (chapter && chapter.onPause) chapter.onPause(paused || dialogOpen() || document.hidden);
    }

    function show(next) {
      index = next;
      elapsed = 0;
      const chapter = chapters[index];
      waiting = Boolean(chapter.hold);
      const slide = h("div", { class: `slide theme-${chapter.theme} ${chapter.className || ""}` }, chapter.build(picture, api));
      picture.replaceChildren(slide);
      if (chapter.onShow) chapter.onShow(slide);
      fills.forEach((fill, order) => fill.style.setProperty("--fill", order < index ? 1 : 0));
      counter.textContent = `${index + 1} of ${chapters.length}`;
      previousButton.disabled = index === 0;
      nextButton.disabled = Boolean(chapter.end);
      pauseButton.hidden = Boolean(chapter.end);
      status.textContent = spokenTitle(slide);
      syncMotion();
    }

    function go(next) {
      if (destroyed || next < 0 || next >= chapters.length || next === target) return;
      target = next;
      clearTimers();
      frame.classList.remove("wipe-in", "wipe-out");
      if (index < 0 || EC.reducedMotion()) {
        moving = false;
        show(next);
        return;
      }
      // If a wipe is already running, cut straight to the next chapter.
      if (moving) {
        moving = false;
        show(next);
        return;
      }
      moving = true;
      wipe.className = `wipe theme-${chapters[next].theme}${next < index ? " is-back" : ""}`;
      void wipe.offsetWidth;
      frame.classList.add("wipe-in");
      later(() => {
        show(next);
        frame.classList.replace("wipe-in", "wipe-out");
        later(() => {
          moving = false;
          frame.classList.remove("wipe-out");
        }, WIPE_OUT_MS);
      }, WIPE_IN_MS);
    }

    function tick(now) {
      if (destroyed) return;
      const delta = Math.min(100, now - (lastTick || now));
      lastTick = now;
      const chapter = chapters[index];
      if (chapter && !chapter.end && !paused && !waiting && !moving && !document.hidden && !dialogOpen()) {
        elapsed += delta;
        const total = (chapter.seconds || DEFAULT_SECONDS) * 1000;
        fills[index].style.setProperty("--fill", Math.min(1, elapsed / total));
        if (elapsed >= total) go(index + 1);
      }
      frameRequest = requestAnimationFrame(tick);
    }

    const isControl = (target) => target.closest("button, a, input, select, label, .shelf, .poster-grid");

    picture.addEventListener("click", (event) => {
      const control = isControl(event.target);
      if (control) {
        // The person is exploring, so stop the timer.
        if (!control.hasAttribute("data-keep-playing")) setPaused(true);
        return;
      }
      if (swiped) return;
      const box = picture.getBoundingClientRect();
      go(event.clientX - box.left < box.width * 0.3 ? target - 1 : target + 1);
    });

    let touch = null;
    let swiped = false;
    picture.addEventListener("pointerdown", (event) => {
      swiped = false;
      touch = event.isPrimary && !event.target.closest(".shelf") ? { x: event.clientX, y: event.clientY } : null;
    });
    picture.addEventListener("pointerup", (event) => {
      if (!touch) return;
      const x = event.clientX - touch.x;
      const y = event.clientY - touch.y;
      touch = null;
      if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) {
        swiped = true;
        go(x < 0 ? target + 1 : target - 1);
      } else if (Math.abs(y) > 12 || Math.abs(x) > 12) swiped = true;
    });
    picture.addEventListener("pointercancel", () => (touch = null));

    function onKey(event) {
      if (dialogOpen() || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target.closest && event.target.closest("input, select, textarea")) return;
      if (event.key === "ArrowRight") go(target + 1);
      else if (event.key === "ArrowLeft") go(target - 1);
      else if (event.key === " " && !(event.target.closest && event.target.closest("button, a"))) {
        event.preventDefault();
        setPaused(!paused);
      }
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", syncMotion);
    document.addEventListener("ec:dialog", syncMotion);

    const api = {
      go,
      release() {
        waiting = false;
      },
      destroy() {
        destroyed = true;
        clearTimers();
        cancelAnimationFrame(frameRequest);
        document.removeEventListener("keydown", onKey);
        document.removeEventListener("visibilitychange", syncMotion);
        document.removeEventListener("ec:dialog", syncMotion);
        frame.remove();
      },
      get chapterCount() {
        return chapters.length;
      },
    };

    container.replaceChildren(frame);
    setPaused(paused);
    go(0);
    frameRequest = requestAnimationFrame(tick);
    return api;
  }

  Object.assign(EC, { createStory });
})(globalThis);
