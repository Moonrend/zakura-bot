export const toolMoods = ["searching", "writing", "receiving", "sending", "uploading", "listening", "working"] as const;
export type ToolMood = typeof toolMoods[number];
export type AgentMood = ToolMood | "idle" | "thinking" | "sleeping" | "sad";

export const moodLabel: Record<AgentMood,string> = {idle:"空闲",thinking:"正在思考…",searching:"正在搜索…",writing:"正在写入…",receiving:"正在读取…",sending:"正在发送…",uploading:"正在上传…",listening:"等待确认",working:"正在执行…",sleeping:"离线",sad:"运行失败"};

export function botMood(store: Pick<import("./chat-state").ChatState, "connection" | "messagesByAgent" | "typing" | "activity" | "executing"> & {attachmentsByAgent: Record<string, {status:string}[]>}, agent: import("./types").Agent): AgentMood {
  const id = agent.id;
  if (store.connection !== "connected" || agent.status === "offline") return "sleeping";
  const history = store.messagesByAgent[id] ?? [];
  if (history.some(m => m.interaction?.status === "pending")) return "listening";
  if (store.attachmentsByAgent[id]?.some(f => f.status === "uploading")) return "uploading";
  if (history.some(m => m.pending)) return "sending";
  if (store.typing[id] || agent.status === "busy") return store.activity[id] ?? (store.executing[id] || history.some(m => m.tool && m.tool.ok === undefined && !m.tool.interrupted) ? "working" : "thinking");
  return "idle";
}
