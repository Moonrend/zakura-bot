import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, BackHandler, Modal, Platform, View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "expo-router";
import { AgentSidebar } from "@/components/AgentSidebar";
import { BotThread } from "@/components/BotThread";
import { CommandPalette } from "@/components/CommandPalette";
import { SignIn } from "@/components/SignIn";
import { useStore } from "@/lib/store";

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const compact = width < 768;
  const { selectedId, settings, settingsReady, sidebarOpen, setSidebarOpen, setThreadVisible } = useStore();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const filters = { query, setQuery, unreadOnly, setUnreadOnly };
  useEffect(() => { setSidebarOpen(compact); }, [compact, setSidebarOpen]);
  useFocusEffect(useCallback(() => {
    setThreadVisible(!compact || !sidebarOpen);
    return () => setThreadVisible(false);
  }, [compact, sidebarOpen, setThreadVisible]));
  useFocusEffect(useCallback(() => {
    if (Platform.OS === "android" && compact && !sidebarOpen) {
      const listener = BackHandler.addEventListener("hardwareBackPress", () => { setSidebarOpen(true); return true; });
      return () => listener.remove();
    }
    if (Platform.OS !== "web") return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && compact) setSidebarOpen(!sidebarOpen);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !compact) {
        event.preventDefault(); setPaletteOpen(open => !open);
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [compact, sidebarOpen, setSidebarOpen]));
  if (!settingsReady) return <View className="flex-1 items-center justify-center bg-app"><ActivityIndicator /></View>;
  if (!settings.onboardingComplete) return <SignIn />;
  return <View className="flex-1 flex-row bg-app">
    {!compact && <View className="w-80"><AgentSidebar {...filters} /></View>}
    <BotThread key={selectedId} id={selectedId} />
    {!compact && paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    <Modal visible={compact && sidebarOpen} onRequestClose={() => setSidebarOpen(false)} animationType="none"><AgentSidebar {...filters} /></Modal>
  </View>;
}
