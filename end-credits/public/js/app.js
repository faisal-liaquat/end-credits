/*
 * Ties everything together: picking files, choosing a year, loading details,
 * and moving between the pages. Works with the browser back button.
 */
(function (root) {
  "use strict";

  const EC = (root.EC = root.EC || {});
  const { h, s } = EC;

  const VIEWS = ["landing", "setup", "loading", "story", "report"];
  const MIN_COUNTDOWN_MS = 3000;
  const SKIP_AFTER_MS = 5000;
  const MIN_DEFAULT_YEAR_FILMS = 10;

  const find = (id) => document.getElementById(id);
  const session = { library: null, year: null, includeMarked: false, stats: null };
  let story = null;
  let loading = null;
  let busy = false;

  /* ---------- Moving between pages ---------- */

  function show(view, { push = true, replace = false, focus = null } = {}) {
    if (view !== "story" && story) {
      story.destroy();
      story = null;
    }
    if (view !== "loading" && loading) {
      loading.abort();
      loading = null;
    }
    document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
    for (const name of VIEWS) find(name).hidden = name !== view;
    document.body.dataset.view = view;
    window.scrollTo(0, 0);
    if (replace) history.replaceState({ view }, "");
    else if (push) history.pushState({ view }, "");
    if (focus) focus.focus({ preventScroll: true });
  }

  function openLanding(options) {
    show("landing", options);
  }

  function openStory(options) {
    show("story", options);
    story = EC.createStory(find("story"), session.stats, { onReport: () => openReport() });
  }

  function openReport(options) {
    EC.createReport(find("report"), session.stats, {
      onStory: () => openStory(),
      onChange: () => (session.library.source === "export" ? openSetup() : openLanding()),
    });
    show("report", { ...options, focus: find("report").querySelector("h1") });
  }

  window.addEventListener("popstate", (event) => {
    const view = (event.state && event.state.view) || "landing";
    const options = { push: false };
    if (view === "story" && session.stats) openStory(options);
    else if (view === "report" && session.stats) openReport(options);
    else if (view === "setup" && session.library) openSetup(options);
    else openLanding(options);
  });

  /* ---------- Errors ---------- */

  function showError(message) {
    const box = find("error");
    box.textContent = message;
    box.hidden = !message;
    if (message) box.scrollIntoView({ block: "center", behavior: EC.reducedMotion() ? "auto" : "smooth" });
  }

  function setBusy(value) {
    busy = value;
    document.body.classList.toggle("is-busy", value);
    find("feed-button").disabled = value;
    find("sample-button").disabled = value;
    find("file-input").disabled = value;
  }

  /** Run one task at a time and show a plain message if it fails. */
  async function attempt(task) {
    if (busy) return;
    showError("");
    setBusy(true);
    try {
      await task();
    } catch (error) {
      if (!(error instanceof EC.UserError)) console.error(error);
      if (document.body.dataset.view !== "landing") openLanding();
      showError(error instanceof EC.UserError ? error.message : "Something went wrong while reading your data. Download a new export from Letterboxd and try again.");
    } finally {
      setBusy(false);
    }
  }

  /* ---------- Getting data in ---------- */

  async function useFiles(picked) {
    if (!picked.length) return;
    session.library = EC.buildLibrary(await EC.readPickedFiles(picked));
    session.year = null;
    openSetup();
  }

  /** Files and folders from a drop, with their paths. */
  async function filesFromDrop(transfer) {
    const roots = [...transfer.items].map((item) => (item.webkitGetAsEntry ? item.webkitGetAsEntry() : null)).filter(Boolean);
    if (!roots.length) return [...transfer.files].map((file) => ({ path: file.name, file }));
    const picked = [];
    const walk = async (entry, depth) => {
      if (entry.isFile) {
        const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
        picked.push({ path: entry.fullPath, file });
      } else if (entry.isDirectory && depth < 4) {
        const reader = entry.createReader();
        for (;;) {
          const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
          if (!batch.length) break;
          for (const child of batch) await walk(child, depth + 1);
        }
      }
    };
    for (const entry of roots) await walk(entry, 0);
    return picked;
  }

  function setUpDrop() {
    let depth = 0;
    const isFile = (event) => event.dataTransfer && [...event.dataTransfer.types].includes("Files");
    const accepting = () => ["landing", "setup"].includes(document.body.dataset.view);
    const mark = () => document.body.classList.toggle("is-dropping", depth > 0 && accepting());
    window.addEventListener("dragenter", (event) => {
      if (!isFile(event)) return;
      depth++;
      mark();
    });
    window.addEventListener("dragleave", (event) => {
      if (!isFile(event)) return;
      depth = Math.max(0, depth - 1);
      mark();
    });
    window.addEventListener("dragover", (event) => {
      if (isFile(event)) event.preventDefault();
    });
    window.addEventListener("drop", (event) => {
      if (!isFile(event)) return;
      event.preventDefault();
      depth = 0;
      mark();
      if (!accepting()) return;
      // The browser clears the drop after this event, so start reading right away.
      const pending = filesFromDrop(event.dataTransfer);
      pending.catch(() => {});
      attempt(async () => useFiles(await pending));
    });
  }

  /* ---------- Choosing a year ---------- */

  function openSetup(options) {
    const { library } = session;
    const years = EC.listYears(library);
    const filmsIn = (item) => item.diary || item.marked;
    const preferred = years.find((item) => filmsIn(item) >= MIN_DEFAULT_YEAR_FILMS) || years[0];
    let selected = years.find((item) => item.year === session.year) || preferred;

    const extra = h("div", { class: "setup-extra" });
    const checkbox = h("input", { type: "checkbox", id: "include-marked" });
    checkbox.checked = session.includeMarked;
    const renderExtra = () => {
      if (!selected.diary) {
        extra.replaceChildren(h("p", null, `There are no diary entries for ${selected.year}, so this uses the dates you marked films as watched.`));
      } else if (selected.marked) {
        extra.replaceChildren(h("label", { class: "check", for: "include-marked" }, checkbox, h("span", null, `Also count ${EC.plural(selected.marked, "film")} you marked as watched without a diary date`)));
      } else extra.replaceChildren();
    };

    const buttons = years.map((item) =>
      h(
        "button",
        {
          type: "button",
          class: "year",
          "aria-pressed": String(item === selected),
          onclick: () => {
            selected = item;
            buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(years[index] === item)));
            renderExtra();
          },
        },
        h("b", null, item.year),
        h("span", null, EC.plural(filmsIn(item), "film"))
      )
    );
    const name = h("input", { type: "text", class: "field", id: "name-input", maxlength: 30, autocomplete: "off", value: library.name });
    const title = h("h1", { tabindex: "-1" }, "Choose your year");
    renderExtra();

    find("setup").replaceChildren(
      h(
        "form",
        {
          class: "setup-inner",
          onsubmit: (event) => {
            event.preventDefault();
            library.name = name.value.trim();
            session.year = selected.year;
            session.includeMarked = checkbox.checked;
            attempt(() => start(selected.year, !selected.diary || (selected.marked > 0 && checkbox.checked)));
          },
        },
        title,
        library.source === "feed" && h("p", { class: "notice" }, "This is a quick look at your most recent diary entries. For the full year, go back and use your export file."),
        h("div", { class: "years", role: "group", "aria-label": "Year" }, buttons),
        extra,
        h("label", { class: "name-label", for: "name-input" }, "Name on your wrapped"),
        name,
        h("div", { class: "setup-actions" }, h("button", { type: "submit", class: "button button-solid button-big" }, "Play my year"), h("button", { type: "button", class: "button button-line", onclick: () => openLanding() }, "Go back"))
      )
    );
    show("setup", { ...options, focus: title });
  }

  /* ---------- Countdown while details load ---------- */

  function countdownScreen(total, onSkip) {
    const number = h("span", { class: "countdown-number" }, "3");
    const status = h("p", { class: "countdown-status", role: "status" }, "Opening your year");
    const skip = h("button", { type: "button", class: "button button-line", hidden: true, onclick: onSkip }, "Start without waiting");
    const sweep = s("circle", { class: "dial-sweep", cx: 50, cy: 50, r: 23, pathLength: 100 });
    find("loading").replaceChildren(
      h(
        "div",
        { class: "countdown" },
        h(
          "div",
          { class: "countdown-dial", "aria-hidden": "true" },
          s("svg", { viewBox: "0 0 100 100" }, sweep, s("path", { class: "dial-lines", d: "M-200 50H300M50 -200V300" }), s("circle", { class: "dial-ring", cx: 50, cy: 50, r: 46 }), s("circle", { class: "dial-ring", cx: 50, cy: 50, r: 39 })),
          number
        ),
        status,
        skip
      )
    );
    const started = performance.now();
    let done = 0;
    let running = true;
    const progress = () => Math.min((performance.now() - started) / MIN_COUNTDOWN_MS, total ? done / total : 1);
    const tick = () => {
      if (!running) return;
      const value = Math.min(0.9999, progress());
      number.textContent = String(3 - Math.floor(value * 3));
      sweep.style.setProperty("--sweep", ((value * 3) % 1) * 100);
      if (performance.now() - started > SKIP_AFTER_MS) skip.hidden = false;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return {
      update(count) {
        done = count;
        status.textContent = `Finding posters and details: ${EC.formatNumber(count)} of ${EC.formatNumber(total)} films`;
      },
      stop() {
        running = false;
      },
    };
  }

  async function start(year, includeMarked) {
    const { library } = session;
    const today = new Date();
    const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const basic = EC.computeStats(library, year, { includeMarked, today: localToday });

    show("loading");
    const control = new AbortController();
    loading = control;
    let skipped = false;
    const skip = new Promise((resolve) => {
      control.signal.addEventListener("abort", resolve, { once: true });
    });
    const screen = countdownScreen(basic.films.length, () => {
      skipped = true;
      control.abort();
    });
    const minimum = new Promise((resolve) => setTimeout(resolve, EC.reducedMotion() ? 0 : MIN_COUNTDOWN_MS));
    const found = await EC.lookUpFilms(basic.films, { onProgress: screen.update, signal: control.signal });
    await Promise.race([minimum, skip]);
    screen.stop();

    // The person pressed back while this was loading.
    if (control.signal.aborted && !skipped) return;
    loading = null;

    const details = new Map(library.details || []);
    found.forEach((value, key) => details.set(key, value));
    session.stats = EC.computeStats(library, year, { includeMarked, details, today: localToday });
    openStory({ replace: true });
  }

  /* ---------- Page setup ---------- */

  function init() {
    history.replaceState({ view: "landing" }, "");
    find("file-input").addEventListener("change", (event) => {
      const picked = [...event.target.files].map((file) => ({ path: file.webkitRelativePath || file.name, file }));
      event.target.value = "";
      attempt(() => useFiles(picked));
    });
    find("feed-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const username = find("username").value.trim().replace(/^.*letterboxd\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, "");
      if (!/^[a-z0-9_]{2,15}$/i.test(username)) {
        showError("Type your Letterboxd username. It has 2 to 15 letters, numbers or underscores.");
        return;
      }
      attempt(async () => {
        const xml = await EC.fetchFeed(username);
        session.library = EC.libraryFromFeed(xml, username);
        session.year = null;
        openSetup();
      });
    });
    find("sample-button").addEventListener("click", () => {
      attempt(async () => {
        session.library = EC.sampleLibrary();
        await start(2026, false);
      });
    });
    setUpDrop();
  }

  init();
})(globalThis);
