// The academy's website: static files in public/, plus /where, which tells the page
// the visitor's country as Cloudflare sees it (used to show the right prices).
export default {
  async fetch(req, env) {
    if (new URL(req.url).pathname === "/where") {
      return new Response(JSON.stringify({ c: req.cf?.country || "" }), {
        headers: { "content-type": "application/json", "cache-control": "no-store" },
      });
    }
    return env.ASSETS.fetch(req);
  },
};
