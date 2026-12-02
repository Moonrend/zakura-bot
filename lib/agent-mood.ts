export const toolMoods = ["searching", "writing", "receiving", "sending", "uploading", "listening", "working"] as const;
export type ToolMood = typeof toolMoods[number];
export type AgentMood = ToolMood | "idle" | "thinking" | "sleeping" | "sad";
