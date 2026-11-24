import { launch, reporter, consent, sleep, until, closeWelcome, settingsApi, finish } from "./harness.mjs";

const { check, save } = reporter();
const ctx = await launch({ name: "v05-replies", width: 1280, height: 900 });
const { context } = ctx;
await closeWelcome(ctx);
const page = context.pages()[0] || (await context.newPage());
const { preset } = settingsApi(ctx);
const VIDEO = process.env.REPLIES_VIDEO || "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const EXPAND = "ytd-comment-replies-renderer :is(#more-replies, #more-replies-sub-thread) button";

const state = () =>
  page.evaluate(() => {
    const vis = (n) => Boolean(n) && n.getClientRects().length > 0 && n.getBoundingClientRect().height > 0 && getComputedStyle(n).visibility !== "hidden";
    const comments = document.querySelector("ytd-comments#comments");
    return {
      path: location.pathname,
      shortsHidden: !document.documentElement.hasAttribute("data-er-show-shorts"),
      button: vis(document.getElementById("er-comments")),
      comments: vis(comments),
      threads: [...document.querySelectorAll("ytd-comment-thread-renderer")].filter(vis).length,
    };
  });

async function repliesOn(label) {
  const before = await state();
  if (before.button) {
    await page.locator("#er-comments").scrollIntoViewIfNeeded().catch(() => {});
    await page.locator("#er-comments").click({ timeout: 8000 }).catch(() => {});
  }
  const t0 = Date.now();
  let s = await state();
  while (s.threads === 0 && Date.now() - t0 < 30000) {
    await page.locator("ytd-comments#comments").scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
    await page.mouse.wheel(0, 600);
    await sleep(1000);
    s = await state();
  }
  const thread = await page.evaluate((sel) => {
    const vis = (n) => n.getClientRects().length > 0 && n.getBoundingClientRect().height > 0;
    for (const t of document.querySelectorAll("ytd-comment-thread-renderer")) {
      const b = [...t.querySelectorAll(sel)].find(vis);
      if (b) {
        document.querySelectorAll("[data-qa-thread]").forEach((n) => n.removeAttribute("data-qa-thread"));
        t.setAttribute("data-qa-thread", "");
        b.setAttribute("data-qa-expand", "");
        return { label: b.getAttribute("aria-label") };
      }
    }
    return null;
  }, EXPAND);
  if (!thread) return { label, before, after: s, thread: null };
  await page.locator("[data-qa-expand]").scrollIntoViewIfNeeded().catch(() => {});
  await page.locator("[data-qa-expand]").click({ timeout: 8000 }).catch(() => {});
  const { value: replies } = await until(
    () =>
      page.evaluate(() => {
        const t = document.querySelector("[data-qa-thread]");
        const all = t ? [...t.querySelectorAll("ytd-comment-replies-renderer :is(ytd-comment-view-model, ytd-comment-renderer)")] : [];
        const shown = all.filter((n) => n.getClientRects().length > 0 && n.getBoundingClientRect().height > 20 && getComputedStyle(n).visibility !== "hidden" && (n.querySelector("#content-text")?.textContent || "").trim().length > 0);
        return { total: all.length, visible: shown.length, firstHeight: shown[0] ? Math.round(shown[0].getBoundingClientRect().height) : 0 };
      }),
    (r) => r.visible > 0,
    15000,
    500,
  );
  return { label, before, after: await state(), thread, replies };
}

const verdict = (r) => Boolean(r.thread) && r.replies.visible > 0 && r.after.shortsHidden;
const detail = (r) => (r.thread ? r : `precondition: no thread with replies on the page; ${JSON.stringify(r)}`);

await page.goto(VIDEO, { waitUntil: "domcontentloaded" });
await consent(page);
await page.waitForSelector("#er-comments", { timeout: 20000 }).catch(() => {});
await sleep(2000);
const def = await repliesOn("default");
check("E4 replies, default settings (Shorts and comments hidden): Show comments → expand the first thread with replies → a reply renders visibly", def.thread ? verdict(def) && def.before.button && !def.before.comments : null, detail(def));

await preset("shorts");
await sleep(500);
await page.goto(VIDEO, { waitUntil: "domcontentloaded" });
await page.waitForSelector("ytd-comments#comments", { state: "attached", timeout: 20000 }).catch(() => {});
await sleep(3000);
const shorts = await repliesOn("just hide shorts");
check("E4 replies, Just hide Shorts (comments shown, no Show comments button): expand the first thread with replies → a reply renders visibly", shorts.thread ? verdict(shorts) && !shorts.before.button : null, detail(shorts));

await preset("ask");
await sleep(500);
await page.goto("https://www.youtube.com/@mkbhd/posts", { waitUntil: "domcontentloaded" });
await page.waitForSelector('a[href*="/post/"]', { timeout: 20000 }).catch(() => {});
const postHref = await page.evaluate(() => document.querySelector('a[href*="/post/"]')?.getAttribute("href") ?? null);
if (!postHref) check("E4 replies on a post page (/post/<id>), default settings, best effort", null, "precondition: no /post/ link on the channel's Posts tab");
else {
  await page.goto(new URL(postHref, "https://www.youtube.com").href, { waitUntil: "domcontentloaded" });
  await sleep(3000);
  const post = await repliesOn("post");
  check("E4 replies on a post page (/post/<id>), default settings, best effort: expand the first thread with replies → a reply renders visibly", post.thread ? verdict(post) : null, post.thread ? { post: postHref, ...post } : `precondition: no thread with replies on the post page ${postHref}; ${JSON.stringify(post)}`);
}

await finish(ctx, check);
save("v05-replies.json");
await context.close();
