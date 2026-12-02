import { expect, test } from "@playwright/test";

test("bot conversation displays deliveries and generic run state", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("zakura-bot.settings.v1", JSON.stringify({ zakuraBaseUrl: location.origin, authToken: "test-token", useMockChannel: false })));
  let emit: (event: object) => void = () => { throw new Error("channel not connected"); };
  await page.routeWebSocket("**/api/zakurabot/ws", socket => {
    emit = event => socket.send(JSON.stringify(event));
    socket.onMessage(raw => { if (JSON.parse(String(raw)).type === "hello") emit({ type: "ready", protocol: 1, agents: [{ id: "one", name: "Scout", status: "idle" }] }); });
  });
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Message Scout", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Scout[.,]/ })).toBeVisible();
  const transcript = page.getByTestId("chat-transcript");
  const reply = (messageId: string, text: string) => emit({ type: "chat_reply", agentId: "one", messageId, createdAt: Date.now(), payload: { text } });
  reply("bot:run", "Internal final");
  reply("bot:run:call", "Delivered");
  await expect(transcript.getByText("Delivered", { exact: true })).toBeVisible();
  await expect(transcript.getByText("Internal final", { exact: true })).toHaveCount(0);
  const received = page.getByTestId("message-bot:run:call");
  await expect(received.getByTestId("sender-avatar-bot:run:call")).toHaveCount(0);
  await expect(page.getByTestId("bubble-bot:run:call").getByTestId("sender-avatar-bot:run:call")).toHaveCount(0);
  emit({type:"message",message:{id:"mine",agentId:"one",role:"user",kind:"text",text:"My message",createdAt:Date.now()}});
  await expect(transcript.getByText("My message", {exact:true})).toBeVisible();
  await expect(page.getByTestId("message-mine").locator('[data-testid^="sender-avatar-"]')).toHaveCount(0);
  emit({ type: "typing", agentId: "one", active: true });
  await expect(transcript.getByLabel("正在思考…")).toBeVisible();
  emit({ type: "typing", agentId: "one", active: true, executing: true });
  await expect(transcript.getByLabel("正在执行…")).toBeVisible();
  emit({type:"chat_reply", agentId:"one",messageId:"bot:run:second",createdAt:Date.now(),streaming:true,payload:{text:"private partial"}});
  emit({type:"message_delta",agentId:"one",messageId:"bot:run:second",delta:" reply"});
  await expect(page.getByText("private partial reply", {exact:true})).toHaveCount(0);
  emit({type:"message_done",agentId:"one",messageId:"bot:run:second"});
  await expect(transcript.getByText("private partial reply", {exact:true})).toBeVisible();
  await expect(transcript.getByLabel("正在执行…")).toBeVisible();
  emit({ type: "typing", agentId: "one", active: false });
  await expect(transcript.getByLabel("正在执行…")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Copy message|Retry message|Stop generating/ })).toHaveCount(0);
  await page.setViewportSize({width: 390, height: 844});
  await page.getByRole("button", { name: /^Scout[.,]/ }).click();
  const short = "收到，我来处理。";
  const link = "https://example.test/" + "attachment".repeat(10);
  reply("bot:run:short", short);
  reply("bot:run:link", `资料链接\n${link}`);
  const shortText = page.getByTestId("bubble-bot:run:short").getByTestId("bot-message-text");
  await expect(shortText).toBeVisible();
  expect(await shortText.evaluate(el => el.getBoundingClientRect().height)).toBeLessThan(30);
  const longText = page.getByTestId("bubble-bot:run:link").getByTestId("bot-message-text");
  expect(await longText.textContent()).toBe(`资料链接\n${link}`);
  expect(await longText.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await shortText.evaluate(el => getComputedStyle(el).userSelect)).toBe("none");
  const bounds = await shortText.boundingBox();
  await page.mouse.move(bounds!.x + 6, bounds!.y + 6);
  await page.mouse.down();
  try { await expect(page.getByRole("button", {name:"复制",exact:true})).toBeVisible(); }
  finally { await page.mouse.up(); }
  await page.getByRole("button",{name:"回复",exact:true}).click();
  await expect(page.getByRole("textbox",{name:"Message Scout",exact:true})).toHaveValue(`> ${short}\n\n`);
  await page.screenshot({path: "test-results/bot-conversation-390.png"});
});
