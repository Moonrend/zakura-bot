import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Platform, View, useWindowDimensions, Pressable } from "react-native";
import { useFocusEffect } from "expo-router";
import { AgentSidebar } from "@/components/AgentSidebar";
import { AgentInfoPane } from "@/components/AgentInfoPane";
import { BotThread } from "@/components/BotThread";
import { BackHandler } from "react-native";
import { CommandPalette } from "@/components/CommandPalette";
import { SignIn } from "@/components/SignIn";
import { useStore } from "@/lib/store";
import { useFocusOnRemoval } from "@/lib/use-focus-on-removal";
import { useScreenFocus } from "@/lib/use-screen-focus";

export default function HomeScreen() {
  const { width, height } = useWindowDimensions();
  const compact = width < 768;
  const { sidebarOpen, setSidebarOpen, settingsReady, settings, setThreadVisible, agents, selectedId } = useStore();
  const [infoOpen, setInfoOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const infoAgent = agents.find((item) => item.id === selectedId);
  // The desktop sidebar and modal have different lifetimes. Keep the user's
  // filters with the screen so resizing or reopening the drawer retains them.
  const [query, setQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const filters = { query, setQuery, unreadOnly, setUnreadOnly };
  const screenRef = useRef<View>(null);
  const desktopSidebarRef = useRef<View | null>(null);
  const agentListButtonRef = useRef<View | null>(null);
  const conversationFocusTarget = useCallback(() => {
    const screen = screenRef.current as unknown as HTMLElement | null;
    return screen?.querySelector<HTMLElement>('[data-testid="chat-transcript"], [role="region"][aria-label="Channel setup"]');
  }, []);
  useScreenFocus(screenRef, conversationFocusTarget, settingsReady);
  const restoreSidebarFocus = useCallback(() => {
    if (Platform.OS !== "web") return;
    const sidebar = desktopSidebarRef.current as unknown as HTMLElement | null;
    const list = sidebar?.querySelector<HTMLElement>('[role="region"][aria-label="Agent list"]');
    const menu = agentListButtonRef.current as unknown as HTMLElement | null;
    (list ?? menu)?.focus({ preventScroll: true });
  }, []);
  const setDesktopRemovalRef = useFocusOnRemoval(restoreSidebarFocus);
  const setDrawerRemovalRef = useFocusOnRemoval(restoreSidebarFocus);
  const setMenuRemovalRef = useFocusOnRemoval(restoreSidebarFocus);
  // The home screen stays mounted when a route is pushed on top; only open the
  // palette from the focused chat screen.
  const paletteFocusedRef = useRef(false);
  useFocusEffect(useCallback(() => {
    paletteFocusedRef.current = true;
    return () => { paletteFocusedRef.current = false; };
  }, []));
  const setDesktopSidebarRef = useCallback((node: View | null) => {
    setDesktopRemovalRef(node);
    desktopSidebarRef.current = node;
  }, [setDesktopRemovalRef]);
  const setAgentListButtonRef = useCallback((node: View | null) => {
    setMenuRemovalRef(node);
    agentListButtonRef.current = node;
  }, [setMenuRemovalRef]);

  useEffect(() => {
    // The desktop sidebar replaces the drawer; do not reopen an old drawer
    // when rotating or resizing back to a compact layout.
    setSidebarOpen(compact);
  }, [compact, setSidebarOpen]);

  useEffect(() => {
    // The info pane is a desktop overlay; compact screens use the agent-info route.
    if (compact) { setInfoOpen(false); setPaletteOpen(false); }
  }, [compact]);

  useEffect(() => {
    // The command palette is desktop-web only.
    if (Platform.OS !== "web" || compact) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!paletteFocusedRef.current) return;
      if ((event.metaKey || event.ctrlKey) && !event.altKey && (event.key === "k" || event.key === "K")) {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [compact]);

  useFocusEffect(useCallback(() => {
    setThreadVisible(!compact || !sidebarOpen);
    return () => setThreadVisible(false);
  }, [compact, sidebarOpen, setThreadVisible]));

  useEffect(() => {
    if (Platform.OS !== "android" || !compact || sidebarOpen) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => { setSidebarOpen(true); return true; });
    return () => subscription.remove();
  }, [compact, sidebarOpen, setSidebarOpen]);

  if (!settingsReady) {
    return <View className="flex-1 items-center justify-center bg-app" accessibilityLabel="Loading Zakura Bot">
      <ActivityIndicator color="#a8a8a8" />
    </View>;
  }

  if (!settings.onboardingComplete) return <SignIn />;
  return (
    <View ref={screenRef} className="flex-1 flex-row bg-app">
      {!compact ? (
        <View ref={setDesktopSidebarRef} className="w-80 shrink-0">
          <AgentSidebar {...filters} />
        </View>
      ) : null}
      <View className="min-w-0 flex-1" accessibilityElementsHidden={compact && sidebarOpen}
        importantForAccessibility={compact && sidebarOpen ? "no-hide-descendants" : "auto"}>
        <BotThread key={selectedId} id={selectedId} />
      </View>
      {!compact && infoOpen && infoAgent ? <>
        <Pressable className="absolute inset-0 bg-black/40" onPress={() => setInfoOpen(false)}
          accessible={false} focusable={false} />
        <View className="absolute inset-y-0 right-0 w-80 max-w-full border-l border-hairline bg-app" accessibilityViewIsModal>
          <AgentInfoPane key={infoAgent.id} agentId={infoAgent.id} onClose={() => setInfoOpen(false)} />
        </View>
      </> : null}
      {!compact && Platform.OS === "web" && paletteOpen ? (
        <CommandPalette onClose={() => setPaletteOpen(false)} />
      ) : null}
      <Modal transparent visible={compact && sidebarOpen} animationType="none"
        onRequestClose={() => setSidebarOpen(false)} statusBarTranslucent>
        {/* Web modals render outside the app root, so they need the same
            visible-height constraint when the search keyboard opens. */}
        <View className="flex-1" accessibilityViewIsModal style={Platform.OS === "web" ? { maxHeight: height } : undefined}>
          <Pressable className="absolute inset-0 bg-black/60" onPress={() => setSidebarOpen(false)}
            accessible={false} focusable={false} />
          <View ref={setDrawerRemovalRef} className="h-full" style={{ width }}>
            <AgentSidebar {...filters} />
          </View>
        </View>
      </Modal>
    </View>
  );
}
