import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const base = process.env.TEST_URL || "http://127.0.0.1:5173";
let browser;
before(async () => {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
    headless: true,
  });
});
after(async () => {
  await browser?.close();
});
async function profile(page, name) {
  await page.goto(base);
  await page.getByRole("button", { name: "Invite your partner" }).click();
  await page.getByRole("button", { name: "Skip introduction" }).click();
  await page.getByLabel("Display name").fill(name);
  for (const input of await page.getByRole("checkbox").all())
    await input.check();
  await page
    .getByRole("button", { name: "Create profile", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Create invitation" }),
  ).toBeVisible();
}
async function stubYouTube(context) {
  // Simulate the documented IFrame API without downloading a video.
  await context.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.YT={Player:class {
        constructor(node,options){this.node=node;this.events=options.events;this.time=options.playerVars.start;this.state=5;
          node.dataset.videoId=options.videoId;node.dataset.state="5";node.dataset.time=String(this.time);
          node.addEventListener("fixtureerror",()=>this.events.onError());
          setTimeout(()=>this.events.onReady({target:this}),0);}
        getPlayerState(){return this.state;}
        getCurrentTime(){return this.time;}
        getDuration(){return 100;}
        playVideo(){this.state=1;this.node.dataset.state="1";this.events.onStateChange({data:1});}
        pauseVideo(){this.state=2;this.node.dataset.state="2";this.events.onStateChange({data:2});}
        seekTo(time){this.time=time;this.node.dataset.time=String(time);}
        destroy(){this.node.remove();}
      }};window.onYouTubeIframeAPIReady();`,
    }),
  );
}
test("Two local profiles consent, pair, customize, block and delete", async () => {
  const ctx = await browser.newContext(),
    a = await ctx.newPage(),
    b = await ctx.newPage();
  try {
    await profile(a, "Rowan");
    await a.getByRole("button", { name: "Create invitation" }).click();
    const code = await a.locator("code").innerText();
    await a.getByLabel("Have an invitation code?").fill(code);
    await a.getByRole("button", { name: "Accept invitation" }).click();
    await expect(a.getByRole("alert")).toContainText("unavailable");
    await profile(b, "Sky");
    await b.getByLabel("Have an invitation code?").fill(code);
    await b.getByRole("button", { name: "Accept invitation" }).click();
    await b.getByLabel("Space nickname").fill("Our meadow");
    await b.getByRole("button", { name: "Save shared details" }).click();
    await expect(b.getByRole("heading", { name: "Our meadow" })).toBeVisible();
    await a.getByRole("button", { name: "Close dialog" }).click();
    await expect(a.getByRole("heading", { name: "Our meadow" })).toBeVisible();
    await b.getByRole("button", { name: "Customize", exact: true }).click();
    await b
      .getByRole("checkbox", { name: "Little garden", exact: true })
      .uncheck();
    await b.getByRole("button", { name: "Save layout" }).click();
    await b.reload();
    await expect(b.getByRole("button", { name: "Visit garden" })).toHaveCount(
      0,
    );
    await b.getByRole("button", { name: "Privacy center" }).click();
    await b.getByRole("button", { name: "Block partner" }).click();
    await b.getByRole("button", { name: "Confirm block" }).click();
    await expect(b.getByRole("status")).toHaveText("Request completed.");
    await b.getByRole("button", { name: "Delete my account" }).click();
    await b.getByRole("button", { name: "Confirm delete" }).click();
    await expect(
      b.getByRole("button", { name: "Create your profile" }),
    ).toBeVisible();
  } finally {
    await ctx.close();
  }
});
test("Mobile navigation, introductions, and keyboard dismissal", async () => {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await page.goto(base);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.getByRole("link", { name: "Watch", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Watch Together" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "Invite your partner" }).click();
  for (let i = 0; i < 4; i++)
    await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByLabel("Display name")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.close();
});

test("Paired tabs exchange alerts, consent to watch and synchronize playback", async () => {
  const context = await browser.newContext();
  const a = await context.newPage(),
    b = await context.newPage();
  try {
    await profile(a, "Avery");
    await a.getByRole("button", { name: "Create invitation" }).click();
    const code = await a.locator("code").innerText();
    await profile(b, "Jules");
    await b.getByLabel("Have an invitation code?").fill(code);
    await b.getByRole("button", { name: "Accept invitation" }).click();
    await expect(
      b.getByRole("button", { name: "Save shared details" }),
    ).toBeVisible();
    await Promise.all([a.goto(base + "/chat"), b.goto(base + "/chat")]);
    await expect(a.getByText("Encrypted", { exact: true })).toBeVisible();
    await a
      .getByRole("textbox", { name: "Message", exact: true })
      .fill("Keep for partner");
    await a.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(b.getByText("Keep for partner")).toBeVisible();
    await a.getByRole("button", { name: "Message options" }).first().click();
    await a.getByRole("menuitem", { name: "Delete for me" }).click();
    await expect(a.getByText("Keep for partner")).toHaveCount(0);
    await expect(b.getByText("Keep for partner")).toBeVisible();
    await a
      .getByRole("textbox", { name: "Message", exact: true })
      .fill("Hello from Avery");
    await a.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(b.getByText("Hello from Avery")).toBeVisible();
    await a.getByRole("button", { name: "Message options" }).first().click();
    await a.getByRole("menuitem", { name: "Delete for both" }).click();
    await expect(b.getByText("Hello from Avery")).toHaveCount(0);
    await a.getByRole("button", { name: "Chat themes" }).click();
    await a.getByRole("button", { name: /Midnight Stars/ }).click();
    await a
      .getByRole("button", { name: /Apply Midnight Stars for both/ })
      .click();
    await a.getByRole("button", { name: "Close theme drawer" }).click();
    await expect(b.locator(".chat-workspace")).toHaveClass(/is-dark/);
    await a
      .locator(".chat-conv-header")
      .getByRole("button", { name: "Privacy center" })
      .click();
    await expect(a.locator(".chat-safety-code")).toBeVisible();
    await a
      .getByRole("button", { name: "Mark security code verified" })
      .click();
    await a.getByRole("button", { name: "Close privacy center" }).click();
    await expect(a.getByText("Verified")).toBeVisible();
    await b.getByRole("button", { name: "Notifications" }).click();
    await a.getByRole("button", { name: "Thinking of You" }).click();
    await expect(
      b.getByRole("dialog").getByText("Thinking of you", { exact: true }),
    ).toBeVisible();
    await Promise.all([a.goto(base + "/watch"), b.goto(base + "/watch")]);
    await a
      .getByLabel("Video URL", { exact: true })
      .fill("https://example.test/video.mp4");
    await a.getByLabel("Watchlist title").fill("Movie night");
    await a.getByRole("button", { name: "Save to watchlist" }).click();
    await expect(b.getByText("Movie night")).toBeVisible();
    await b.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(b.locator(".watch-list li")).toHaveCount(0);
    await expect(a.locator(".watch-list li")).toHaveCount(0, {
      timeout: 10000,
    });
    const file = new URL("./fixtures/sync.mp4", import.meta.url);
    const filePath = decodeURIComponent(file.pathname);
    const mp4 = readFileSync(filePath);
    await context.route("https://example.test/sync.mp4", (route) => {
      const range = route.request().headers().range;
      if (range) {
        const [startStr, endStr] = range.replace(/bytes=/, "").split("-");
        const start = Number(startStr) || 0;
        const end = endStr ? Number(endStr) : mp4.length - 1;
        return route.fulfill({
          status: 206,
          headers: {
            "Content-Type": "video/mp4",
            "Accept-Ranges": "bytes",
            "Content-Range": `bytes ${start}-${end}/${mp4.length}`,
          },
          body: mp4.subarray(start, end + 1),
        });
      }
      return route.fulfill({
        status: 200,
        headers: {
          "Content-Type": "video/mp4",
          "Accept-Ranges": "bytes",
          "Content-Length": String(mp4.length),
        },
        body: mp4,
      });
    });
    await a
      .getByLabel("Video URL", { exact: true })
      .fill("https://example.test/sync.mp4");
    await a.getByRole("button", { name: "Open in room" }).click();
    await expect(a.getByRole("status")).toContainText("Ready");
    await expect(b.getByRole("status")).toContainText("Ready");
    await a.getByRole("button", { name: "Invite partner to watch" }).click();
    await expect(
      b.getByRole("button", { name: "Decline watch invite" }),
    ).toBeVisible();
    assert.equal(await a.locator("video").evaluate((el) => el.paused), true);
    await b.getByRole("button", { name: "Decline watch invite" }).click();
    await expect(
      a.getByText("Jules declined this watch invite."),
    ).toBeVisible();
    await a.getByRole("button", { name: "Invite partner to watch" }).click();
    await b.getByRole("button", { name: "Accept watch invite" }).click();
    const enable = b.getByRole("button", { name: "Enable playback here" });
    await expect(
      b.getByRole("button", { name: "Pause together" }),
    ).toBeVisible();
    if (await enable.isVisible()) await enable.click();
    await a.getByRole("button", { name: "+10 s" }).click();
    await expect
      .poll(() => b.locator("video").evaluate((el) => el.currentTime))
      .toBeGreaterThanOrEqual(10);
    await a.getByRole("button", { name: "Pause together" }).click();
    await expect(
      b.getByRole("button", { name: "Play together" }),
    ).toBeVisible();
    await expect
      .poll(() => b.locator("video").evaluate((el) => el.paused))
      .toBe(true);
    await a.locator("video").evaluate((el) => {
      el.currentTime = 24;
    });
    await expect
      .poll(() => a.locator("video").evaluate((el) => el.currentTime))
      .toBeCloseTo(24, 1);
    await a.getByRole("button", { name: "Sync to my time" }).click();
    await expect
      .poll(() => b.locator("video").evaluate((el) => el.currentTime))
      .toBeCloseTo(24, 1);
    await stubYouTube(context);
    const youtube = a.getByRole("region", { name: "YouTube Together" });
    await youtube
      .getByLabel("YouTube video link")
      .fill("https://youtu.be/AbCdEf12345?t=15");
    await youtube.getByRole("button", { name: "Load YouTube video" }).click();
    const remote = b.locator('[data-video-id="AbCdEf12345"]');
    await expect(remote).toHaveAttribute("data-time", "15");
    await b.goto(base);
    await b.getByRole("button", { name: "Notifications" }).click();
    const inbox = b.getByRole("dialog");
    await a.getByRole("button", { name: "Invite partner to watch" }).click();
    await inbox.getByRole("button", { name: "Accept watch invite" }).click();
    await expect(b).toHaveURL(/\/watch$/);
    await expect(remote).toHaveAttribute("data-state", "1");
    await a.getByRole("button", { name: "+10 s" }).click();
    await expect
      .poll(async () => Number(await remote.getAttribute("data-time")))
      .toBeGreaterThan(24);
    await a.getByRole("button", { name: "Pause together" }).click();
    await expect(remote).toHaveAttribute("data-state", "2");
    await youtube.locator("[data-video-id]").dispatchEvent("fixtureerror");
    await expect(youtube.getByRole("alert")).toContainText(
      "could not play this video inside USOO",
    );
    await expect(
      youtube.getByRole("button", { name: /countdown/i }),
    ).toHaveCount(0);
    await youtube.getByRole("button", { name: "Retry player" }).click();
    await expect(
      youtube.getByRole("button", { name: "Sync to my time" }),
    ).toBeVisible();

    const platformLink = "https://www.netflix.com/watch/123";
    await a.getByLabel("Video URL", { exact: true }).fill(platformLink);
    await a.getByRole("button", { name: "Open in room" }).click();
    await expect(b.getByRole("link", { name: "Open title" })).toHaveAttribute(
      "href",
      platformLink,
    );
    await a.getByLabel("Timestamp in your player").fill("12:34");
    await a.getByRole("button", { name: "Share timestamp" }).click();
    await expect(b.getByText("12:34", { exact: true })).toBeVisible();
    await a.getByRole("button", { name: "Invite partner to watch" }).click();
    await b.getByRole("button", { name: "Accept watch invite" }).click();
    await expect(b.getByRole("timer")).toHaveText(/^([1-9]|10)$/);
    await a.getByRole("button", { name: "Cancel countdown" }).click();
    await expect(b.getByRole("timer")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("Relationship utilities enforce mutual reveal, private cycles and mood revocation", async () => {
  const context = await browser.newContext();
  const a = await context.newPage(),
    b = await context.newPage();
  a.setDefaultTimeout(7000);
  b.setDefaultTimeout(7000);
  const close = (page) =>
    page.getByRole("button", { name: "Close dialog" }).click();
  try {
    await profile(a, "Morgan");
    await a.getByRole("button", { name: "Create invitation" }).click();
    const code = await a.locator("code").innerText();
    await profile(b, "Casey");
    await b.getByLabel("Have an invitation code?").fill(code);
    await b.getByRole("button", { name: "Accept invitation" }).click();
    await expect(
      b.getByRole("button", { name: "Save shared details" }),
    ).toBeVisible();
    await close(a);
    await close(b);
    for (const page of [a, b])
      await page.getByRole("button", { name: "Open question" }).click();
    await a.getByLabel("Your answer").fill("A calm morning");
    await a.getByRole("button", { name: "Submit answer" }).click();
    await expect(
      a.getByText("Waiting for your partner’s answer."),
    ).toBeVisible();
    await expect(b.getByText("A calm morning")).toHaveCount(0);
    await b.getByLabel("Your answer").fill("Coffee together");
    await b.getByRole("button", { name: "Submit answer" }).click();
    await expect(a.getByText("Coffee together")).toBeVisible();
    await expect(b.getByText("A calm morning")).toBeVisible();
    await close(a);
    await close(b);
    await Promise.all([a.goto(base + "/care"), b.goto(base + "/care")]);
    for (const page of [a, b])
      await page
        .getByRole("button", { name: "Mood check-in", exact: false })
        .click();
    await a.getByRole("combobox").selectOption("Calm");
    await a.getByLabel("Notes (optional)").fill("A quiet afternoon");
    await a
      .getByRole("checkbox", { name: "Share this mood with Casey" })
      .check();
    await a.getByRole("button", { name: "Save mood" }).click();
    await expect(b.getByText("A quiet afternoon")).toBeVisible();
    await a.getByRole("button", { name: "Stop sharing" }).click();
    await expect(b.getByText("A quiet afternoon")).toHaveCount(0);
    await close(a);
    await close(b);
    for (const page of [a, b])
      await page
        .getByRole("button", { name: "Cycle tracker", exact: false })
        .click();
    await a.getByLabel("Start date").fill("2025-11-01");
    await a.getByLabel("End date").fill("2025-11-04");
    await a.getByLabel("Symptoms (optional)").fill("Test symptom");
    await a.getByRole("button", { name: "Save cycle entry" }).click();
    await expect(a.getByText("Symptoms: Test symptom")).toBeVisible();
    await expect(b.getByText("Symptoms: Test symptom")).toHaveCount(0);
    await a.getByRole("button", { name: "Clear cycle history" }).click();
    await a.getByRole("button", { name: "Confirm clear history" }).click();
    await expect(a.getByText("Symptoms: Test symptom")).toHaveCount(0);
    await Promise.all([a.goto(base), b.goto(base)]);
    await a.getByRole("button", { name: "Love Jar", exact: true }).click();
    await a.getByLabel("Note title").fill("A note");
    await a.getByLabel("Message", { exact: true }).fill("A little hello");
    await a.getByRole("button", { name: "Save note" }).click();
    await a.getByRole("button", { name: "Open a random note" }).click();
    await expect(a.getByText("A little hello")).toBeVisible();
    await close(a);
    for (const page of [a, b])
      await page
        .getByRole("button", { name: "Shared bucket list", exact: true })
        .click();
    await a.getByLabel("Goal title").fill("Make a scrapbook");
    await a.getByRole("button", { name: "Save goal" }).click();
    await expect(
      b.getByRole("heading", { name: "Make a scrapbook" }),
    ).toBeVisible();
    await b.getByRole("button", { name: "Mark complete", exact: true }).click();
    await expect(
      a.getByRole("button", { name: "Mark incomplete", exact: true }),
    ).toBeVisible();
    await close(a);
    await close(b);
    await a.getByRole("link", { name: "Our Timeline", exact: true }).first().click();
    await expect(
      a.getByRole("heading", { name: "Every story starts somewhere." }),
    ).toBeVisible();
    await a
      .getByRole("button", { name: "Create your first memory." })
      .click();
    await a.getByLabel("Memory title").fill("A morning walk");
    await a.getByLabel("Journal caption").fill("Warm tea and quiet streets.");
    await a.getByRole("button", { name: "Adventures" }).click();
    const photoPath = decodeURIComponent(
      new URL("../public/brand/icon.png", import.meta.url).pathname,
    );
    await a
      .locator('input[type="file"][accept="image/png,image/jpeg,image/webp"]')
      .setInputFiles([photoPath, photoPath]);
    await a.getByRole("button", { name: "Save memory" }).click();
    await expect(a.getByRole("img", { name: "Memory photo" })).toBeVisible();
    await a.getByRole("tab", { name: "Scrapbook" }).click();
    await a.getByRole("button", { name: /A morning walk/ }).click();
    await expect(
      a.getByRole("dialog", { name: "A morning walk" }),
    ).toBeVisible();
    await a.getByRole("button", { name: "Close memory details" }).click();
    await a.getByRole("tab", { name: "Timeline" }).click();
    await a.getByLabel("Search memories").fill("unmatched words");
    await expect(a.getByRole("img", { name: "Memory photo" })).toHaveCount(0);
    await a.getByLabel("Search memories").fill("");
    await a.getByRole("link", { name: "Our Space" }).first().click();
    await a.getByRole("button", { name: /Special dates/ }).click();
    await a.getByLabel("Countdown title").fill("Next meetup");
    await a.getByLabel("Target date").fill("2030-12-25");
    await a.getByRole("button", { name: "Save countdown" }).click();
    await expect(a.getByRole("heading", { name: "Next meetup" })).toBeVisible();
    await close(a);
    for (const page of [a, b])
      await page
        .getByRole("button", { name: "Open When letters", exact: true })
        .click();
    await a.getByLabel("Letter title").fill("Open on your birthday");
    await a.getByLabel("Message", { exact: true }).fill("See you then");
    await a
      .getByRole("checkbox", { name: "Share this letter with Casey" })
      .check();
    await a
      .getByLabel("Unlock date and time (optional)")
      .fill("2030-12-25T12:00");
    await a.getByRole("button", { name: "Save letter" }).click();
    await expect(
      a.getByRole("heading", { name: "Open on your birthday" }),
    ).toBeVisible();
    await b.getByRole("button", { name: "Check for unlocked letters" }).click();
    await expect(
      b.getByRole("heading", { name: "Open on your birthday" }),
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("Accepted tab sharing sends video and audio over WebRTC and stops both peers", async () => {
  const context = await browser.newContext();
  await stubYouTube(context);
  await context.addInitScript(() => {
    window.tabTestSurface = "monitor";
    window.tabTestAudio = true;
    navigator.mediaDevices.getDisplayMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 96;
      canvas.height = 64;
      const drawing = canvas.getContext("2d");
      const stream = canvas.captureStream(12);
      const track = stream.getVideoTracks()[0];
      track.getSettings = () => ({ displaySurface: window.tabTestSurface });
      let frame = 0;
      const timer = setInterval(() => {
        if (track.readyState === "ended") {
          clearInterval(timer);
          return;
        }
        drawing.fillStyle = frame++ % 2 ? "lavender" : "pink";
        drawing.fillRect(0, 0, 96, 64);
      }, 80);
      if (window.tabTestAudio) {
        const audio = new AudioContext();
        const destination = audio.createMediaStreamDestination();
        stream.addTrack(destination.stream.getAudioTracks()[0]);
      }
      window.tabTestStream = stream;
      return stream;
    };
  });
  const host = await context.newPage(),
    viewer = await context.newPage();
  host.setDefaultTimeout(8000);
  viewer.setDefaultTimeout(8000);
  try {
    await profile(host, "Sam");
    await host.getByRole("button", { name: "Create invitation" }).click();
    const code = await host.locator("code").innerText();
    await profile(viewer, "Lee");
    await viewer.getByLabel("Have an invitation code?").fill(code);
    await viewer.getByRole("button", { name: "Accept invitation" }).click();
    await expect(
      viewer.getByRole("button", { name: "Save shared details" }),
    ).toBeVisible();
    await Promise.all([
      host.goto(base + "/watch"),
      viewer.goto(base + "/watch"),
    ]);
    await host
      .getByLabel("YouTube video link")
      .fill("https://youtu.be/AbCdEf12345?t=15");
    await host.getByRole("button", { name: "Load YouTube video" }).click();
    await host.getByRole("button", { name: "Invite partner to watch" }).click();
    await viewer.getByRole("button", { name: "Accept watch invite" }).click();
    const hostYouTube = host.locator('[data-video-id="AbCdEf12345"]');
    const viewerYouTube = viewer.locator('[data-video-id="AbCdEf12345"]');
    await expect(hostYouTube).toHaveAttribute("data-state", "1");
    await expect(viewerYouTube).toHaveAttribute("data-state", "1");
    const start = host.getByRole("button", { name: "Share tab + audio" });
    await start.click();
    await expect(host.getByRole("alert")).toContainText("Choose a browser tab");
    assert.equal(
      await host.evaluate(() =>
        window.tabTestStream.getTracks().every((t) => t.readyState === "ended"),
      ),
      true,
    );
    await host.evaluate(() => {
      window.tabTestSurface = "browser";
      window.tabTestAudio = false;
    });
    await start.click();
    await expect(host.getByRole("alert")).toContainText(
      "Select Share tab audio",
    );
    await host.evaluate(() => {
      window.tabTestAudio = true;
    });
    await start.click();
    await viewer.getByRole("button", { name: "Decline tab share" }).click();
    await expect(host.getByText("Lee declined the tab share.")).toBeVisible();
    assert.equal(
      await host.evaluate(() =>
        window.tabTestStream.getTracks().every((t) => t.readyState === "ended"),
      ),
      true,
    );
    await start.click();
    await expect(
      viewer.getByRole("button", { name: "Accept tab share" }),
    ).toBeVisible();
    await expect(viewer.getByLabel("Shared browser tab")).toHaveCount(0);
    await viewer.evaluate(() => {
      const play = HTMLMediaElement.prototype.play;
      let first = true;
      HTMLMediaElement.prototype.play = function () {
        if (first && this.classList.contains("tab-share-video")) {
          first = false;
          return Promise.reject(
            new DOMException("Autoplay blocked", "NotAllowedError"),
          );
        }
        return play.call(this);
      };
    });
    await viewer.getByRole("button", { name: "Accept tab share" }).click();
    await expect(viewer).toHaveURL(/\/watch$/);
    await expect(hostYouTube).toHaveCount(0);
    await expect(viewerYouTube).toHaveCount(0);
    await expect(
      host.getByText("Room playback is paused while tab sharing is active."),
    ).toBeVisible();
    const player = viewer.getByLabel("Shared browser tab");
    await expect(player).toBeVisible({ timeout: 25000 });
    await viewer.getByRole("button", { name: "Start watching" }).click();
    await expect
      .poll(
        () =>
          player.evaluate((el) =>
            el.srcObject
              ?.getTracks()
              .map((t) => t.kind)
              .sort(),
          ),
        { timeout: 20000 },
      )
      .toEqual(["audio", "video"]);
    await expect
      .poll(() => player.evaluate((el) => el.videoWidth), { timeout: 20000 })
      .toBeGreaterThan(0);
    await host.getByRole("button", { name: "Show shared preview" }).click();
    const preview = host.getByLabel("Muted preview of the shared tab");
    await expect(preview).toBeVisible();
    assert.equal(await preview.evaluate((el) => el.muted), true);
    await viewer.getByRole("button", { name: "Request pause" }).click();
    await expect(viewer.getByText("Pause request sent.")).toBeVisible();
    const popup = host.locator('[aria-label="Pause request"]');
    await expect(popup.getByRole("alert")).toContainText(
      "Lee asked you to pause",
    );
    await popup.getByRole("button", { name: "Got it" }).click();
    await expect(popup).toHaveCount(0);
    await host.getByRole("button", { name: "Stop sharing" }).click();
    await expect(player).toHaveCount(0);
    await expect(
      host.getByRole("button", { name: "Play together", exact: true }),
    ).toBeVisible();
    await expect(
      viewer.getByRole("button", { name: "Play together", exact: true }),
    ).toBeVisible();
    await expect
      .poll(() => hostYouTube.getAttribute("data-state"))
      .not.toBe("1");
    await expect
      .poll(() => viewerYouTube.getAttribute("data-state"))
      .not.toBe("1");
    await host
      .getByRole("button", { name: "Play together", exact: true })
      .click();
    await expect(viewerYouTube).toHaveAttribute("data-state", "1");
    assert.equal(
      await host.evaluate(() =>
        window.tabTestStream.getTracks().every((t) => t.readyState === "ended"),
      ),
      true,
    );
  } finally {
    await context.close();
  }
});
