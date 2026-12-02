import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, useColorScheme, View } from "react-native";
import { ArrowDown, ArrowUp, Check, Pencil, Trash2, UsersRound, ChevronRight, X } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/channel";
import { botGroupKey, type GroupAction } from "@/lib/groups";
import { Field } from "@/components/ui/Field";
import { BlobAvatar } from "@/components/BlobAvatar";
import { avatarFields } from "@/lib/avatar";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { resolveTheme, themeColors } from "@/lib/theme";
import { cn } from "@/lib/cn";

const CIRCLE = "h-11 w-11 items-center justify-center rounded-full active:bg-raised-hover";
const SMALL = "h-11 w-11 items-center justify-center rounded-full active:bg-raised";


export default function GroupsScreen() {
  const { agents, groups, groupsReady, updateGroups, canManage, settings, request, reconnect } = useStore();
  const colors = themeColors(resolveTheme(settings.theme, useColorScheme()));
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [step,setStep] = useState<"members" | "name" | null>(null);
  const reduced = useReducedMotion();
  const [search,setSearch] = useState("");
  function closeCreation() { if (!saving) {setStep(null);setError(null);} }
  const [chatName, setChatName] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renamed, setRenamed] = useState("");
  const [moving, setMoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  async function change(action: GroupAction) {
    setError(null); setSaving(true);
    try { await updateGroups(action); setRenaming(null); setMoving(null); if (action.type === "create") setName(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save groups."); }
    finally { setSaving(false); }
  }
  const groupSpace = settings.spaceId ?? agents.find(agent => agent.id === members[0])?.spaceId;
  const availableMembers = agents.filter(agent => !groupSpace || agent.spaceId === groupSpace);
  const disabled = saving || !groupsReady;
  return <ScrollView className="flex-1 bg-app" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 24), maxWidth: 680, width: "100%", alignSelf: "center" }}>
    <View className="mb-4 flex-row items-center justify-between">
      <Text accessibilityRole="header" className="text-[32px] font-bold tracking-tight text-ink">Groups</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Close groups" className={CIRCLE} onPress={() => router.dismissTo("/")}><X size={20} color={colors["ink-secondary"]} /></Pressable>
    </View>
    {canManage && agents.length >= 2 && <Pressable accessibilityRole="button" onPress={() => {setMembers([]);setChatName("");setSearch("");setError(null);setStep("members");}} className="mb-5 flex-row items-center gap-3 rounded-2xl bg-panel px-4 py-3 active:bg-raised">
      <View className="h-10 w-10 items-center justify-center rounded-full bg-app"><UsersRound size={21} color={colors.ink}/></View><Text className="flex-1 text-[17px] font-semibold text-ink">New group chat</Text><ChevronRight size={18} color={colors["ink-secondary"]}/>
    </Pressable>}
    <Modal visible={step !== null} animationType={reduced ? "none" : "slide"} presentationStyle="pageSheet" onRequestClose={closeCreation}>
      <View accessibilityViewIsModal className="flex-1 bg-app" style={{paddingTop:Math.max(insets.top,12),paddingBottom:Math.max(insets.bottom,12)}}>
        <View className="flex-row items-center justify-between border-b border-hairline px-4 py-2">
          <Pressable disabled={saving} accessibilityRole="button" onPress={step === "name" ? () => setStep("members") : closeCreation}><Text className="py-2 text-base text-accent">{step === "name" ? "Back" : "Cancel"}</Text></Pressable>
          <Text accessibilityRole="header" className="text-[17px] font-semibold text-ink">{step === "name" ? "New group chat" : "Add members"}</Text>
          {step === "members" ? <Pressable accessibilityRole="button" disabled={members.length<2} onPress={() => setStep("name")}><Text className={cn("py-2 font-semibold text-accent",members.length<2 && "opacity-40")}>Next</Text></Pressable> : <Pressable accessibilityRole="button" accessibilityLabel="Create group chat" disabled={saving || !chatName.trim()} onPress={async () => {
            setSaving(true);setError(null);
            try {await request("/api/zakurabot/groups",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:chatName.trim(),members,spaceId:groupSpace})});setStep(null);await reconnect();router.dismissTo("/");}
            catch(cause){setError(cause instanceof Error ? cause.message : String(cause));}finally{setSaving(false);}
          }}><Text className={cn("py-2 font-semibold text-accent",(saving || !chatName.trim()) && "opacity-40")}>Create</Text></Pressable>}
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,width:"100%",maxWidth:640,alignSelf:"center"}}>
          {step === "name" ? <View className="mb-5 flex-row items-center gap-4"><View className="h-14 w-14 items-center justify-center rounded-full bg-panel"><UsersRound color={colors.ink} size={28}/></View><TextInput autoFocus value={chatName} onChangeText={setChatName} maxLength={100} placeholder="Group chat name" accessibilityLabel="Group chat name" className="min-h-12 flex-1 border-b border-hairline text-lg text-ink"/></View> : <Field containerClassName="mb-4 rounded-xl bg-panel" placeholderTextColor={colors["ink-secondary"]} accessibilityLabel="Search members" placeholder="Search members" value={search} onChangeText={setSearch}/>}
          <Text className="mb-2 px-1 text-sm font-medium text-ink-secondary">{members.length} / 8 members</Text>
          {availableMembers.filter(agent => step === "name" ? members.includes(agent.id) : agent.name.toLowerCase().includes(search.trim().toLowerCase())).map(agent => <Pressable key={agent.id} accessibilityRole="checkbox" accessibilityState={{checked:members.includes(agent.id)}} disabled={step === "name" || (!members.includes(agent.id) && members.length>=8)} onPress={() => setMembers(items => items.includes(agent.id) ? items.filter(id => id!==agent.id) : [...items,agent.id])} className="flex-row items-center gap-3 border-b border-hairline py-3"><BlobAvatar size={38} name={agent.name} {...avatarFields(agent)}/><View className="flex-1"><Text className="text-base font-medium text-ink">{agent.name}</Text><Text className="text-xs text-ink-secondary">{agent.spaceName}</Text></View>{step === "members" && <View className={cn("h-6 w-6 items-center justify-center rounded-full border border-hairline",members.includes(agent.id) && "border-accent bg-accent")}>{members.includes(agent.id) && <Check size={16} color="white"/>}</View>}</Pressable>)}
          {error && <Text accessibilityRole="alert" className="mt-2 text-danger">{error}</Text>}
        </ScrollView>
      </View>
    </Modal>
    <Text accessibilityRole="header" className="mb-2 px-4 text-[13px] text-ink-secondary">Conversation folders</Text>
    <View className="mb-4 overflow-hidden rounded-3xl bg-panel">
      <View className="mx-4 min-h-14 flex-row items-center gap-3 py-2">
        <TextInput accessibilityLabel="New group name" value={name} onChangeText={setName} placeholder="New group" placeholderTextColor="#8a8a8a" maxLength={64}
          className="min-h-11 min-w-0 flex-1 text-[17px] text-ink" />
        <Pressable disabled={disabled || !name.trim()} accessibilityRole="button" accessibilityLabel="Create group" onPress={() => void change({ type: "create", id: uid("group"), name })}
          className={cn("min-h-10 justify-center rounded-full bg-ink px-4", (disabled || !name.trim()) && "opacity-40")}><Text className="font-semibold text-app">Create</Text></Pressable>
      </View>
      {groups.sections.map((section, index) => <View key={section.id} className="mx-4 min-h-14 flex-row items-center gap-1 border-t border-hairline py-2" testID={`group-${section.id}`}>
        {renaming === section.id ? <>
          <TextInput accessibilityLabel="Rename group" value={renamed} onChangeText={setRenamed} maxLength={64} className="min-h-11 min-w-0 flex-1 text-[17px] text-ink" />
          <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel="Save group name" onPress={() => void change({ type: "rename", id: section.id, name: renamed })} className={SMALL}><Check size={18} color={colors["ink-secondary"]} /></Pressable>
        </> : <>
          <Text className="min-w-0 flex-1 text-[17px] text-ink" numberOfLines={1}>{section.name}</Text>
          <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={`Rename ${section.name}`} onPress={() => { setRenaming(section.id); setRenamed(section.name); }} className={SMALL}><Pencil size={16} color={colors["ink-secondary"]} /></Pressable>
          <Pressable disabled={disabled || index === 0} accessibilityRole="button" accessibilityLabel={`Move ${section.name} up`} onPress={() => void change({ type: "move", id: section.id, direction: -1 })} className={cn(SMALL, index === 0 && "opacity-30")}><ArrowUp size={16} color={colors["ink-secondary"]} /></Pressable>
          <Pressable disabled={disabled || index === groups.sections.length - 1} accessibilityRole="button" accessibilityLabel={`Move ${section.name} down`} onPress={() => void change({ type: "move", id: section.id, direction: 1 })} className={cn(SMALL, index === groups.sections.length - 1 && "opacity-30")}><ArrowDown size={16} color={colors["ink-secondary"]} /></Pressable>
          <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={`Delete ${section.name}`} onPress={() => void change({ type: "delete", id: section.id })} className={SMALL}><Trash2 size={16} color="#ff5667" /></Pressable>
        </>}
      </View>)}
    </View>
    <Text accessibilityRole="header" className="mb-2 px-4 text-[13px] text-ink-secondary">Bots</Text>
    <View className="mb-4 overflow-hidden rounded-3xl bg-panel">
      {agents.map((agent, index) => {
        const key = botGroupKey(agent), sectionId = groups.assignments[key];
        return <View key={agent.id} className={cn("mx-4", index > 0 && "border-t border-hairline")}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Move ${agent.name} to group`} disabled={disabled} onPress={() => setMoving(moving === key ? null : key)}
            className="min-h-14 flex-row items-center justify-between gap-3 py-3">
            <Text className="min-w-0 flex-1 text-[17px] text-ink" numberOfLines={1}>{agent.name}</Text>
            <Text className="text-[15px] text-ink-secondary" numberOfLines={1}>{groups.sections.find((row) => row.id === sectionId)?.name ?? "Ungrouped"}</Text>
          </Pressable>
          {moving === key ? <View className="flex-row flex-wrap gap-2 pb-3">{[{ id: "", name: "Ungrouped" }, ...groups.sections].map((section) => <Pressable key={section.id} disabled={disabled} accessibilityRole="button" accessibilityLabel={`Place ${agent.name} in ${section.name}`}
            onPress={() => void change({ type: "assign", botKey: key, sectionId: section.id || null })}
            className={cn("min-h-10 justify-center rounded-full px-4", (section.id || undefined) === sectionId ? "bg-ink" : "bg-raised")}>
            <Text className={(section.id || undefined) === sectionId ? "font-semibold text-app" : "text-ink"}>{section.name}</Text></Pressable>)}</View> : null}
        </View>;
      })}
    </View>
    {error ? <Text accessibilityRole="alert" className="mt-2 px-4 text-[13px] text-danger">{error}</Text> : null}
  </ScrollView>;
}
