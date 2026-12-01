import { installChromeFake } from "./chrome-fake.mjs";

// workerd runs the packaged extension without network or host filesystem access.
export default {
  async test(_controller, env) {
    const requests = [];
    const event = Promise.withResolvers();
    globalThis.fetch = async input => {
      const url = new URL(input instanceof Request ? input.url : input);
      requests.push(url);
      if (url.pathname === "/e/") event.resolve();
      return Response.json({ status: 1 });
    };
    const { fake } = installChromeFake();
    const popup = new URL(`chrome-extension://${fake.runtime.id}/popup.html`);
    globalThis.location = new URL(env.ENTRY, popup);
    let onMessage;
    fake.runtime.onMessage.addListener = listener => { onMessage = listener; };
    await import("./dist/" + env.ENTRY);
    const reply = await new Promise(resolve => {
      onMessage({ type: "SWITCH_TO_MANAGED" }, { id: fake.runtime.id, url: popup.href }, resolve);
    });
    if (!reply?.ok) throw new Error("Packaged worker did not handle the popup action");

    // The action reports telemetry asynchronously after reading the in-memory Chrome store.
    if (env.TELEMETRY_ENABLED === "true") await Promise.race([event.promise, scheduler.wait(2000)]);
    await scheduler.wait(0);
    for (const url of requests) {
      if (url.origin !== "https://p.cqu.moe") throw new Error("unexpected telemetry origin: " + url.origin);
    }
    if (env.TELEMETRY_ENABLED === "true" && !requests.some(url => url.pathname === "/e/")) {
      throw new Error("Packaged worker did not send the expected telemetry event");
    }
    if (env.TELEMETRY_ENABLED === "false" && requests.length) {
      throw new Error("Packaged worker sent telemetry without a project token");
    }
  },
};
