import { useEffect, useState } from "react";
import { Pressable, ScrollView, Switch, Text, View, useColorScheme } from "react-native";
import { Check, ChevronRight, X } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "@/lib/store";
import { resolveTheme, themeColors } from "@/lib/theme";
import { PluginsModal } from "@/components/PluginsModal";
import { FeedbackSheet } from "@/components/FeedbackSheet";
import Constants from "expo-constants";

export default function BotPreferences() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { settings, profiles, updateSettings, signOut, selectedId, agents, request } = useStore();
  const bot = agents.find(agent => agent.id === selectedId);
  const reviewPath = `/api/zakurabot/agents/${encodeURIComponent(selectedId)}/review-policy`;
  const [review,setReview] = useState<boolean | null>(null);
  const [savingReview,setSavingReview] = useState(false);
  useEffect(() => {
    setReview(null);
    if (!selectedId || settings.useMockChannel) return;
    const controller = new AbortController();
    void request<{enabled:boolean}>(reviewPath,{signal:controller.signal}).then(result => {
      if (!controller.signal.aborted && typeof result.enabled === "boolean") setReview(result.enabled);
    }).catch(() => undefined);
    return () => controller.abort();
  },[reviewPath,request,selectedId,settings.useMockChannel]);
  const [panel, setPanel] = useState<"plugins" | "feedback" | "theme" | "signout" | null>(null);
  const [error,setError] = useState("");
  const scheme = resolveTheme(settings.theme, useColorScheme());
  const colors = themeColors(scheme);
  const label = profiles.find(profile => profile.id === settings.profileId)?.label ?? (settings.useMockChannel ? "Demo" : "Zakura");
  const surface = scheme === "dark" ? "#212121" : colors.panel;
  const row = (title: string, press: () => void, value?: string, danger = false) => <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={press} className="min-h-14 flex-row items-center gap-2 rounded-2xl px-4" style={{ backgroundColor: surface }}><Text className="flex-1 text-[17px]" style={{color:danger ? colors.danger : colors.ink}}>{title}</Text>{value && <Text className="text-[16px] text-ink-secondary">{value}</Text>}<ChevronRight size={17} color={colors["ink-secondary"]}/></Pressable>;
  return <ScrollView style={{backgroundColor:scheme === "dark" ? "#141414" : colors.app}} contentContainerStyle={{padding:16,paddingTop:insets.top+8,paddingBottom:insets.bottom+32}}>
    <Pressable accessibilityRole="button" accessibilityLabel="Close settings" onPress={() => router.dismissTo("/")} className="mb-8 h-11 w-11 items-center justify-center rounded-full border border-hairline bg-raised"><X color={colors.ink} size={22}/></Pressable>
    <View className="gap-6">
      {row(label, () => router.push("/settings"))}
      {bot && review !== null && <View className="flex-row items-center gap-3 rounded-2xl p-4" style={{backgroundColor:surface}}>
        <View className="min-w-0 flex-1"><Text className="text-[17px] text-ink">自动审查</Text><Text className="mt-1 text-sm text-ink-secondary">审查 {bot.name} 在此会话中的工具操作。</Text></View>
        <Switch accessibilityLabel="自动审查" value={review} disabled={savingReview} onValueChange={async enabled => {
          setSavingReview(true);setError("");
          try {const result=await request<{enabled:boolean}>(reviewPath,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({enabled})});setReview(result.enabled);}
          catch {setError("无法保存自动审查设置");} finally {setSavingReview(false);}
        }}/>
      </View>}
      {row("插件", () => setPanel("plugins"))}
      <View>{row("外观", () => setPanel(panel === "theme" ? null : "theme"), ({system:"系统",dark:"深色",light:"浅色"})[settings.theme ?? "system"])}
      {panel === "theme" && (["system","light","dark"] as const).map(theme => <Pressable key={theme} accessibilityRole="button" onPress={async () => {try {await updateSettings({theme});setPanel(null);} catch {setError("无法保存外观设置");}}} className="min-h-11 flex-row items-center justify-between px-4"><Text className="text-base text-ink">{({system:"跟随系统",light:"浅色",dark:"深色"})[theme]}</Text>{theme === (settings.theme ?? "system") && <Check size={16} color={colors.ink}/>}</Pressable>)}</View>
      {row("发送反馈", () => setPanel("feedback"))}
      {row("退出登录", () => setPanel("signout"), undefined, true)}
      {panel === "signout" && <View className="gap-2"><Text className="px-4 text-base text-ink">退出当前账号？</Text>{row("取消", () => setPanel(null))}{row("确认退出", async () => {try {await signOut();router.dismissTo("/");} catch {setError("无法退出登录");}},undefined,true)}</View>}
      {!!error && <Text accessibilityRole="alert" className="text-danger">{error}</Text>}
      <Text className="mt-6 text-center text-lg text-ink">Zakura Bot</Text><Text className="text-center text-sm text-ink-secondary">{Constants.expoConfig?.version}</Text>
    </View>
    <PluginsModal visible={panel === "plugins"} onClose={() => setPanel(null)}/><FeedbackSheet visible={panel === "feedback"} onClose={() => setPanel(null)}/>
  </ScrollView>;
}
