// The story keeps its shape: a quest's things only go out once someone asks
// for them, finding them uses them up, and the town's story carries over
// from one shift to the next instead of resetting with every crash.
import {
  launchBrowser,
  collectProblems,
  startGame,
  finish,
} from "./helpers.mjs";

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1000, height: 750 } });
const problems = [];
collectProblems(page, problems);

const started = await startGame(page);

// --- Nothing to find until Nandi asks ---
const before = await page.evaluate(() => ({
  rope: window.__cm.getItems().filter((i) => i.id === "rope").length,
}));

// --- Ride up to Nandi, read her lines, accept ---
await page.evaluate(() => {
  const cm = window.__cm;
  cm.player.setInvulnerable(1e9);
  const nandi = cm.getNpcs().find((n) => n.id === "nandi");
  cm.player.x = nandi.x + 40;
  cm.player.y = nandi.y;
});
await page.waitForTimeout(700);
for (let i = 0; i < 12; i++) {
  const nextBtn = await page.$("#dialog-next-btn");
  if (!nextBtn) break;
  await nextBtn.click();
  await page.waitForTimeout(250);
}
await page.evaluate(() => {
  [...document.querySelectorAll(".dialog-choice")]
    .find((b) => b.textContent.includes("Accept"))
    ?.click();
});
await page.waitForTimeout(300);

const accepted = await page.evaluate(() => ({
  rope: window.__cm.getItems().filter((i) => i.id === "rope" && i.text).length,
  saved: window.__cm.getQuestProgress().accepted,
}));

// --- Hand over the rope: the quest finishes and the rope is used up ---
const done = await page.evaluate(async () => {
  const cm = window.__cm;
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  cm.player.x = 40;
  cm.player.y = 1000;
  cm.player.inventory = { ...(cm.player.inventory || {}), rope: 2 };
  await frame();
  await frame();
  await frame();
  const nandi = cm.getNpcs().find((n) => n.id === "nandi");
  const kagiso = cm.getNpcs().find((n) => n.id === "kagiso");
  return {
    completed: !!nandi.currentQuest.completed,
    ropeLeft: cm.player.inventory.rope,
    kagisoVisible: kagiso.visible,
    saved: cm.getQuestProgress().completed,
  };
});

// --- A new shift: the story picks up where it was ---
const restarted = await startGame(page);
const after = await page.evaluate(() => {
  const cm = window.__cm;
  const nandi = cm.getNpcs().find((n) => n.id === "nandi");
  const kagiso = cm.getNpcs().find((n) => n.id === "kagiso");
  const lerato = cm.getNpcs().find((n) => n.id === "lerato");
  return {
    nandiDone: nandi.completedQuests.includes("mystery_bell_fragments"),
    kagisoVisible: kagiso.visible,
    ropeOut: cm.getItems().filter((i) => i.id === "rope").length,
    leratoHeard: (lerato.dialogQueue[0] || "").includes("bell rope"),
  };
});

await browser.close();

const ok =
  started &&
  before.rope === 0 &&
  accepted.rope === 2 &&
  accepted.saved.includes("mystery_bell_fragments") &&
  done.completed &&
  done.ropeLeft === 0 &&
  done.kagisoVisible &&
  done.saved.includes("mystery_bell_fragments") &&
  restarted &&
  after.nandiDone &&
  after.kagisoVisible &&
  after.ropeOut === 0 &&
  after.leratoHeard &&
  problems.length === 0;

finish("progress", ok, { started, before, accepted, done, restarted, after, problems });
