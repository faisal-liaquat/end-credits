/*
 * Looks up posters, genres, directors, cast and runtimes through our own
 * /api/films function. Results are kept in this browser to make the next visit
 * fast. The site still works when the function is missing.
 */
(function (root) {
  "use strict";

  const EC = (root.EC = root.EC || {});

  const CACHE_KEY = "end-credits:films:v1";
  const CACHE_LIMIT = 4000;
  const BATCH_SIZE = 10;
  const PARALLEL = 2;
  const REQUEST_TIMEOUT = 25000;

  function loadCache() {
    try {
      return new Map(Object.entries(JSON.parse(localStorage.getItem(CACHE_KEY)) || {}));
    } catch {
      return new Map();
    }
  }

  function saveCache(cache) {
    try {
      const recent = [...cache.entries()].slice(-CACHE_LIMIT);
      localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(recent)));
    } catch {
      // Storage can be full or turned off. The site works without it.
    }
  }

  async function requestBatch(batch, signal) {
    const timeout = new AbortController();
    const cancel = () => timeout.abort();
    const timer = setTimeout(cancel, REQUEST_TIMEOUT);
    signal.addEventListener("abort", cancel, { once: true });
    try {
      const response = await fetch("/api/films", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ films: batch.map(({ title, year, tmdb }) => ({ title, year, id: tmdb })) }),
        signal: timeout.signal,
      });
      if (response.status === 404 || response.status === 405) return { fatal: true };
      if (!response.ok) return { failed: true };
      if (!(response.headers.get("content-type") || "").includes("json")) return { fatal: true };
      const data = await response.json();
      if (data.code === "no_key" || data.code === "bad_key") return { fatal: true };
      return Array.isArray(data.films) ? { films: data.films } : { failed: true };
    } catch {
      return { failed: true };
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
    }
  }

  /**
   * @param {{key: string, title: string, year: number|null, tmdb: number|null}[]} films
   * @param {{ onProgress?: (done: number, total: number) => void, signal: AbortSignal }} options
   * @returns {Promise<Map<string, object>>} film key to details
   */
  async function lookUpFilms(films, { onProgress = () => {}, signal }) {
    const cache = loadCache();
    const found = new Map();
    const missing = [];
    for (const film of films) {
      const saved = cache.get(film.key);
      if (saved) found.set(film.key, saved);
      else missing.push(film);
    }

    let done = films.length - missing.length;
    onProgress(done, films.length);
    if (!missing.length || !/^https?:$/.test(location.protocol)) return found;

    const batches = [];
    for (let i = 0; i < missing.length; i += BATCH_SIZE) batches.push(missing.slice(i, i + BATCH_SIZE));

    let stop = false;
    let failures = 0;
    const worker = async () => {
      while (batches.length && !stop && !signal.aborted) {
        const batch = batches.shift();
        let result = await requestBatch(batch, signal);
        if (result.failed && !signal.aborted) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          result = await requestBatch(batch, signal);
        }
        if (result.fatal) stop = true;
        else if (result.failed) {
          failures++;
          if (failures >= 3) stop = true;
        } else {
          result.films.forEach((details, index) => {
            if (!details || !batch[index]) return;
            found.set(batch[index].key, details);
            cache.set(batch[index].key, details);
          });
        }
        done += batch.length;
        onProgress(done, films.length);
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    saveCache(cache);
    return found;
  }

  /** Get the public feed for a username. */
  async function fetchFeed(username) {
    let response;
    try {
      response = await fetch(`/api/feed?user=${encodeURIComponent(username)}`);
    } catch {
      throw new EC.UserError("We could not connect. Check your internet and try again.");
    }
    const isJson = (response.headers.get("content-type") || "").includes("json");
    const data = isJson ? await response.json().catch(() => ({})) : {};
    if (response.ok && data.xml) return data.xml;
    if (data.code === "not_found") throw new EC.UserError(`There is no Letterboxd member called ${username}. Check the spelling.`);
    throw new EC.UserError("Letterboxd did not answer. Use your export file instead. It also gives you the full year.");
  }

  const posterUrl = (path, size) => (/^\/[\w.-]+$/.test(path || "") ? `https://image.tmdb.org/t/p/${size}${path}` : "");

  Object.assign(EC, { lookUpFilms, fetchFeed, posterUrl });
})(globalThis);
