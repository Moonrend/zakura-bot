import { expect, test } from "@playwright/test";

for (const theme of ["light", "dark"] as const) {
  test(`mobile thread controls have visible strokes in ${theme} mode`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript((theme) => localStorage.setItem("zakura-bot.settings.v1", JSON.stringify({
      theme, zakuraBaseUrl: location.origin, authToken: "test-token", useMockChannel: false,
    })), theme);
    await page.routeWebSocket("**/api/zakurabot/ws", socket => socket.onMessage(raw => {
      if (JSON.parse(String(raw)).type === "hello") socket.send(JSON.stringify({type: "ready", protocol: 1, agents: [{id: "one", name: "Scout", status: "idle"}]}));
    }));
    await page.goto("/");
    await page.getByRole("button", {name: /^Scout[.,]/}).click();
    for (const name of ["Open agent list", "Add attachments"]) {
      const icon = page.getByRole("button", { name, exact: true }).locator("svg");
      await expect(icon).toBeVisible();
      const contrast = await icon.evaluate(svg => {
        let background = "transparent";
        for (let el: Element | null = svg; el; el = el.parentElement) {
          background = getComputedStyle(el).backgroundColor;
          if (background.startsWith("rgb(")) break;
        }
        function luminance(color: string) {
          const channels = (color.match(/[\d.]+/g) ?? []).map(value => Number(value) / 255)
            .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
          return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
        }
        const fg = luminance(getComputedStyle(svg.querySelector("path") ?? svg).stroke);
        const bg = luminance(background);
        return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      });
      expect(contrast, name).toBeGreaterThanOrEqual(3);
    }
  });
}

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
  await expect(page.getByRole("button", {name:"Open settings"})).toBeInViewport();
  const rosterRow = await page.getByRole("button", {name: /^Scout[.,]/}).boundingBox();
  expect(rosterRow?.height).toBe(80);
  await page.screenshot({path: "test-results/bot-inbox-390.png"});
  await page.getByRole("button", { name: /^Scout[.,]/ }).click();
  const contact = page.getByRole("button", {name:"Contact details for Scout"});
  const header = await contact.locator("..").boundingBox();
  expect(header?.height).toBe(44);
  const editor = await page.getByRole("textbox", {name:"Message Scout", exact:true}).boundingBox();
  const attachment = await page.getByRole("button", {name:"Add attachments"}).boundingBox();
  expect(editor!.height).toBeGreaterThanOrEqual(44);
  expect(attachment!.x + attachment!.width).toBeLessThan(editor!.x);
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
  await page.route("**/api/zakurabot/agents/one/files/photo", route => route.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3LkAAAAASUVORK5CYII=","base64")}));
  emit({type:"chat_reply",agentId:"one",messageId:"bot:run:photo",createdAt:Date.now(),payload:{attachments:[{id:"photo",type:"image",name:"photo.png",mime:"image/png",url:"http://127.0.0.1:4173/api/zakurabot/agents/one/files/photo"}]}});
  const photoMessage = page.getByTestId("message-bot:run:photo");
  await expect(photoMessage.getByTestId("bubble-bot:run:photo")).toHaveCount(0);
  emit({type:"chat_reply",agentId:"one",messageId:"bot:run:files",seq:200,createdAt:Date.now(),payload:{text:"交付文件",attachments:["second.pdf","first.pdf"].map(name=>({id:name,name,type:"file",mime:"application/pdf",url:`http://127.0.0.1:4173/api/zakurabot/agents/one/files/${name}`}))}});
  const fileMessage = page.getByTestId("message-bot:run:files");
  await expect(fileMessage.getByTestId("bubble-bot:run:files").locator('[data-testid^="attachment-"]')).toHaveCount(0);
  await expect(fileMessage.locator('[data-testid^="attachment-"]').first()).toHaveAttribute("data-testid","attachment-second.pdf");
  await expect(fileMessage.locator('[data-testid^="attachment-"]').nth(1)).toHaveAttribute("data-testid","attachment-first.pdf");
  const photo = page.getByRole("button",{name:"View photo.png full screen"});
  await photo.click();
  await page.getByRole("button",{name:"Close image"}).click();
  emit({type:"message",message:{id:"after-photo",agentId:"one",role:"user",kind:"text",text:"OK",createdAt:Date.now()}});
  const followingBubble = page.getByTestId("bubble-after-photo");
  await expect(followingBubble).toBeVisible();
  const afterBounds = await followingBubble.boundingBox();
  expect(afterBounds!.width).toBeLessThan(80);
  expect(390 - afterBounds!.x - afterBounds!.width).toBeLessThan(24);
  await shortText.scrollIntoViewIfNeeded();
  expect(await shortText.evaluate(el => getComputedStyle(el).userSelect)).toBe("none");
  await shortText.hover();
  await page.mouse.down();
  try { await expect(page.getByRole("button", {name:"复制",exact:true})).toBeVisible(); }
  finally { await page.mouse.up(); }
  await page.getByRole("button",{name:"回复",exact:true}).click();
  await expect(page.getByRole("textbox",{name:"Message Scout",exact:true})).toHaveValue(`> ${short}\n\n`);
  await page.screenshot({path: "test-results/bot-conversation-390.png"});
});


