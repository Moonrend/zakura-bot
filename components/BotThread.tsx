import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Modal, ScrollView, Alert, ActionSheetIOS, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View, useColorScheme, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { useRouter } from "expo-router";
import { ArrowUp, Plus, ChevronLeft, ChevronRight } from "lucide-react-native";
import { useStore } from "@/lib/store";
import { pickFiles } from "@/lib/file-picker";
import { MAX_MESSAGE_LENGTH } from "@/lib/channel";
import { resolveTheme, themeColors } from "@/lib/theme";
import { avatarFields } from "@/lib/avatar";
import { projectReactionPills } from "@/lib/reactions";
import { BlobAvatar } from "./BlobAvatar";
import { ReactionPicker, ReactionPills } from "./MessageBubble";
import { TypingBubble } from "./TypingBubble";
import { copyText } from "@/lib/clipboard";
import { AttachmentCard } from "./AttachmentCard";

function BubblePress({ children, openActions, ...props }: React.ComponentProps<typeof Pressable> & {openActions:(y:number)=>void}) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef({x:0,y:0});
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => cancel, []);
  const bubble = <Animated.View style={{transform:[{scale}]}}><Pressable {...props}
    onLongPress={Platform.OS === "web" ? undefined : event => openActions(event.nativeEvent.pageY)}
    onPressIn={() => { if (!reduced) Animated.timing(scale,{toValue:0.96,duration:220,useNativeDriver:true}).start(); }}
    onPressOut={() => Animated.spring(scale,{toValue:1,speed:24,bounciness:4,useNativeDriver:true}).start()}>{children}</Pressable></Animated.View>;
  if (Platform.OS !== "web") return bubble;
  return <div style={{minWidth:0,maxWidth:"100%",userSelect:"none"}} onPointerDown={event => {
    if (event.button !== 0 || !event.isPrimary) return;
    cancel();start.current={x:event.clientX,y:event.clientY};
    timer.current=setTimeout(()=>openActions(start.current.y),350);
  }} onPointerMove={event => {if(Math.hypot(event.clientX-start.current.x,event.clientY-start.current.y)>8) cancel();}}
    onPointerLeave={cancel} onPointerUp={cancel} onPointerCancel={cancel}
    onContextMenu={event => {event.preventDefault();cancel();openActions(event.clientY);}}>{bubble}</div>;
}

