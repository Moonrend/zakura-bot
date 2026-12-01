import { useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowUp, Plus } from "lucide-react-native";
import { useStore } from "@/lib/store";
import { pickFiles } from "@/lib/file-picker";
import { MAX_MESSAGE_LENGTH } from "@/lib/channel";
import { AttachmentCard } from "./AttachmentCard";

export function BotThread({ id }: { id: string }) {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const text = store.draftsByAgent[id] || "";
  const files = store.attachmentsByAgent[id] || [];
  const agent = store.agents.find(row => row.id === id);
  const history = store.messagesByAgent[id] || [];
  const rows = history.filter(m => m.kind === "text" && (m.role === "user" || (m.role === "assistant")) && (m.text || m.attachments?.length)).slice().reverse();
  const busy = store.typing[id];
  const executing = store.executing[id] || history.some(m => m.tool && m.tool.ok === undefined && !m.tool.interrupted);
  const sending = useRef(false);
  const loading = useRef(false);
  const cursor = useRef<number | null | undefined>(undefined);
  const edge = useRef(0);
  const [error, setError] = useState("");
  const enabled = !!agent && !busy && !history.some(m => m.pending) && agent.status !== "offline" && (!!text.trim() || files.length > 0) && files.every(f => f.status === "ready");
  async function submit() {
    if (!enabled || sending.current) return;
    sending.current = true;
    try { if (await store.send(text, id, files.map(f => f.file!))) { store.clearDraft(id, text); store.clearAttachments(id, files.map(f => f.id)); setError(""); } }
    finally { sending.current = false; }
  }
  async function earlier() {
    if (!rows.length || !store.canLoadHistory || cursor.current === null || loading.current) return;
    loading.current = true;
    try { cursor.current = (await store.loadHistory(id, cursor.current)).nextBefore; } catch { /* Retry on the next scroll. */ }
    finally { loading.current = false; }
  }
  return <KeyboardAvoidingView className="flex-1 bg-app" behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ paddingTop: insets.top, paddingBottom: Math.max(8, insets.bottom) }} onTouchStart={e => {edge.current=e.nativeEvent.pageX;}} onTouchEnd={e => {if(edge.current<32 && e.nativeEvent.pageX-edge.current>70)store.setSidebarOpen(true);}}>
    <FlatList inverted testID="chat-transcript" data={rows} keyExtractor={m => m.id} onEndReached={earlier} onEndReachedThreshold={0.15} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 6 }} renderItem={({ item }) => <View testID={`message-${item.id}`} className={`my-0.5 max-w-[85%] rounded-2xl px-3 py-1.5 ${item.role === "user" ? "self-end rounded-br-sm bg-bubble-user" : "self-start rounded-bl-sm bg-panel"}`}>
      {!!item.text && <Text selectable className="text-[15px] leading-5 text-ink">{item.text}</Text>}
      {item.attachments?.map((file,i) => <AttachmentCard key={file.id || i} file={file} agentId={id} />)}
      {item.failed && <Text className="text-xs text-danger">发送失败</Text>}
    </View>} />
    {busy && <Text accessibilityLiveRegion="polite" className="px-4 py-1 text-xs text-ink-secondary">{executing ? "正在执行…" : "正在思考…"}</Text>}
    {error ? <Text accessibilityRole="alert" className="px-4 text-xs text-danger">{error}</Text> : null}
    {files.map(f => <Pressable key={f.id} accessibilityRole="button" testID={`draft-attachment-${f.id}`} accessibilityLabel={`Remove attachment ${f.source.name}`} onPress={() => store.clearAttachments(id,[f.id])}><Text className="px-4 text-xs text-ink-secondary">{f.source.name} {f.status === "failed" ? f.error || "上传失败" : f.status === "uploading" ? "…" : ""} ×</Text></Pressable>)}
    <View className="mx-2 flex-row items-end gap-1 rounded-3xl bg-panel px-1">
      <Pressable accessibilityRole="button" accessibilityLabel="Add attachments" disabled={!agent?.capabilities?.files} className="h-11 w-11 items-center justify-center" onPress={async () => {try {store.addAttachments(id,await pickFiles(false));setError("");} catch(cause){setError(cause instanceof Error ? cause.message : "文件选择失败");}}}><Plus size={20} color="#8294a0"/></Pressable>
      <TextInput value={text} onChangeText={v=>store.setDraft(id,v)} multiline maxLength={MAX_MESSAGE_LENGTH} placeholder="消息" accessibilityLabel={agent ? `Message ${agent.name}` : "消息"} placeholderTextColor="#8294a0" className="max-h-32 min-h-11 flex-1 py-2.5 text-base text-ink" onKeyPress={e=>{const k=e.nativeEvent as {key:string;shiftKey?:boolean;isComposing?:boolean;keyCode?:number};if(Platform.OS==="web" && k.key==="Enter" && !k.shiftKey && !k.isComposing && k.keyCode!==229){e.preventDefault();void submit();}}}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!enabled} onPress={submit} className="h-11 w-11 items-center justify-center"><ArrowUp size={22} color={enabled ? "#409adb" : "#8294a0"}/></Pressable>
    </View>
  </KeyboardAvoidingView>;
}
