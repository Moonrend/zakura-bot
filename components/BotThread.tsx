import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated, Modal, ScrollView, Alert, ActionSheetIOS, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View, useColorScheme, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { useRouter } from "expo-router";
import { ArrowUp, Monitor, X, Plus, ChevronLeft, ChevronRight } from "lucide-react-native";
import { useStore } from "@/lib/store";
import { pickFiles } from "@/lib/file-picker";
import { MAX_MESSAGE_LENGTH } from "@/lib/channel";
import { resolveTheme, themeColors } from "@/lib/theme";
import { avatarFields } from "@/lib/avatar";
import { projectReactionPills } from "@/lib/reactions";
import { AgentCharacter } from "./agent-character";
import type { AgentMood } from "@/lib/agent-mood";
import { BlobAvatar } from "./BlobAvatar";
import { ReactionPicker, ReactionPills } from "./MessageBubble";
import { BubbleEntrance } from "./BubbleEntrance";
import { TypingBubble } from "./TypingBubble";
import { copyText } from "@/lib/clipboard";
import { BotReviews } from "./BotReviews";
import { AttachmentTray } from "./AttachmentTray";
import { InteractionCard } from "./InteractionCard";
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
  const scheme = resolveTheme(store.settings.theme, useColorScheme());
  const colors = themeColors(scheme);
  // Web surfaces resolve NativeWind variables at the rendered element.
  const controlInk = Platform.OS === "web" ? "rgb(var(--color-ink))" : colors.ink;
  const [composerHeight, setComposerHeight] = useState(0);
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
  const approvals = history.filter(message => message.interaction?.type === "approval");
  const [approvalId,setApprovalId] = useState<string | null>(null);
  const approval = approvals.find(message => message.id === approvalId);
  const [actionId, setActionId] = useState<string | null>(null);
  const selected = actionId ? rows.find(message => (message.serverId ?? message.id) === actionId) : undefined;
  const excerpt = selected?.text || selected?.attachments?.map(file => file.name).join(", ") || "";
  const busy = store.typing[id];
  const executing = store.executing[id] || history.some(m => m.tool && m.tool.ok === undefined && !m.tool.interrupted);
  const working = Boolean(busy || history.some(m => m.pending));
  const mountedAt = useRef(Date.now());
  const previous = useRef<{ newest?: string; waiting: boolean; answered: boolean } | null>(null);
  const transition = useMemo(() => {
    const prior = previous.current;
    const newest = rows[0]?.id;
    const anchor = rows.findIndex(row => row.id === prior?.newest);
    const arrivals = prior ? (anchor >= 0 ? rows.slice(0, anchor) : rows.filter(row => row.createdAt >= mountedAt.current)) : [];
    const firstReply = arrivals.slice().reverse().find(row => row.role === "assistant");
    const answered = working && Boolean(firstReply || prior?.answered);
    const waiting = working && (executing || !answered);
    return { newest, answered, waiting, arrivals: new Set(arrivals.map(row => row.id)), handoff: prior?.waiting ? firstReply?.id : undefined, until: Date.now() + 500 };
  }, [rows, working, executing]);
  useLayoutEffect(() => { previous.current = transition; }, [transition]);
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
  const mood: AgentMood = agent?.status === "offline" ? "sleeping" : approvals.some(m => m.interaction?.status === "pending") ? "listening"
    : files.some(file => file.status === "uploading") ? "uploading" : history.some(m => m.pending) ? "sending"
    : busy ? store.activity[id] ?? (executing ? "working" : "thinking") : "idle";
  const headerAvatar = agent && (agent.avatarUrl && mood === "idle" ? <BlobAvatar size={compact ? 25 : 28} name={agent.name} {...avatarFields(agent)} /> : <AgentCharacter size={compact ? 25 : 28} dark={scheme === "dark"} reduced={reduced} mood={mood}/>);
  const attachmentButton = <Pressable accessibilityRole="button" accessibilityLabel="Add attachments" disabled={!agent || store.settings.useMockChannel} className="h-11 w-11 items-center justify-center rounded-full border border-hairline bg-raised active:bg-raised" onPress={chooseAttachment}><Plus size={20} color={controlInk}/></Pressable>;
  return <KeyboardAvoidingView className="flex-1 bg-app" onLayout={event => setThreadWidth(event.nativeEvent.layout.width)} behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ backgroundColor: compact && scheme === "dark" ? "#141414" : colors.app, paddingTop: insets.top, paddingBottom: Math.max(8, insets.bottom) }} onTouchStart={e => {edge.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };}} onTouchEnd={e => {if(edge.current.x < 32 && e.nativeEvent.pageX - edge.current.x > 70 && Math.abs(e.nativeEvent.pageY - edge.current.y) < 40)store.setSidebarOpen(true);}}>
    {compact ? <View pointerEvents="box-none" style={{top:insets.top+8}} className="absolute inset-x-0 z-10 flex-row items-center gap-2 px-[18px]">
      <Pressable accessibilityRole="button" accessibilityLabel="Open agent list" onPress={() => store.setSidebarOpen(true)} className="h-11 w-11 items-center justify-center rounded-full border border-hairline bg-raised"><ChevronLeft size={23} color={controlInk}/></Pressable>
      {agent && <Pressable accessibilityRole="button" accessibilityLabel={`Contact details for ${agent.name}`} onPress={() => router.push({pathname:"/agent-info",params:{agentId:id}})} className="min-h-11 min-w-0 shrink flex-row items-center gap-2 rounded-full border border-hairline bg-raised px-3">{headerAvatar}<Text numberOfLines={1} className="shrink text-[16px] text-ink">{agent.name}</Text></Pressable>}
      {agent?.capabilities?.desktop && <Pressable accessibilityRole="button" accessibilityLabel="Open Bot computer" onPress={() => router.push({pathname:"/desktop",params:{agentId:id}})} className="ml-auto h-11 w-11 items-center justify-center rounded-full border border-hairline bg-raised"><Monitor size={20} color={controlInk}/></Pressable>}
    </View> : <View className="min-h-[51px] flex-row items-center gap-2 border-b border-hairline px-4">
      {compact && <Pressable accessibilityRole="button" accessibilityLabel="Open agent list" onPress={() => store.setSidebarOpen(true)} className="h-11 w-11 items-center justify-center rounded-lg active:bg-panel"><ChevronLeft color={controlInk} size={20}/></Pressable>}
      {agent && <Pressable accessibilityRole="button" accessibilityLabel={`Contact details for ${agent.name}`} onPress={() => router.push({ pathname: "/agent-info", params: { agentId: id } })} className="min-h-11 min-w-0 shrink flex-row items-center gap-[9px] rounded-lg px-[7px] active:bg-panel">
        {headerAvatar}
        <Text numberOfLines={1} className="shrink text-[14px] font-semibold text-ink">{agent.name}</Text>
        <ChevronRight size={13} color={controlInk} />
      </Pressable>}
    </View>}
    <View style={{flex:1, position:"relative"}}>
    <FlatList ListHeaderComponent={transition.waiting ? <BubbleEntrance fromHeight={0} reduced={reduced}><TypingBubble label={executing ? "正在执行…" : "正在思考…"}/></BubbleEntrance> : null} inverted testID="chat-transcript" data={rows} keyExtractor={m => m.id} onEndReached={earlier} onEndReachedThreshold={0.15} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: compact ? 16 : Math.max(30, (threadWidth - 690) / 2), paddingTop: composerHeight + (compact ? 12 : 16), paddingBottom: compact ? 68 : 28 }} renderItem={({ item, index }) => {
      const mine = item.role === "user";
      const sender = store.agents.find(person => person.id === (item.senderAgentId ?? id));
      const before = rows[index + 1];
      const startsPeriod = !before || item.createdAt - before.createdAt > 60 * 60 * 1000 || new Date(item.createdAt).toDateString() !== new Date(before.createdAt).toDateString();
      const grouped = !startsPeriod && before?.role === item.role && before.senderAgentId === item.senderAgentId;
      const showText = !!item.text && !(mine && item.attachments?.length && item.text === `📎 ${item.attachments.map(file => file.name ?? "File").join(", ")}`);
      const key = item.serverId ?? item.id;
      const reactions = store.reactionsByAgent[id]?.[key];
      const pills = projectReactionPills(reactions, store.currentUserId);
      const react = (emoji: string) => { store.toggleReaction(id, key, emoji); setActionId(null); };
      return <BubbleEntrance mine={mine} reduced={reduced} fromHeight={transition.arrivals.has(item.id) && Date.now() < transition.until ? (transition.handoff === item.id ? 40 : 0) : undefined}>{startsPeriod && <Text className="mb-1 mt-4 text-center text-xs font-medium text-ink-secondary">{new Date(item.createdAt).toLocaleString(undefined, {month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</Text>}<View testID={`message-${item.id}`} className={`flex-row items-end gap-2 ${mine ? "justify-end" : "justify-start"} ${grouped ? "mt-0.5" : "mt-2"}`}>
        {!mine && (agent?.description === "Bot group" || (item.senderAgentId && item.senderAgentId !== id)) && <View testID={`sender-avatar-${item.id}`}><BlobAvatar size={24} name={sender?.name ?? "Bot"} {...(sender ? avatarFields(sender) : {color:"#555555"})} /></View>}
        <View style={{ maxWidth: threadWidth ? (compact ? (threadWidth - 32) * 0.88 : Math.max(1, Math.min(640, (threadWidth - 32) * 0.88, threadWidth - 114))) : "80%" }} className="min-w-0 shrink">
          {!mine && !grouped && agent?.description === "Bot group" && sender && <Text numberOfLines={1} className="mb-1 ml-3 text-xs font-medium text-ink-secondary">{sender.name}</Text>}
          {showText && <BubblePress testID={`bubble-${item.id}`} delayLongPress={350} openActions={y => { if (!item.pending && !item.queued && !item.failed) {setAnchorY(y);setActionId(key);} }} className={`relative rounded-[18px] px-3 py-2 ${mine ? (compact ? "bg-[#595959]" : "bg-[#0874d3]") : "bg-bubble-user"}`} style={compact && !mine && scheme === "dark" ? {backgroundColor:"#212121"} : undefined}>
            {!!item.text && <Text selectable={false} testID="bot-message-text" textBreakStrategy="simple" lineBreakStrategyIOS="standard" className={`${compact ? "text-[17px] leading-[23px]" : "text-[13px] leading-[20px]"} ${mine ? "text-white" : "text-ink"}`}>{item.text}</Text>}
          </BubblePress>}
          {item.attachments?.map((file,index) => <View key={`${file.id || file.url}:${index}`} className={`mt-1 max-w-full ${mine ? "self-end" : "self-start"}`}><AttachmentCard file={file} agentId={id}/></View>)}
          {item.failed && <Text className="text-xs text-danger">发送失败</Text>}
          {!!pills.length && <ReactionPills testID={`reaction-pills-${item.id}`} pills={pills} onToggle={react} />}

        </View>
      </View></BubbleEntrance>;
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
    <View pointerEvents="box-none" onLayout={event => setComposerHeight(event.nativeEvent.layout.height)} style={{position:"absolute", bottom:0, left:0, right:0}}>
    {error ? <Text accessibilityRole="alert" className="px-4 text-xs text-danger">{error}</Text> : null}
    {agent && !store.settings.useMockChannel && <BotReviews key={`${store.settings.profileId}:${store.settings.zakuraBaseUrl}:${id}`} agentId={id} />}
    {approvals.length > 0 && <ScrollView horizontal className="max-h-12" keyboardShouldPersistTaps="handled">{approvals.map(message => <Pressable key={message.id} onPress={() => setApprovalId(message.id)} accessibilityRole="button" className="mx-4 min-h-11 justify-center"><Text className="text-sm text-accent">{message.interaction?.status === "pending" ? "Bot 需要你的批准" : message.interaction?.title}</Text></Pressable>)}</ScrollView>}
    <Modal visible={!!approval?.interaction} onRequestClose={() => setApprovalId(null)} animationType={reduced ? "none" : "slide"}>
      <View className="flex-1 bg-app px-4" style={{paddingTop:insets.top+8,paddingBottom:insets.bottom}}>
        <Pressable accessibilityLabel="关闭审批" accessibilityRole="button" onPress={() => setApprovalId(null)} className="h-11 w-11 items-center justify-center rounded-full border border-hairline bg-raised"><X color={controlInk} size={22}/></Pressable>
        {approval?.interaction && <ScrollView contentContainerStyle={{paddingVertical:40}}><Text className="mb-5 px-4 text-[22px] text-ink">{approval.interaction.status === "pending" ? "Bot 需要你的批准" : "审批详情"}</Text><View className="rounded-2xl bg-panel p-4"><InteractionCard message={{...approval,interaction:approval.interaction}} /></View></ScrollView>}
      </View>
    </Modal>
    <View pointerEvents="box-none" style={{width: "100%", maxWidth: 722, alignSelf: "center", paddingHorizontal: 16}} className={compact ? "flex-row items-end gap-2" : ""}>
      {compact && attachmentButton}
      <View className={compact ? "min-w-0 flex-1 rounded-[23px] border border-hairline bg-raised" : "rounded-[16px] border border-hairline bg-panel p-[9px]"}>
        {files.length > 0 && <ScrollView horizontal style={{flexGrow:0}} className="p-2"><AttachmentTray rows={files} remove={key => store.clearAttachments(id,[key])} retry={key => store.retryAttachment(id,key)} /></ScrollView>}
        <View className={compact ? "flex-row items-end" : ""}>
      <TextInput ref={editor} value={text} onChangeText={v=>store.setDraft(id,v)} multiline maxLength={MAX_MESSAGE_LENGTH} placeholder={agent ? `向 ${agent.name} 提问` : "消息"} accessibilityLabel={agent ? `Message ${agent.name}` : "消息"} placeholderTextColor={colors["ink-secondary"]} className={compact ? "min-w-0 flex-1 max-h-32 min-h-11 px-3 py-2 text-[17px] text-ink" : "max-h-32 min-h-[48px] px-1 py-1 text-[14px] text-ink"} onKeyPress={e=>{const k=e.nativeEvent as {key:string;shiftKey?:boolean;isComposing?:boolean;repeat?:boolean;keyCode?:number};if(Platform.OS==="web" && k.key==="Enter" && !k.shiftKey && !k.isComposing && k.keyCode!==229){e.preventDefault();if (!k.repeat) void submit();}}}/>
        <View className="flex-row items-center justify-between">
        {!compact && attachmentButton}
      <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!enabled} onPress={submit} className="h-11 w-11 items-center justify-center"><View className={`h-8 w-8 items-center justify-center rounded-full ${enabled ? "bg-ink" : "bg-raised"}`}><ArrowUp size={21} strokeWidth={3} color={enabled ? colors.app : "#99999f"}/></View></Pressable>
        </View>
        </View>
      </View>
    </View>
    </View>
    </View>
  </KeyboardAvoidingView>;
}