export function BotThread({ id }: { id: string }) {
  const store = useStore();
  const router = useRouter();
  const [headerHeight, setHeaderHeight] = useState(88);
  const scheme = resolveTheme(store.settings.theme, useColorScheme());
  const colors = themeColors(scheme);
  const controlSurface = { backgroundColor: colors.panel, borderColor: colors.hairline };
  const [threadWidth, setThreadWidth] = useState(0);
  const {width,height} = useWindowDimensions();
  const compact = width < 768;
  const reduced = useReducedMotion();
  const [anchorY,setAnchorY] = useState(0);
  const editor = useRef<TextInput>(null);
  const insets = useSafeAreaInsets();
  const text = store.draftsByAgent[id] || "";
  const files = store.attachmentsByAgent[id] || [];
  const agent = store.agents.find(row => row.id === id);
  const history = store.messagesByAgent[id] || [];
  const rows = useMemo(() => history.filter(m => m.kind === "text" && (m.role === "user" || (m.role === "assistant" && !m.streaming && !m.interrupted)) && (m.text || m.attachments?.length)).reverse(), [history]);
  const [actionId, setActionId] = useState<string | null>(null);
  const selected = actionId ? rows.find(message => (message.serverId ?? message.id) === actionId) : undefined;
  const excerpt = selected?.text || selected?.attachments?.map(file => file.name).join(", ") || "";
  const busy = store.typing[id];
  const executing = store.executing[id] || history.some(m => m.tool && m.tool.ok === undefined && !m.tool.interrupted);
  const sending = useRef(false);
  const loading = useRef(false);
  const cursor = useRef<number | null | undefined>(undefined);
  const edge = useRef({ x: 0, y: 0 });
  const [error, setError] = useState("");
  const enabled = !!agent && !busy && !history.some(m => m.pending) && agent.status !== "offline" && (!!text.trim() || files.length > 0) && files.every(f => f.status === "ready");
  async function submit() {
    if (!enabled || sending.current) return;
    sending.current = true;
    try { if (await store.send(text, id, files.map(f => f.file!))) { store.clearDraft(id, text); store.clearAttachments(id, files.map(f => f.id)); setError(""); } }
    finally { sending.current = false; }
  }
  async function attach(images: boolean) {
    try { store.addAttachments(id, await pickFiles(images)); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "文件选择失败"); }
  }
  function chooseAttachment() {
    if (Platform.OS === "web") { void attach(false); return; }
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions({ options: ["取消", "照片", "文件"], cancelButtonIndex: 0 }, index => {
        if (index === 1 || index === 2) void attach(index === 1);
      });
      return;
    }
    Alert.alert("添加附件", undefined, [
      { text: "取消", style: "cancel" }, { text: "照片", onPress: () => void attach(true) },
      { text: "文件", onPress: () => void attach(false) },
    ]);
  }
  async function earlier() {
    if (!rows.length || !store.canLoadHistory || cursor.current === null || loading.current) return;
    loading.current = true;
    try { cursor.current = (await store.loadHistory(id, cursor.current)).nextBefore; } catch { /* Retry on the next scroll. */ }
    finally { loading.current = false; }
  }
  return <KeyboardAvoidingView className="flex-1 bg-app" onLayout={event => setThreadWidth(event.nativeEvent.layout.width)} behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ paddingTop: insets.top, paddingBottom: Math.max(8, insets.bottom) }} onTouchStart={e => {edge.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };}} onTouchEnd={e => {if(edge.current.x < 32 && e.nativeEvent.pageX - edge.current.x > 70 && Math.abs(e.nativeEvent.pageY - edge.current.y) < 40)store.setSidebarOpen(true);}}>
    <View pointerEvents="box-none" onLayout={event => setHeaderHeight(event.nativeEvent.layout.height)} style={{ top: insets.top }} className="absolute inset-x-0 z-10 items-center px-16 pb-2 pt-2">
      {compact && <Pressable accessibilityRole="button" accessibilityLabel="Open agent list" onPress={() => store.setSidebarOpen(true)} style={controlSurface} className="absolute left-4 top-3 h-11 w-11 items-center justify-center rounded-full border border-hairline bg-panel"><ChevronLeft color={colors.ink} size={23}/></Pressable>}
      {agent && <Pressable accessibilityRole="button" accessibilityLabel={`Contact details for ${agent.name}`} onPress={() => router.push({ pathname: "/agent-info", params: { agentId: id } })} className="max-w-full items-center">
        <View className="z-10 overflow-hidden rounded-full bg-panel"><BlobAvatar size={52} name={agent.name} {...avatarFields(agent)} /></View>
        <View className="-mt-1 max-w-full flex-row items-center gap-1 rounded-full border border-hairline bg-panel px-3 pb-1 pt-1.5"><Text numberOfLines={1} className="shrink text-[15px] font-semibold text-ink">{agent.name}</Text><ChevronRight size={13} color="#99999f" /></View>
      </Pressable>}
    </View>
    <FlatList ListHeaderComponent={busy || history.some(m => m.pending) ? <TypingBubble label={executing ? "正在执行…" : "正在思考…"}/> : null} inverted testID="chat-transcript" data={rows} keyExtractor={m => m.id} onEndReached={earlier} onEndReachedThreshold={0.15} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: headerHeight + 8 }} renderItem={({ item, index }) => {
      const mine = item.role === "user";
      const sender = store.agents.find(person => person.id === (item.senderAgentId ?? id));
      const before = rows[index + 1];
      const startsPeriod = !before || item.createdAt - before.createdAt > 60 * 60 * 1000 || new Date(item.createdAt).toDateString() !== new Date(before.createdAt).toDateString();
      const grouped = !startsPeriod && before?.role === item.role && before.senderAgentId === item.senderAgentId;
      const newer = rows[index - 1];
      const tail = newer?.role !== item.role || newer.senderAgentId !== item.senderAgentId || newer.createdAt - item.createdAt > 3600000 || new Date(newer.createdAt).toDateString() !== new Date(item.createdAt).toDateString();
      const key = item.serverId ?? item.id;
      const reactions = store.reactionsByAgent[id]?.[key];
      const pills = projectReactionPills(reactions, store.currentUserId);
      const react = (emoji: string) => { store.toggleReaction(id, key, emoji); setActionId(null); };
      return <View>{startsPeriod && <Text className="mb-1 mt-4 text-center text-xs font-medium text-ink-secondary">{new Date(item.createdAt).toLocaleString(undefined, {month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</Text>}<View testID={`message-${item.id}`} className={`flex-row items-end gap-2 ${mine ? "justify-end" : "justify-start"} ${grouped ? "mt-0.5" : "mt-2"}`}>
        {!mine && (agent?.description === "Bot group" || (item.senderAgentId && item.senderAgentId !== id)) && <View testID={`sender-avatar-${item.id}`}><BlobAvatar size={24} name={sender?.name ?? "Bot"} {...(sender ? avatarFields(sender) : {color:"#555555"})} /></View>}
        <View style={{ maxWidth: threadWidth ? Math.min(560, (threadWidth - 32) * 0.8) : "80%" }} className="min-w-0 shrink">
          {!mine && !grouped && agent?.description === "Bot group" && sender && <Text numberOfLines={1} className="mb-1 ml-3 text-xs font-medium text-ink-secondary">{sender.name}</Text>}
          <BubblePress testID={`bubble-${item.id}`} delayLongPress={350} openActions={y => { if (!item.pending && !item.queued && !item.failed) {setAnchorY(y);setActionId(key);} }} className={`relative rounded-[20px] px-3.5 py-2 ${mine ? "bg-[#0874d3]" : "bg-bubble-user"}`}>
            {tail && <View pointerEvents="none" className={`absolute bottom-0 h-3 w-3 ${mine ? "bg-[#0874d3]" : "bg-bubble-user"} ${mine ? "-right-1 rounded-bl-full" : "-left-1 rounded-br-full"}`}><View className={`absolute -top-1 h-4 w-2 bg-app ${mine ? "-right-1 rounded-bl-full" : "-left-1 rounded-br-full"}`} /></View>}
            {!!item.text && <Text selectable={false} testID="bot-message-text" textBreakStrategy="simple" lineBreakStrategyIOS="standard" className={`text-[17px] leading-[22px] ${mine ? "text-white" : "text-ink"}`}>{item.text}</Text>}
            {item.attachments?.map((file,i) => <AttachmentCard key={file.id || i} file={file} agentId={id} />)}
            {item.failed && <Text className="text-xs text-danger">发送失败</Text>}
          </BubblePress>
          {!!pills.length && <ReactionPills testID={`reaction-pills-${item.id}`} pills={pills} onToggle={react} />}

        </View>
      </View></View>;
    }} />
    {selected && actionId && <Modal transparent visible animationType={reduced ? "none" : "fade"} onRequestClose={() => setActionId(null)}>
      <View accessibilityViewIsModal className="flex-1 bg-black/40">
        <Pressable accessibilityRole="button" accessibilityLabel="关闭消息菜单" className="absolute inset-0" onPress={() => setActionId(null)} />
        <ScrollView keyboardShouldPersistTaps="handled" className="absolute rounded-3xl border border-hairline bg-panel" style={{width:Math.min(width-32,280),maxHeight:height-insets.top-insets.bottom-24,top:Math.max(insets.top+8, Math.min(anchorY-56,height-insets.bottom-300)), ...(selected.role === "user" ? {right:16} : {left:16}),elevation:12,shadowOpacity:0.2,shadowRadius:16}} contentContainerStyle={{padding:8}}>
          <Text numberOfLines={2} className="mx-2 mb-1 mt-2 text-sm text-ink-secondary">{excerpt}</Text>
          <ReactionPicker mine={store.currentUserId ? store.reactionsByAgent[id]?.[actionId]?.[store.currentUserId] : undefined} onToggle={emoji => {store.toggleReaction(id,actionId,emoji);setActionId(null);}} />
          <Pressable accessibilityRole="button" accessibilityLabel="复制" onPress={() => {void copyText(excerpt);setActionId(null);}}><Text className="px-3 py-3 text-base text-ink">复制</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="回复" onPress={() => {store.setDraft(id,`${excerpt.split("\n").map(line => `> ${line}`).join("\n")}\n\n${text}`);setActionId(null);requestAnimationFrame(() => editor.current?.focus());}}><Text className="border-t border-hairline px-3 py-3 text-base text-ink">回复</Text></Pressable>
        </ScrollView>
      </View>
    </Modal>}
    {error ? <Text accessibilityRole="alert" className="px-4 text-xs text-danger">{error}</Text> : null}
    {files.map(f => <Pressable key={f.id} accessibilityRole="button" testID={`draft-attachment-${f.id}`} accessibilityLabel={`Remove attachment ${f.source.name}`} onPress={() => store.clearAttachments(id,[f.id])}><Text className="px-4 text-xs text-ink-secondary">{f.source.name} {f.status === "failed" ? f.error || "上传失败" : f.status === "uploading" ? "…" : ""} ×</Text></Pressable>)}
    <View className="mx-3 flex-row items-end gap-2 pt-1">
      <Pressable accessibilityRole="button" accessibilityLabel="Add attachments" disabled={!agent || store.settings.useMockChannel} style={controlSurface} className="h-11 w-11 items-center justify-center rounded-full border" onPress={chooseAttachment}><Plus size={20} color={colors.ink}/></Pressable>
      <View className="min-w-0 flex-1 flex-row items-end rounded-[23px] border border-hairline bg-panel pl-4">
      <TextInput ref={editor} value={text} onChangeText={v=>store.setDraft(id,v)} multiline maxLength={MAX_MESSAGE_LENGTH} placeholder="消息" accessibilityLabel={agent ? `Message ${agent.name}` : "消息"} placeholderTextColor="#8f8f8f" className="max-h-32 min-h-11 flex-1 py-2.5 text-[17px] text-ink" onKeyPress={e=>{const k=e.nativeEvent as {key:string;shiftKey?:boolean;isComposing?:boolean;repeat?:boolean;keyCode?:number};if(Platform.OS==="web" && k.key==="Enter" && !k.shiftKey && !k.isComposing && k.keyCode!==229){e.preventDefault();if (!k.repeat) void submit();}}}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!enabled} onPress={submit} className="h-11 w-11 items-center justify-center"><View className={`h-8 w-8 items-center justify-center rounded-full ${enabled ? "bg-[#0879df]" : "bg-raised"}`}><ArrowUp size={21} strokeWidth={3} color={enabled ? "#ffffff" : "#99999f"}/></View></Pressable>
      </View>
    </View>
  </KeyboardAvoidingView>;
}
