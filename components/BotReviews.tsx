import { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, View, useColorScheme } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { useStore } from "@/lib/store";
import { resolveTheme } from "@/lib/theme";

type Review = { id: string; action: string; actionLabel?: string; reason: string; details: string; detailLabel?: string; status: string; rememberable: boolean; remembered: boolean; expiresAt?: string | null };
type Decision = "always" | "denied" | "approved" | "revoke";

export function BotReviews({ agentId }: { agentId: string }) {
  const { request, settings, connection } = useStore();
  const [rows,setRows] = useState<Review[]>([]);
  const [active,setActive] = useState<string | null>(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const submitting = useRef(false);
  const generation = useRef(0);
  const insets = useSafeAreaInsets();
  const dark = resolveTheme(settings.theme,useColorScheme()) === "dark";
  const ink = dark ? "#fafafa" : "#141414";
  const secondary = dark ? "#aaa9a8" : "#555555";
  const surface = dark ? "#212121" : "#f2f2f2";
  const path = `/api/zakurabot/agents/${encodeURIComponent(agentId)}/reviews`;
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const current = ++generation.current;
    const result = await request<{reviews: Review[]}>(path,{signal});
    if (current === generation.current && !signal?.aborted && Array.isArray(result.reviews)) setRows(result.reviews);
  },[path,request]);
  useEffect(() => {
    if (!agentId || settings.useMockChannel || connection !== "connected") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function next() {
      try { await refresh(controller.signal); } catch { /* Retry on the next refresh. */ }
      if (!controller.signal.aborted) timer = setTimeout(next,5000);
    }
    void next();
    return () => { controller.abort(); clearTimeout(timer); generation.current++; };
  },[agentId,settings.useMockChannel,connection,refresh]);
  const selected = rows.find(row => row.id === active);
  const first = rows.find(row => row.status === "pending") ?? rows[0];
  const pending = selected?.status === "pending" && (!selected.expiresAt || Date.parse(selected.expiresAt)>Date.now());
  function title(row: Review) {
    if (row.status === "pending") return row.expiresAt && Date.parse(row.expiresAt)<=Date.now() ? "审批请求已过期" : "Bot 需要你的批准";
    if (row.remembered) return "已始终允许 Bot 的请求";
    return ({approved:"已允许 Bot 的请求",denied:"已拒绝 Bot 的请求",cancelled:"审批请求已取消",timeout:"审批请求已过期"})[row.status] ?? "审批详情";
  }
  async function decide(decision: Decision) {
    if (!selected || submitting.current) return;
    submitting.current=true; setBusy(true); setError("");
    try { await request(`${path}/${encodeURIComponent(selected.id)}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({decision})}); await refresh(); }
    catch { setError("请检查连接与请求状态后重试。"); await refresh().catch(() => undefined); }
    finally {submitting.current=false;setBusy(false);}
  }
  const button = (label: string, decision: Decision, backgroundColor: string, color: string) => <Pressable accessibilityRole="button" disabled={busy || connection!=="connected"} onPress={() => void decide(decision)} className="min-h-12 grow items-center justify-center rounded-full px-5" style={{backgroundColor,opacity:busy ? 0.6 : 1}}><Text style={{color,fontSize:17,fontWeight:"600"}}>{label}</Text></Pressable>;
  if (!first) return null;
  return <>
    <ScrollView horizontal style={{flexGrow:0,maxHeight:48}} contentContainerStyle={{paddingHorizontal:16,gap:12}}>{rows.map(row => <Pressable key={row.id} accessibilityRole="button" onPress={() => {setActive(row.id);setError("");}} className="min-h-11 justify-center"><Text className="text-sm text-ink-secondary">{title(row)}</Text></Pressable>)}</ScrollView>
    <Modal visible={!!selected} animationType="slide" onRequestClose={() => setActive(null)}>
      {selected && <View style={{flex:1,backgroundColor:dark ? "#141414" : "#fff",paddingTop:insets.top+8,paddingBottom:Math.max(12,insets.bottom)}}>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭审批" onPress={() => setActive(null)} className="ml-[18px] h-11 w-11 items-center justify-center rounded-full" style={{backgroundColor:dark ? "#2c2c2e" : "#eee"}}><X color={ink} size={23}/></Pressable>
        <ScrollView contentContainerStyle={{paddingHorizontal:16,paddingTop:48,paddingBottom:24}}>
          <Text style={{color:selected.status==="approved" ? (dark ? "#67b97e" : "#267942") : ink,fontSize:22,marginHorizontal:18,marginBottom:22}}>{title(selected)}</Text>
          <View style={{backgroundColor:surface,borderRadius:16}}>{[["原因",selected.reason],["操作",selected.actionLabel || selected.action]].map(([label,value],index) => <View key={label} style={{padding:18,borderTopWidth:index ? 0.5 : 0,borderColor:dark ? "#383838" : "#ddd"}}><Text style={{color:ink,fontSize:17}}>{label}</Text><Text selectable style={{color:secondary,fontSize:17,lineHeight:23,marginTop:8}}>{value}</Text></View>)}</View>
          <Text style={{color:secondary,marginHorizontal:18,marginTop:28,marginBottom:8}}>{selected.detailLabel || "详情"}</Text>
          <Text selectable style={{backgroundColor:surface,color:secondary,borderRadius:16,padding:18,fontFamily:Platform.OS==="ios" ? "Menlo" : "monospace",fontSize:14,lineHeight:19}}>{selected.details}</Text>
        </ScrollView>
        <View className="gap-3 px-[18px]">{!!error && <Text accessibilityRole="alert" style={{color:ink}}>{error}</Text>}
          {pending && selected.rememberable && button("始终允许","always",dark ? "#303033" : "#e5e5e5",ink)}
          {pending && <View className="flex-row gap-4">{button("拒绝","denied","#d83e46","white")}{button("允许","approved",ink,dark ? "#111" : "white")}</View>}
          {selected.remembered && button("撤销始终允许","revoke",surface,ink)}
        </View>
      </View>}
    </Modal>
  </>;
}
