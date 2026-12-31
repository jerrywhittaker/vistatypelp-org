/* VistaType LP website — asks GitHub which release is the newest.
 *
 * The front page needs to know the current version, and it asks this file, at
 * /latest-release.json, rather than asking GitHub itself. This runs on
 * Cloudflare's computers, not in the reader's browser. GitHub limits how often
 * one internet address may ask, and a whole school can share one address, so
 * the answer is fetched once here, kept for fifteen minutes, and handed to
 * everyone who comes by in the meantime.
 *
 * Every other address on the site is an ordinary file from public/ and never
 * comes through here. wrangler.jsonc is what says so.
 */

const GITHUB = 'https://api.github.com/repos/jerrywhittaker/vistatype-lp/releases/latest';

const KEEP_ANSWER = 15 * 60;   /* seconds */
const KEEP_FAILURE = 60;       /* do not pester GitHub when it is refusing */
const PATIENCE = 3000;         /* milliseconds to wait for GitHub */

function reply(body, seconds) {
  return new Response(JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=' + seconds,
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

async function askGitHub() {
  try {
    const answer = await fetch(GITHUB, {
      headers: {
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'latest-release-lookup'   /* GitHub refuses a request with none */
      },
      signal: AbortSignal.timeout(PATIENCE)
    });
    if (!answer.ok) { throw new Error('GitHub answered ' + answer.status); }

    /* Pass along only what the page uses. */
    const release = await answer.json();
    return reply({
      tag_name: release.tag_name,
      published_at: release.published_at,
      html_url: release.html_url,
      assets: release.assets.map((file) => ({
        name: file.name,
        browser_download_url: file.browser_download_url
      }))
    }, KEEP_ANSWER);
  } catch (problem) {
    console.log('Release lookup failed: ' + problem.message);
    /* Sent as an ordinary answer, because Cloudflare does not reliably keep one
       marked as an error. The page sees there is no release in it. */
    return reply({ error: 'GitHub did not give a usable answer.' }, KEEP_FAILURE);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== '/latest-release.json') {
      return env.ASSETS.fetch(request);
    }

    /* Anything after a ? is dropped, so nobody can force a fresh lookup by
       making up addresses. */
    const key = new Request(url.origin + url.pathname);
    let answer = await caches.default.match(key);
    if (!answer) {
      answer = await askGitHub();
      ctx.waitUntil(caches.default.put(key, answer.clone()));
    }

    /* The reader's own browser is told not to keep a copy of its own. The
       fifteen minutes here is the whole of the delay after a release. */
    answer = new Response(answer.body, answer);
    answer.headers.set('Cache-Control', 'no-store');
    return answer;
  }
};
