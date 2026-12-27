/*
 * POST /api/films
 * Body: { films: [{ title, year, id? }] }, up to 10 films.
 * Reply: { films: [details | null] } in the same order, or { code } when the
 * key is missing or wrong. The site then carries on without film details.
 *
 * Needs a free TMDB key in the TMDB_API_KEY environment variable. Both the
 * short "API Key" and the long "API Read Access Token" work.
 */
const API = "https://api.themoviedb.org/3";
const MAX_FILMS = 10;
const PARALLEL = 4;
const REQUEST_TIMEOUT = 6000;
const CACHE_LIMIT = 3000;

// Warm function instances keep recent answers, so popular films are not looked up twice.
const cache = new Map();

const reply = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

class KeyError extends Error {}

async function tmdb(path, params, key) {
  const url = new URL(API + path);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const headers = { Accept: "application/json" };
  if (key.length > 60) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);

  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT) });
    if (response.ok) return response.json();
    if (response.status === 401) throw new KeyError("TMDB rejected the key");
    if (response.status === 404) return null;
    if (response.status !== 429 && response.status < 500) throw new Error(`TMDB answered ${response.status}`);
    const wait = Number(response.headers.get("retry-after")) || attempt + 1;
    await new Promise((resolve) => setTimeout(resolve, Math.min(wait, 3) * 1000));
  }
  throw new Error("TMDB is busy");
}

const simplify = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^\p{L}\p{N}]/gu, "");

/** Choose the search result that is really this film, or null. */
export function pickMatch(results, title, year) {
  const wanted = simplify(title);
  let best = null;
  for (const result of results) {
    const names = [result.title, result.original_title, result.name, result.original_name].map(simplify);
    const exact = wanted !== "" && names.includes(wanted);
    const released = Number((result.release_date || result.first_air_date || "").slice(0, 4));
    const gap = year && released ? Math.abs(released - year) : null;
    if (!exact && (gap === null || gap > 1)) continue;
    if (exact && gap !== null && gap > 3) continue;
    let points = exact ? 100 : 0;
    points += gap === null ? 0 : 50 - gap * 15;
    points += Math.log10((result.popularity || 0) + 1) * 5;
    if (!best || points > best.points) best = { points, result };
  }
  return best ? best.result : null;
}

const person = ({ name, profile_path: photo }) => ({ name, photo: photo || null });

/** Keep only the fields the site uses. */
export function shapeDetails(data, isShow) {
  const credits = data.credits || {};
  return {
    id: data.id,
    poster: data.poster_path || null,
    runtime: isShow ? null : data.runtime || null,
    genres: (data.genres || []).map((genre) => genre.name),
    directors: (credits.crew || []).filter((member) => member.job === "Director").map(person),
    cast: (credits.cast || []).slice(0, 8).map(person),
    countries: (data.production_countries || []).map((country) => country.name),
    language: data.original_language || null,
    score: data.vote_average || 0,
    votes: data.vote_count || 0,
  };
}

async function findFilm({ title, year, id }, key) {
  const details = (kind, filmId) => tmdb(`/${kind}/${filmId}`, { append_to_response: "credits", language: "en-US" }, key);

  if (id) {
    const data = await details("movie", id);
    if (data) return shapeDetails(data, false);
  }
  const search = async (kind, params) => {
    const data = await tmdb(`/search/${kind}`, { query: title, language: "en-US", ...params }, key);
    return pickMatch((data && data.results) || [], title, year);
  };

  let match = year ? await search("movie", { year: String(year) }) : null;
  if (!match) match = await search("movie", {});
  if (match) {
    const data = await details("movie", match.id);
    return data ? shapeDetails(data, false) : null;
  }
  // Letterboxd also lists some mini series, which TMDB files under TV.
  const show = await search("tv", {});
  if (!show) return null;
  const data = await details("tv", show.id);
  return data ? shapeDetails(data, true) : null;
}

function readFilms(body) {
  if (!body || !Array.isArray(body.films) || !body.films.length || body.films.length > MAX_FILMS) return null;
  const films = body.films.map((film) => {
    const title = typeof film?.title === "string" ? film.title.trim().slice(0, 200) : "";
    const year = Number.isInteger(film?.year) && film.year > 1870 && film.year < 2200 ? film.year : null;
    const id = Number.isInteger(film?.id) && film.id > 0 ? film.id : null;
    return { title, year, id };
  });
  return films.every((film) => film.title) ? films : null;
}

export default async function handler(request) {
  if (request.method !== "POST") return reply({ code: "method" }, 405);
  const key = (process.env.TMDB_API_KEY || "").trim();
  if (!key) return reply({ code: "no_key" });

  const films = readFilms(await request.json().catch(() => null));
  if (!films) return reply({ code: "bad_request" }, 400);

  const results = new Array(films.length).fill(null);
  let next = 0;
  let failures = 0;
  const worker = async () => {
    while (next < films.length) {
      const index = next++;
      const film = films[index];
      const cacheKey = `${film.id || ""}|${film.title.toLowerCase()}|${film.year || ""}`;
      if (cache.has(cacheKey)) {
        results[index] = cache.get(cacheKey);
        continue;
      }
      try {
        const details = await findFilm(film, key);
        results[index] = details;
        if (details) {
          if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
          cache.set(cacheKey, details);
        }
      } catch (error) {
        if (error instanceof KeyError) throw error;
        failures++;
      }
    }
  };

  try {
    await Promise.all(Array.from({ length: PARALLEL }, worker));
  } catch {
    return reply({ code: "bad_key" });
  }
  if (failures === films.length) return reply({ code: "upstream" }, 502);
  return reply({ films: results });
}

export const config = { path: "/api/films" };
