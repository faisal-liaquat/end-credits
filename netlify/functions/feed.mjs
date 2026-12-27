/*
 * GET /api/feed?user=name
 * Passes on the public RSS feed of a Letterboxd member. The browser cannot read
 * the feed directly because Letterboxd does not allow requests from other sites.
 */
const USERNAME = /^[a-z0-9_]{2,15}$/i;

const reply = (body, status, cacheControl = "no-store") =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cacheControl },
  });

export default async function handler(request) {
  if (request.method !== "GET") return reply({ code: "method" }, 405);
  const user = new URL(request.url).searchParams.get("user") || "";
  if (!USERNAME.test(user)) return reply({ code: "not_found" }, 404);

  try {
    const response = await fetch(`https://letterboxd.com/${user.toLowerCase()}/rss/`, {
      headers: { Accept: "application/rss+xml, application/xml;q=0.9", "User-Agent": "EndCredits/1.0 (RSS reader)" },
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 404) return reply({ code: "not_found" }, 404);
    if (!response.ok) return reply({ code: "blocked" }, 502);
    const xml = await response.text();
    if (!xml.includes("<rss")) return reply({ code: "blocked" }, 502);
    return reply({ xml }, 200, "public, max-age=300");
  } catch {
    return reply({ code: "blocked" }, 502);
  }
}

export const config = { path: "/api/feed" };