test("mobile inbox groups, search and conversation actions", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(() => {
    const scope = JSON.stringify([location.origin.replace("http:","ws:")+"/api/zakurabot/ws","test-token"]);
    localStorage.setItem("zakura-bot.settings.v1", JSON.stringify({zakuraBaseUrl:location.origin, authToken:"test-token",profileId:"test-token",useMockChannel:false,theme:"dark"}));
    localStorage.setItem(`zakura-bot.groups.v1.${encodeURIComponent(scope)}`, JSON.stringify({sections:[{id:"dev",name:"开发"}],assignments:{one:"dev",two:"dev"},pinned:[]}));
  });
  await page.routeWebSocket("**/api/zakurabot/ws", socket => socket.onMessage(raw => {
    if (JSON.parse(String(raw)).type === "hello") socket.send(JSON.stringify({type:"ready",protocol:1,agents:[
      {id:"one",name:"Zakura 生产端",status:"idle",avatarColor:"#ffab00",preview:"可以，而且已经能跑网页了。"},
      {id:"two",name:"newapi开发喵",status:"offline",preview:"容器自动更新已加上。"},
      {id:"three",name:"幕僚长",status:"offline",avatarShape:"hexagon",avatarColor:"#ff6900"},
    ]}));
  }));
  await page.goto("/");
  await expect(page.getByText("开发",{exact:true})).toBeVisible();
  await expect(page.getByText("Unassigned",{exact:true})).toBeVisible();
  await expect(page.getByRole("textbox",{name:"Search agents"})).toHaveCount(0);
  await page.screenshot({path:"test-results/bot-grouped-inbox-390.png"});
  await page.getByRole("button",{name:"Search conversations"}).click();
  await page.getByRole("textbox",{name:"Search agents"}).fill("幕僚");
  await expect(page.getByRole("button",{name:/^Zakura 生产端[.,]/})).toHaveCount(0);
  await page.getByRole("button",{name:"Conversation actions"}).click();
  await expect(page.getByRole("button",{name:"Manage groups"})).toBeVisible();
});

test("Bot review sheet waits for a decision and displays the server result", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(() => localStorage.setItem("zakura-bot.settings.v1",JSON.stringify({zakuraBaseUrl:location.origin,authToken:"test-token",useMockChannel:false,theme:"dark"})));
  await page.routeWebSocket("**/api/zakurabot/ws",socket => socket.onMessage(raw => {
    if(JSON.parse(String(raw)).type==="hello") socket.send(JSON.stringify({type:"ready",protocol:1,agents:[{id:"one",name:"Scout",status:"idle"}]}));
  }));
  let status="pending";
  await page.route("**/agents/one/reviews",route => route.fulfill({json:{reviews:[{id:"review",action:"发布更新",reason:"此操作会修改线上服务。",details:'{"target":"production"}',status,rememberable:true,remembered:false}]}}));
  await page.route("**/agents/one/reviews/review",async route => {expect(route.request().postDataJSON()).toEqual({decision:"denied"});status="denied";await route.fulfill({json:{ok:true}});});
  await page.goto("/");
  await page.getByRole("button",{name:/^Scout[.,]/}).click();
  await page.getByRole("button",{name:"Bot 需要你的批准"}).click();
  await expect(page.getByText("此操作会修改线上服务。")).toBeVisible();
  await page.screenshot({path:"test-results/bot-review-390.png"});
  await page.getByRole("button",{name:"拒绝",exact:true}).click();
  await expect(page.getByRole("button",{name:"允许",exact:true})).toHaveCount(0);
  await expect(page.getByText("已拒绝 Bot 的请求",{exact:true}).last()).toBeVisible();
});
