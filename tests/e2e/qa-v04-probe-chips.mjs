// QA v0.4 helper: what search filter chips YouTube renders now, and is any "Shorts" text visible.
import { launch, consent, sleep, closeWelcome } from "./harness.mjs";
const ARM = process.env.ARM || "ext";
const ctx = await launch({ name: `qa-v04-chips-${ARM}`, extension: ARM === "ext" });
if (ARM === "ext") await closeWelcome(ctx);
const page = ctx.context.pages()[0] || (await ctx.context.newPage());
for (const q of ["swiftui navigation stack tutorial", "minecraft", "funny cats", "how to tie a tie"]) {
  await page.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, { waitUntil: "domcontentloaded" });
  await consent(page);
  await sleep(6000);
  const r = await page.evaluate(() => {
    const vis = (n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden" && n.getBoundingClientRect().height > 0;
    const chipTags = {};
    for (const n of document.querySelectorAll("yt-chip-cloud-chip-renderer, chip-view-model, chip-shape, yt-chip-cloud-renderer, ytd-feed-filter-chip-bar-renderer, ytd-search-header-renderer, yt-search-filter-options-dialog-view-model")) chipTags[n.tagName.toLowerCase()] = (chipTags[n.tagName.toLowerCase()] || 0) + 1;
    const walker = document.createTreeWalker(document.querySelector("ytd-page-manager") || document.body, NodeFilter.SHOW_TEXT);
    const shortsText = [];
    while (walker.nextNode()) {
      const t = walker.currentNode.textContent.trim();
      if (/^shorts$/i.test(t)) { const el = walker.currentNode.parentElement; if (el && vis(el)) shortsText.push(el.closest("[class],[id]")?.outerHTML.slice(0, 160)); }
    }
    const chips = [...document.querySelectorAll("chip-view-model, yt-chip-cloud-chip-renderer")].map((n) => ({ tag: n.tagName.toLowerCase(), text: n.textContent.trim().slice(0, 30), vis: vis(n) }));
    return { chipTags, chips: chips.slice(0, 12), shortsText: shortsText.slice(0, 5) };
  });
  console.log(q, JSON.stringify(r));
}
await ctx.context.close();
