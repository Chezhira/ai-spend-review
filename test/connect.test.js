// Run the actual React view and TensorPass SDK. Only the external wallet is simulated.
import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { build } from "vite";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { drafting, review, sample, instructions } from "../src/finance.js";
test("AI Connect sends a fresh preview, handles credit failure and isolates drafts", async () => {
  const dir = await mkdtemp("./.tmp-test-");
  const dom = new JSDOM('<div id="root"></div>', {
    url: "https://demo.example/",
    pretendToBeVisual: true,
  });
  try {
    for (const k of [
      "window",
      "document",
      "navigator",
      "sessionStorage",
      "localStorage",
      "location",
      "HTMLElement",
      "Element",
      "MutationObserver",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "history",
    ])
      Object.defineProperty(globalThis, k, {
        configurable: true,
        value: dom.window[k],
      });
    const requests = [];
    const link = { connected: true, providerName: "Simulated", model: "test" };
    globalThis.aiwallet = window.aiwallet = {
      isAIWallet: true,
      host: "extension",
      onLink: () => () => {},
      request: async (method, params, onEvent) => {
        if (method !== "chat") return link;
        requests.push(structuredClone(params.messages));
        if (requests.length === 1)
          throw Object.assign(Error("No credits"), {
            code: "account_no_credit",
            status: 402,
          });
        const content = "Incorrect claim for rejection test: $300 disputed.";
        onEvent({ kind: "text", delta: content });
        return {
          message: { role: "assistant", content },
          finishReason: "stop",
          model: "test",
        };
      },
    };
    const bundle = await build({
      configFile: false,
      logLevel: "error",
      build: { ssr: "src/main.jsx", write: false, minify: false },
    });
    await writeFile(
      dir + "/view.mjs",
      bundle.output.find((x) => x.isEntry).code,
    );
    await import("." + dir + "/view.mjs");
    const find = (t) =>
      [...document.querySelectorAll("button")].find((b) => b.textContent === t);
    async function until(fn) {
      for (let i = 0; i < 150; i++) {
        if (fn()) return;
        await sleep(12);
      }
      throw Error(
        "Missing " + fn + " in " + document.body.textContent.slice(-650),
      );
    }
    async function click(t) {
      await until(() => find(t));
      find(t).click();
    }
    await click("Draft supplier query");
    await click("Generate draft");
    await until(() => document.body.textContent.includes("in AI Wallet"));
    await click("Try again");
    await until(() =>
      document.querySelector("textarea")?.value.includes("$300 disputed"),
    );
    assert.ok(find("Copy draft").disabled);
    assert.match(document.body.textContent, /Check the draft before copying/);
    await click("Discard");
    await click("Generate draft");
    await until(() => requests.length === 3);
    const expected = [
      { role: "system", content: instructions },
      { role: "user", content: drafting(review(sample()), "supplier").prompt },
    ];
    for (const messages of requests) {
      assert.equal(messages.length, 2);
      assert.equal(messages[0].role, "system");
      // The SDK wraps our visible instruction with its own safety text.
      assert.ok(messages[0].content.includes(instructions));
      assert.doesNotMatch(
        messages[0].content,
        /disputed|INV-11|Example AI|2026-11/,
      );
      assert.deepEqual(messages[1], expected[1]);
    }
    assert.equal(document.querySelector(".status").textContent, "On hold");
    assert.equal(document.querySelector(".totals .amber").textContent, "$120");
  } finally {
    dom.window.close();
    await rm(dir, { recursive: true, force: true });
  }
});
