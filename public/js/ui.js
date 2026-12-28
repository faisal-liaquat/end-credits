/*
 * Building blocks shared by the story, the full stats page and the share card:
 * element helpers, posters, charts and pop ups. All text is added as text nodes,
 * never as HTML, so nothing in a film title or review can run as code.
 */
(function (root) {
  "use strict";

  const EC = (root.EC = root.EC || {});
  const SVG_NS = "http://www.w3.org/2000/svg";

  /* ---------- Elements ---------- */

  function fill(node, props, children) {
    for (const [name, value] of Object.entries(props || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
      else if (name === "style") for (const [key, item] of Object.entries(value)) node.style.setProperty(key, String(item));
      else node.setAttribute(name, value === true ? "" : String(value));
    }
    for (const child of children.flat(3)) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  const h = (tag, props, ...children) => fill(document.createElement(tag), props, children);
  const s = (tag, props, ...children) => fill(document.createElementNS(SVG_NS, tag), props, children);

  /* ---------- Words and numbers ---------- */

  const numberFormat = new Intl.NumberFormat("en");
  const formatNumber = (value) => numberFormat.format(Math.round(value));
  const plural = (count, one, many = `${one}s`) => `${formatNumber(count)} ${count === 1 ? one : many}`;
  const joinWords = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`);

  function formatDate(date, withYear = false) {
    const [year, month, day] = date.split("-").map(Number);
    return `${day} ${EC.MONTHS[month - 1]}${withYear ? ` ${year}` : ""}`;
  }

  function formatRuntime(minutes) {
    const hours = Math.floor(minutes / 60);
    const rest = Math.round(minutes % 60);
    if (!hours) return plural(rest, "minute");
    return rest ? `${hours} h ${rest} min` : `${hours} h`;
  }

  function formatDays(minutes) {
    const totalHours = Math.round(minutes / 60);
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    return joinWords([days ? plural(days, "day") : "", hours ? plural(hours, "hour") : ""].filter(Boolean));
  }

  let languageNames = null;
  function languageName(code) {
    if (code === "cn") return "Cantonese";
    if (code === "xx") return "No language";
    try {
      languageNames = languageNames || new Intl.DisplayNames(["en"], { type: "language" });
      return languageNames.of(code) || code;
    } catch {
      return code;
    }
  }

  const countryName = (name) => (name === "United States of America" ? "United States" : name);

  const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Count up to a number. The final value is always exact. */
  function countUp(value, { duration = 1300, delay = 250 } = {}) {
    const node = h("span", { class: "count" }, formatNumber(value));
    if (reducedMotion() || value < 3) return node;
    const label = h("span", { class: "sr-only" }, formatNumber(value));
    const shown = h("span", { "aria-hidden": "true" }, "0");
    node.replaceChildren(label, shown);
    const start = performance.now() + delay;
    const step = (now) => {
      const progress = Math.min(1, Math.max(0, (now - start) / duration));
      shown.textContent = formatNumber(value * (1 - Math.pow(1 - progress, 4)));
      if (progress < 1 && (node.isConnected || now < start + 200)) requestAnimationFrame(step);
      else shown.textContent = formatNumber(value);
    };
    requestAnimationFrame(step);
    return node;
  }

  /* ---------- Icons and stars ---------- */

  const ICONS = {
    close: "M5 5l14 14M19 5L5 19",
    left: "M15 4l-8 8 8 8",
    right: "M9 4l8 8-8 8",
    pause: "M8 5v14M16 5v14",
    play: "M7 4l13 8-13 8z",
    coffee: "M5 9h11v6.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3v3M12.5 3v3",
    soundOn: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6a8.5 8.5 0 0 1 0 12",
    soundOff: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5",
  };

  const icon = (name) =>
    s("svg", { class: `icon icon-${name}`, viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false" }, s("path", { d: ICONS[name] }));

  const STAR_PATH = "M10 0.8l2.8 6 6.5 0.8-4.8 4.5 1.3 6.5L10 15.4l-5.8 3.2 1.3-6.5L0.7 7.6l6.5-0.8z";
  let clipCount = 0;

  function stars(rating) {
    const id = `star-clip-${++clipCount}`;
    const row = (className, clip) =>
      s("g", { class: className, "clip-path": clip }, [0, 1, 2, 3, 4].map((index) => s("path", { d: STAR_PATH, transform: `translate(${index * 22} 0)` })));
    return s(
      "svg",
      { class: "stars", viewBox: "0 0 108 20", role: "img", "aria-label": `${rating} out of 5 stars` },
      s("defs", null, s("clipPath", { id }, s("rect", { x: 0, y: 0, width: Math.floor(rating) * 22 + (rating % 1) * 20, height: 20 }))),
      row("stars-off", null),
      row("stars-on", `url(#${id})`)
    );
  }

  /* ---------- Posters ---------- */

  // Paper cut posters for films without artwork: [background, shape, text]
  const PAPERS = [
    ["#d3261a", "#111111", "#ffffff"],
    ["#f6b01e", "#d3261a", "#111111"],
    ["#0b6e72", "#f6b01e", "#ffffff"],
    ["#16246b", "#ee7fa8", "#ffffff"],
    ["#ee7fa8", "#16246b", "#111111"],
    ["#d9dedf", "#0b6e72", "#111111"],
    ["#1c1c1f", "#f6b01e", "#ffffff"],
    ["#2f7d4f", "#d9dedf", "#ffffff"],
  ];
  const SHAPE_COUNT = 7;

  function hash(text) {
    let value = 2166136261;
    for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
    return (value ^ (value >>> 13)) >>> 0;
  }

  function paperFor(film) {
    const value = hash(film.key);
    return { colors: PAPERS[value % PAPERS.length], shape: Math.floor(value / 11) % SHAPE_COUNT };
  }

  function poster(film, { size = "w185", eager = false } = {}) {
    const { colors, shape } = paperFor(film);
    const url = EC.posterUrl(film.meta && film.meta.poster, size);
    const node = h(
      "span",
      { class: `poster shape-${shape}`, style: { "--paper": colors[0], "--cut": colors[1], "--type": colors[2] }, "aria-hidden": "true" },
      h("span", { class: "poster-title" }, film.title),
      film.year && h("span", { class: "poster-year" }, film.year)
    );
    if (url) {
      const image = h("img", { alt: "", decoding: "async", loading: eager ? "eager" : "lazy", width: 185, height: 278, onerror: () => image.remove() });
      image.src = url;
      node.append(image);
    }
    return node;
  }

  const filmLabel = (film) => (film.year ? `${film.title}, ${film.year}` : film.title);

  function posterButton(film, stats, options) {
    return h("button", { type: "button", class: "poster-button", "aria-label": filmLabel(film), title: filmLabel(film), onclick: () => openFilm(film, stats) }, poster(film, options));
  }

  /** A row of posters that scrolls sideways. */
  function shelf(films, stats, limit = 60) {
    return h("div", { class: "shelf" }, films.slice(0, limit).map((film) => posterButton(film, stats)));
  }

  /* ---------- Pop ups ---------- */

  function openDialog(className, label, content) {
    const dialog = h(
      "dialog",
      { class: `dialog ${className}`, "aria-label": label },
      h("button", { type: "button", class: "dialog-close", "aria-label": "Close", onclick: () => dialog.close() }, icon("close")),
      content
    );
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      document.dispatchEvent(new CustomEvent("ec:dialog"));
    });
    document.body.append(dialog);
    dialog.showModal();
    document.dispatchEvent(new CustomEvent("ec:dialog"));
    return dialog;
  }

  function fact(label, value) {
    return value ? [h("dt", null, label), h("dd", null, value)] : null;
  }

  function openFilm(film, stats) {
    const meta = film.meta;
    const reviews = film.entries.filter((entry) => entry.review);
    const dates = film.entries.map((entry) => formatDate(entry.date));
    openDialog(
      "dialog-film",
      film.title,
      h(
        "div",
        { class: "film" },
        poster(film, { size: "w342", eager: true }),
        h(
          "div",
          { class: "film-head" },
          h("h2", null, film.title),
          film.rating && stars(film.rating)
        ),
        h(
          "div",
          { class: "film-body" },
          h(
            "dl",
            { class: "facts" },
            fact("Released", film.year),
            meta && fact(meta.directors.length > 1 ? "Directors" : "Director", joinWords(meta.directors.map((item) => item.name))),
            meta && fact("With", meta.cast.slice(0, 3).map((item) => item.name).join(", ")),
            meta && fact("Genre", meta.genres.join(", ")),
            meta && meta.runtime && fact("Runtime", formatRuntime(meta.runtime)),
            fact("Watched", joinWords(dates)),
            fact("Liked", film.liked && "Yes"),
            meta && meta.votes >= 50 && fact(stats.source === "sample" ? "Public average" : "TMDB average", `${(meta.score / 2).toFixed(1)} out of 5`)
          ),
          reviews.map((entry) => h("blockquote", null, entry.review)),
          film.link && h("a", { class: "text-link", href: film.link, target: "_blank", rel: "noopener noreferrer" }, "Open on Letterboxd")
        )
      )
    );
  }

  function openFilmList(title, films, stats) {
    openDialog(
      "dialog-list",
      title,
      h(
        "div",
        null,
        h("h2", null, title),
        h("p", { class: "dialog-note" }, plural(films.length, "film")),
        h(
          "div",
          { class: "poster-grid" },
          films.map((film) => h("div", { class: "poster-cell" }, posterButton(film, stats), film.rating ? stars(film.rating) : null))
        )
      )
    );
  }

  /* ---------- Charts ---------- */

  /**
   * Upright columns. Each one is a button that shows its films in a shelf below.
   * With frames on, a column is a stack of film frames, one per film.
   */
  function columns(items, stats, { frames = false, selected = null, describe }) {
    const max = Math.max(1, ...items.map((item) => item.value));
    const caption = h("p", { class: "columns-caption", "aria-live": "polite" });
    const films = h("div", { class: "columns-films" });
    const buttons = items.map((item, index) => {
      const share = item.value / max;
      return h(
        "button",
        {
          type: "button",
          class: "column",
          disabled: !item.value,
          "aria-pressed": "false",
          "aria-label": `${item.label}, ${plural(item.value, "film")}`,
          onclick: () => select(index),
          style: { "--order": index },
        },
        h(
          "span",
          { class: "column-track" },
          h("span", { class: "column-value" }, item.value || ""),
          h(
            "span",
            { class: `column-bar${frames ? " column-frames" : ""}`, style: { "--share": share } },
            frames && Array.from({ length: item.value }, () => h("i"))
          )
        ),
        h("span", { class: "column-label" }, item.short, item.suffix && h("span", { class: "column-suffix" }, item.suffix))
      );
    });
    function select(index) {
      buttons.forEach((button, other) => button.setAttribute("aria-pressed", String(other === index)));
      const item = items[index];
      caption.textContent = describe(item);
      films.replaceChildren(shelf(item.films, stats));
    }
    if (selected !== null && selected >= 0 && items[selected].value) select(selected);
    return h("div", { class: "columns", style: { "--columns": items.length } }, h("div", { class: "columns-row" }, buttons), caption, films);
  }

  /** Twelve small months. Days with films can be tapped. */
  function calendar(stats) {
    const caption = h("p", { class: "calendar-caption", "aria-live": "polite" });
    const films = h("div", { class: "columns-films" });
    let active = null;
    const pick = (button, date) => {
      if (active) active.setAttribute("aria-pressed", "false");
      active = button;
      button.setAttribute("aria-pressed", "true");
      const list = [...new Set(stats.byDay.get(date).map(stats.filmOf))];
      caption.textContent = `${formatDate(date)}: ${joinWords(list.map((film) => film.title))}`;
      films.replaceChildren(shelf(list, stats));
    };
    let initial = null;
    const months = EC.MONTHS.map((name, month) => {
      const prefix = `${stats.year}-${String(month + 1).padStart(2, "0")}-`;
      const offset = EC.weekdayIndex(`${prefix}01`);
      const count = new Date(Date.UTC(stats.year, month + 1, 0)).getUTCDate();
      const cells = Array.from({ length: count }, (_, index) => {
        const date = `${prefix}${String(index + 1).padStart(2, "0")}`;
        const entries = stats.byDay.get(date);
        const style = index === 0 ? { "grid-column-start": offset + 1 } : null;
        if (!entries) return h("span", { class: "day", style });
        const button = h("button", {
          type: "button",
          class: `day day-${Math.min(3, entries.length)}`,
          style,
          "aria-pressed": "false",
          "aria-label": `${formatDate(date)}, ${plural(entries.length, "film")}`,
          onclick: () => pick(button, date),
        });
        if (date === stats.busiest.date) initial = () => pick(button, date);
        return button;
      });
      return h("div", { class: "month" }, h("h4", null, name.slice(0, 3)), h("div", { class: "month-days" }, cells));
    });
    if (initial) initial();
    return h("div", { class: "calendar" }, h("div", { class: "calendar-months" }, months), caption, films);
  }

  /** Names with bars. Each row opens the matching films. */
  function rankList(items, stats, { limit = 5, nameOf = (item) => item.name, unit = "film" } = {}) {
    const shown = items.slice(0, limit);
    const max = shown.length ? shown[0].count : 1;
    return h(
      "ol",
      { class: "rank" },
      shown.map((item, index) =>
        h(
          "li",
          { style: { "--order": index } },
          h(
            "button",
            { type: "button", class: "rank-row", onclick: () => openFilmList(nameOf(item), item.films, stats), "aria-label": `${nameOf(item)}, ${plural(item.count, unit)}. Show films` },
            h("span", { class: "rank-name" }, nameOf(item)),
            h("span", { class: "rank-count" }, formatNumber(item.count)),
            h("span", { class: "rank-bar", style: { "--share": item.count / max } })
          )
        )
      )
    );
  }

  /** Stacked colour bands, taller when there are more films. Tap one to open it. */
  function genreBands(stats, limit = 7) {
    const genres = stats.genres.slice(0, limit);
    const bands = genres.map((genre, index) => {
      const inner = h("div", { class: "band-films" });
      const band = h(
        "div",
        { class: `band band-${index % 7}`, style: { "--grow": Math.max(0.35, genre.count / genres[0].count), "--order": index } },
        h(
          "button",
          { type: "button", class: "band-button", "aria-expanded": "false", onclick: () => toggle(index) },
          h("span", { class: "band-name" }, genre.name),
          h("span", { class: "band-count" }, plural(genre.count, "film"))
        ),
        inner
      );
      return { band, inner, genre };
    });
    const list = h("div", { class: "bands" }, bands.map(({ band }) => band));
    function toggle(index) {
      list.classList.toggle("has-open", !bands[index].band.classList.contains("is-open"));
      bands.forEach(({ band, inner, genre }, other) => {
        const open = other === index && !band.classList.contains("is-open");
        band.classList.toggle("is-open", open);
        band.querySelector(".band-button").setAttribute("aria-expanded", String(open));
        inner.replaceChildren(...(open ? [shelf(genre.films, stats)] : []));
      });
    }
    return list;
  }

  /** Your rating and the public average on one line per film. */
  function versusList(items, stats) {
    const place = (rating) => `${((rating - 0.5) / 4.5) * 100}%`;
    return h(
      "ul",
      { class: "versus" },
      items.map(({ film, yours, theirs }) =>
        h(
          "li",
          { class: "versus-row" },
          posterButton(film, stats),
          h(
            "div",
            { class: "versus-text" },
            h("span", { class: "versus-title" }, film.title),
            h(
              "span",
              { class: "versus-line", role: "img", "aria-label": `You gave it ${yours}. The average is ${theirs.toFixed(1)}.` },
              h("span", { class: "versus-gap", style: { left: place(Math.min(yours, theirs)), right: `calc(100% - ${place(Math.max(yours, theirs))})` } }),
              h("span", { class: "versus-dot is-them", style: { left: place(theirs) } }),
              h("span", { class: "versus-dot is-you", style: { left: place(yours) } })
            ),
            h("span", { class: "versus-numbers" }, h("b", null, `You ${yours.toFixed(1)}`), h("span", null, `Everyone ${theirs.toFixed(1)}`))
          )
        )
      )
    );
  }

  function tasteLines(stats) {
    return h(
      "div",
      { class: "taste" },
      stats.taste.map((axis, index) =>
        h(
          "div",
          { class: "taste-axis", style: { "--order": index } },
          h("div", { class: "taste-ends" }, h("span", { class: axis.value <= 0.5 ? "is-side" : "" }, axis.low), h("span", { class: axis.value > 0.5 ? "is-side" : "" }, axis.high)),
          h("div", { class: "taste-line", "aria-hidden": "true" }, h("span", { class: "taste-mark", style: { "--at": axis.value } })),
          h("p", null, axis.note)
        )
      )
    );
  }

  Object.assign(EC, {
    h, s, icon, stars, poster, posterButton, paperFor, shelf, columns, calendar, rankList, genreBands, versusList, tasteLines,
    openDialog, openFilm, openFilmList, countUp, formatNumber, formatDate, formatRuntime, formatDays, plural, joinWords,
    languageName, countryName, reducedMotion, filmLabel,
  });
})(globalThis);
