import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import feed from "../netlify/functions/feed.mjs";
import films, { pickMatch, shapeDetails } from "../netlify/functions/films.mjs";

const realFetch = globalThis.fetch;
let requests = [];

beforeEach(() => {
  requests = [];
  process.env.TMDB_API_KEY = "short-key";
});
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.TMDB_API_KEY;
});

const fake = (answer) => {
  globalThis.fetch = async (url, options) => {
    requests.push({ url: new URL(url), options });
    return answer(new URL(url));
  };
};
const post = (body) => films(new Request("https://site.test/api/films", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
const get = (user) => feed(new Request(`https://site.test/api/feed?user=${encodeURIComponent(user)}`));

test("films: finds a film and keeps the order", async () => {
  fake((url) => {
    if (url.pathname === "/3/search/movie") return Response.json({ results: url.searchParams.get("query") === "Heat" ? [{ id: 7, title: "Heat", release_date: "1995-12-15" }] : [] });
    if (url.pathname === "/3/search/tv") return Response.json({ results: [] });
    return Response.json({ id: 7, runtime: 170, genres: [{ name: "Crime" }], credits: { crew: [{ job: "Director", name: "Michael Mann" }, { job: "Writer", name: "Michael Mann" }], cast: [] } });
  });
  const response = await post({ films: [{ title: "Unknown film", year: 2001 }, { title: "Heat", year: 1995 }] });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.films[0], null);
  assert.deepEqual([data.films[1].id, data.films[1].runtime, data.films[1].directors], [7, 170, [{ name: "Michael Mann", photo: null }]]);
  assert.equal(requests[0].url.searchParams.get("api_key"), "short-key");
});

test("films: long keys are sent as a token, never in the address", async () => {
  process.env.TMDB_API_KEY = "x".repeat(200);
  fake(() => Response.json({ results: [] }));
  await post({ films: [{ title: "Token test", year: 2001 }] });
  assert.equal(requests[0].url.searchParams.has("api_key"), false);
  assert.match(requests[0].options.headers.Authorization, /^Bearer x+$/);
});

test("films: clear answers for missing keys, bad keys and bad requests", async () => {
  fake(() => new Response("{}", { status: 401 }));
  assert.equal((await (await post({ films: [{ title: "Key test", year: 2001 }] })).json()).code, "bad_key");
  for (const body of ["not json", {}, { films: [] }, { films: [{ title: "" }] }, { films: Array(11).fill({ title: "a" }) }]) {
    assert.equal((await post(body)).status, 400);
  }
  delete process.env.TMDB_API_KEY;
  assert.equal((await (await post({ films: [{ title: "a" }] })).json()).code, "no_key");
  assert.equal((await films(new Request("https://site.test/api/films"))).status, 405);
});

test("films: picks the right match", () => {
  const results = [
    { id: 1, title: "Heat", release_date: "1986-11-13", popularity: 90 },
    { id: 2, title: "Heat", release_date: "1995-12-15", popularity: 10 },
    { id: 3, title: "The Heat", release_date: "2013-06-27", popularity: 99 },
  ];
  assert.equal(pickMatch(results, "Heat", 1995).id, 2);
  assert.equal(pickMatch([{ id: 4, title: "Amélie", original_title: "Le Fabuleux Destin d'Amélie Poulain", release_date: "2001-04-25" }], "Amelie", 2001).id, 4);
  assert.equal(pickMatch([{ id: 5, title: "Something else", release_date: "1960-01-01" }], "Heat", 1995), null);
  assert.equal(pickMatch([], "Heat", 1995), null);
});

test("films: missing fields get safe values", () => {
  assert.deepEqual(shapeDetails({ id: 1 }, false), { id: 1, poster: null, runtime: null, genres: [], directors: [], cast: [], countries: [], language: null, score: 0, votes: 0 });
});

test("feed: passes on the feed and explains problems", async () => {
  fake(() => new Response("<?xml version='1.0'?><rss></rss>"));
  const good = await get("Some_User1");
  assert.equal(good.status, 200);
  assert.match((await good.json()).xml, /<rss>/);
  assert.equal(requests[0].url.href, "https://letterboxd.com/some_user1/rss/");

  assert.equal((await (await get("../../etc")).json()).code, "not_found");
  assert.equal(requests.length, 1, "bad names never reach Letterboxd");
  fake(() => new Response("", { status: 404 }));
  assert.equal((await (await get("nobody")).json()).code, "not_found");
  fake(() => new Response("", { status: 403 }));
  assert.equal((await (await get("someone")).json()).code, "blocked");
  fake(() => {
    throw new Error("offline");
  });
  assert.equal((await get("someone")).status, 502);
});
