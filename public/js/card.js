/*
 * The share card. Drawn on a canvas in the browser, so nothing is uploaded.
 */
(function (root) {
  "use strict";

  const EC = (root.EC = root.EC || {});
  const { h } = EC;

  const THEMES = {
    red: { label: "Red", bg: "#d3261a", ink: "#ffffff", accent: "#f6b01e" },
    gold: { label: "Gold", bg: "#f6b01e", ink: "#111111", accent: "#b81d12" },
    teal: { label: "Teal", bg: "#0b6e72", ink: "#ffffff", accent: "#f6b01e" },
    navy: { label: "Navy", bg: "#16246b", ink: "#ffffff", accent: "#ee7fa8" },
    pink: { label: "Pink", bg: "#ee7fa8", ink: "#111111", accent: "#16246b" },
    black: { label: "Black", bg: "#000000", ink: "#ffffff", accent: "#f6b01e" },
  };
  const FORMATS = {
    story: { label: "Story", width: 1080, height: 1920 },
    post: { label: "Post", width: 1080, height: 1350 },
  };
  const MARGIN = 72;
  const DISPLAY = "Anton, Impact, sans-serif";
  const BODY = '"Fira Sans", system-ui, sans-serif';

  const IMAGE_TYPE = "image/jpeg";

  const images = new Map();

  /** Which kind of device this is. Each one has its own way into the photo library. */
  function deviceKind() {
    const agent = navigator.userAgent;
    // iPads say they are a Mac, so check for a touch screen too.
    if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return "apple";
    return /Android/.test(agent) ? "android" : "computer";
  }

  function canShareImages() {
    try {
      return Boolean(navigator.canShare && navigator.canShare({ files: [new File([""], "card.jpg", { type: IMAGE_TYPE })] }));
    } catch {
      return false;
    }
  }

  function loadImage(url) {
    if (!images.has(url)) {
      images.set(
        url,
        new Promise((resolve) => {
          const image = new Image();
          const timer = setTimeout(() => resolve(null), 8000);
          image.crossOrigin = "anonymous";
          image.onload = () => {
            clearTimeout(timer);
            resolve(image);
          };
          image.onerror = () => {
            clearTimeout(timer);
            resolve(null);
          };
          image.src = url;
        })
      );
    }
    return images.get(url);
  }

  function fitText(context, text, maxWidth) {
    if (context.measureText(text).width <= maxWidth) return text;
    let short = text;
    while (short.length > 1 && context.measureText(`${short}...`).width > maxWidth) short = short.slice(0, -1);
    return `${short.trimEnd()}...`;
  }

  function wrapText(context, text, maxWidth, maxLines) {
    const lines = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && context.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
    const kept = lines.slice(0, maxLines);
    if (lines.length > maxLines) kept[maxLines - 1] = `${kept[maxLines - 1]}...`;
    return kept.map((item) => fitText(context, item, maxWidth));
  }

  /** A paper cut poster for films without artwork, close to the ones on the page. */
  function drawPaper(context, film, x, y, width, height) {
    const { colors, shape } = EC.paperFor(film);
    context.save();
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();
    context.fillStyle = colors[0];
    context.fillRect(x, y, width, height);
    context.fillStyle = colors[1];
    context.beginPath();
    if (shape % 3 === 0) context.arc(x + width * 0.62, y + height * 0.3, width * 0.3, 0, Math.PI * 2);
    else if (shape % 3 === 1) {
      context.moveTo(x + width * 0.42, y);
      context.lineTo(x + width * 0.62, y);
      context.lineTo(x + width, y + height * 0.62);
      context.lineTo(x + width * 0.1, y + height * 0.58);
    } else {
      context.rect(x + width * 0.14, y, width * 0.16, height * 0.52);
      context.rect(x + width * 0.42, y, width * 0.2, height * 0.38);
      context.rect(x + width * 0.74, y, width * 0.14, height * 0.6);
    }
    context.fill();
    context.fillStyle = colors[2];
    context.textBaseline = "alphabetic";
    context.font = `400 ${width * 0.155}px ${DISPLAY}`;
    const lines = wrapText(context, film.title, width * 0.86, 3);
    lines.forEach((line, index) => context.fillText(line, x + width * 0.07, y + height - width * 0.08 - (lines.length - 1 - index) * width * 0.2));
    context.restore();
  }

  function cardNumbers(stats) {
    const numbers = [[EC.formatNumber(stats.total), stats.total === 1 ? "film" : "films"]];
    if (stats.minutes >= 60 && stats.timedCount >= stats.unique * 0.5) numbers.push([EC.formatNumber(stats.minutes / 60), "hours"]);
    if (stats.averageRating) numbers.push([stats.averageRating.toFixed(1), "average rating"]);
    if (numbers.length < 4 && stats.streak.length > 1) numbers.push([EC.formatNumber(stats.streak.length), "days in a row"]);
    if (numbers.length < 4 && stats.fiveStar) numbers.push([EC.formatNumber(stats.fiveStar), "five star films"]);
    return numbers;
  }

  function cardLines(stats) {
    const lines = [];
    if (stats.genres.length) lines.push(["Top genre", stats.genres[0].name]);
    if (stats.directors.length && stats.directors[0].count > 1) lines.push(["Top director", stats.directors[0].name]);
    if (stats.cast.length && stats.cast[0].count > 1) lines.push(["Top actor", stats.cast[0].name]);
    lines.push(["Top month", stats.topMonth.label]);
    if (stats.topDecade) lines.push(["Top decade", stats.topDecade.label]);
    return lines.slice(0, 3);
  }

  async function drawCard(canvas, stats, state, isCurrent) {
    const theme = THEMES[state.theme];
    const { width, height } = FORMATS[state.format];
    const tall = state.format === "story";
    const inner = width - MARGIN * 2;

    await Promise.all([document.fonts.load(`400 100px Anton`), document.fonts.load(`400 40px "Fira Sans"`), document.fonts.load(`600 40px "Fira Sans"`)]).catch(() => {});
    const art = await Promise.all(
      state.picks.map((film) => {
        const url = EC.posterUrl(film.meta && film.meta.poster, "w500");
        return url ? loadImage(url) : null;
      })
    );
    if (!isCurrent()) return false;

    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.fillStyle = theme.bg;
    context.fillRect(0, 0, width, height);
    context.textBaseline = "alphabetic";

    // Heading
    let y = tall ? 150 : 104;
    context.fillStyle = theme.ink;
    context.font = `600 ${tall ? 50 : 42}px ${BODY}`;
    context.fillText(fitText(context, state.name ? `${state.name}, a year in film` : "My year in film", inner), MARGIN, y);

    // Year, as wide as the card allows
    context.font = `400 200px ${DISPLAY}`;
    const yearWidth = context.measureText(String(stats.year)).width;
    const yearSize = Math.min((200 * inner) / yearWidth, tall ? 560 : 330);
    context.font = `400 ${yearSize}px ${DISPLAY}`;
    context.fillStyle = theme.accent;
    const metrics = context.measureText(String(stats.year));
    y += metrics.actualBoundingBoxAscent + (tall ? 52 : 38);
    context.fillText(String(stats.year), MARGIN - metrics.actualBoundingBoxLeft * -1, y);

    // Posters
    y += tall ? 52 : 38;
    const gap = 20;
    const posterWidth = (inner - gap * 3) / 4;
    const posterHeight = posterWidth * 1.5;
    state.picks.forEach((film, index) => {
      const x = MARGIN + index * (posterWidth + gap);
      if (art[index]) context.drawImage(art[index], x, y, posterWidth, posterHeight);
      else drawPaper(context, film, x, y, posterWidth, posterHeight);
    });
    if (state.picks.length) y += posterHeight;

    // Big numbers
    const numbers = cardNumbers(stats).slice(0, tall ? 4 : 3);
    const perRow = tall ? 2 : 3;
    const columnWidth = inner / perRow;
    const numberSize = tall ? 150 : 110;
    context.fillStyle = theme.ink;
    numbers.forEach(([value, label], index) => {
      const x = MARGIN + (index % perRow) * columnWidth;
      const rowY = y + (tall ? 200 : 158) + Math.floor(index / perRow) * 230;
      context.font = `400 ${numberSize}px ${DISPLAY}`;
      context.fillText(value, x, rowY);
      context.font = `400 ${tall ? 38 : 34}px ${BODY}`;
      context.fillText(label, x, rowY + (tall ? 50 : 44));
    });
    y += tall ? 250 + Math.floor((numbers.length - 1) / perRow) * 230 : 202;

    // Top lines
    const lineHeight = tall ? 76 : 60;
    y += tall ? 46 : 26;
    for (const [label, value] of cardLines(stats)) {
      context.fillStyle = theme.ink;
      context.globalAlpha = 0.35;
      context.fillRect(MARGIN, y, inner, 2);
      context.globalAlpha = 1;
      y += lineHeight;
      context.font = `400 ${tall ? 38 : 34}px ${BODY}`;
      context.fillText(label, MARGIN, y - lineHeight * 0.32);
      context.font = `600 ${tall ? 42 : 36}px ${BODY}`;
      const shown = fitText(context, value, inner * 0.66);
      context.fillText(shown, MARGIN + inner - context.measureText(shown).width, y - lineHeight * 0.32);
    }

    // Footer
    context.font = `400 ${tall ? 32 : 28}px ${BODY}`;
    context.fillStyle = theme.ink;
    const site = /^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname) ? location.host : "End Credits";
    context.fillText(fitText(context, site, inner), MARGIN, height - (tall ? 84 : 44));
    return true;
  }

  function chooseFilms(stats, state, onDone) {
    let picks = [...state.picks];
    const count = h("p", { class: "dialog-note", "aria-live": "polite" });
    const done = h("button", { type: "button", class: "button button-ink" }, "Use these films");
    const update = () => {
      count.textContent = `${picks.length} of 4 chosen`;
      buttons.forEach(({ film, button }) => {
        const position = picks.indexOf(film);
        button.setAttribute("aria-pressed", String(position >= 0));
        button.disabled = position < 0 && picks.length >= 4;
      });
      done.disabled = !picks.length;
    };
    const buttons = stats.favourites.map((film) => ({
      film,
      button: h(
        "button",
        {
          type: "button",
          class: "poster-button pick",
          "aria-label": EC.filmLabel(film),
          onclick: () => {
            picks = picks.includes(film) ? picks.filter((item) => item !== film) : [...picks, film];
            update();
          },
        },
        EC.poster(film)
      ),
    }));
    const search = h("input", {
      type: "search",
      class: "field",
      placeholder: "Find a film",
      "aria-label": "Find a film",
      oninput: () => {
        const term = search.value.trim().toLowerCase();
        buttons.forEach(({ film, button }) => (button.hidden = !film.title.toLowerCase().includes(term)));
      },
    });
    const dialog = EC.openDialog(
      "dialog-list",
      "Choose films for your card",
      h("div", null, h("h2", null, "Choose up to four films"), count, search, h("div", { class: "poster-grid" }, buttons.map(({ button }) => button)), h("div", { class: "dialog-foot" }, done))
    );
    done.addEventListener("click", () => {
      dialog.close();
      onDone(picks);
    });
    update();
  }

  /** Preview, colours, size, film picker, save and share. */
  function cardStudio(stats, { compact = false } = {}) {
    // Kept on the stats object, so the story and the stats page show the same card.
    const state = (stats.card = stats.card || {
      theme: compact ? "navy" : "red",
      format: "story",
      picks: stats.favourites.slice(0, 4),
      name: stats.source === "sample" ? "" : stats.name,
    });
    const canvas = h("canvas", { class: "card-canvas", role: "img", "aria-label": `Share card for ${stats.year}` });
    const message = h("p", { class: "card-message", role: "status" });
    let version = 0;
    let blob = null;

    const device = deviceKind();
    const shareable = canShareImages();
    const fileName = () => `my-${stats.year}-in-film-${state.format}.jpg`;

    async function draw() {
      const current = ++version;
      blob = null;
      setReady(false);
      canvas.style.setProperty("--ratio", FORMATS[state.format].width / FORMATS[state.format].height);
      const drawn = await drawCard(canvas, stats, state, () => current === version);
      if (!drawn) return;
      const result = await new Promise((resolve) => canvas.toBlob(resolve, IMAGE_TYPE, 0.95));
      if (current !== version) return;
      blob = result;
      setReady(Boolean(blob));
      if (!blob) message.textContent = "This browser could not make the image. Take a screenshot instead.";
    }

    function download() {
      const url = URL.createObjectURL(blob);
      const link = h("a", { href: url, download: fileName() });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      message.textContent = device === "android" ? "Saved. Open your gallery to see it. It may be in the Downloads album." : "Saved to your downloads.";
    }

    /** For browsers inside other apps, where only a long press can save a picture. */
    function holdToSave() {
      const url = URL.createObjectURL(blob);
      const picture = h("img", { class: "hold-picture", alt: `Share card for ${stats.year}` });
      picture.src = url;
      const dialog = EC.openDialog("dialog-hold", "Save your card", h("div", null, h("h2", null, "Save your card"), h("p", { class: "dialog-note" }, "Press and hold the picture, then choose Save to Photos."), picture));
      dialog.addEventListener("close", () => URL.revokeObjectURL(url));
    }

    async function openShareMenu() {
      try {
        await navigator.share({ files: [new File([blob], fileName(), { type: IMAGE_TYPE })] });
      } catch (error) {
        // AbortError: the person closed the menu. InvalidStateError: the menu is already open.
        if (error.name === "AbortError" || error.name === "InvalidStateError") return;
        if (device === "apple") holdToSave();
        else message.textContent = "Sharing did not work. Save the image instead.";
      }
    }

    // A website may not write to the iPhone photo library. The share menu can, with Save Image.
    const saveWays = {
      apple: ["Save to Photos", shareable ? openShareMenu : holdToSave],
      android: ["Save to gallery", download],
      computer: ["Save image", download],
    };
    const [saveLabel, saveCard] = saveWays[device];
    const save = h("button", { type: "button", class: "button button-solid", onclick: saveCard }, saveLabel);
    const share = shareable && device !== "apple" && h("button", { type: "button", class: "button button-solid", onclick: openShareMenu }, "Share");
    if (device === "apple" && shareable) message.textContent = "Tap Save Image in the menu that opens. You can share from there too.";

    function setReady(ready) {
      save.disabled = !ready;
      if (share) share.disabled = !ready;
    }

    const choice = (legend, options, field, render) =>
      h(
        "div",
        { class: `choice choice-${field}`, role: "group", "aria-label": legend },
        Object.entries(options).map(([value, option]) =>
          h("button", { type: "button", "aria-pressed": String(state[field] === value), onclick: (event) => {
            state[field] = value;
            event.currentTarget.parentNode.querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", String(button === event.currentTarget)));
            draw();
          }, ...render(option) }, field === "format" ? option.label : null)
        )
      );

    const node = h(
      "div",
      { class: `studio${compact ? " is-compact" : ""}` },
      h("div", { class: "studio-preview" }, canvas),
      h(
        "div",
        { class: "studio-tools" },
        h("h2", { class: "headline", tabindex: "-1" }, "Share your year"),
        choice("Card colour", THEMES, "theme", (option) => ({ class: "swatch", "aria-label": option.label, title: option.label, style: { "--swatch": option.bg } })),
        choice("Card size", FORMATS, "format", () => ({ class: "size" })),
        h("div", { class: "studio-buttons" }, save, share, h("button", { type: "button", class: "button button-line", onclick: () => chooseFilms(stats, state, (picks) => {
          state.picks = picks;
          draw();
        }) }, "Change films")),
        message
      )
    );
    draw();
    return node;
  }

  EC.cardStudio = cardStudio;
})(globalThis);
