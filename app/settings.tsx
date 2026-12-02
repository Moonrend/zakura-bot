import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { Check, ChevronRight, Plus } from "lucide-react-native";
import { useRouter } from "expo-router";
import Head from "expo-router/head";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "@/lib/store";
import { validateLiveSettings } from "@/lib/channel";
import { applyTheme } from "@/lib/settings";
import { DEFAULT_SETTINGS, type ThemePreference } from "@/lib/types";
import { ReleaseUpdates } from "@/components/ReleaseUpdates";
import { FeedbackSheet } from "@/components/FeedbackSheet";
import { PluginsModal } from "@/components/PluginsModal";
import { useScreenFocus } from "@/lib/use-screen-focus";
import { useFocusOnRemoval } from "@/lib/use-focus-on-removal";
import { cn } from "@/lib/cn";

const ICON = "#8a8a8a";

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "Follow system" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function instanceHost(value: string): string {
  try { return new URL(value).hostname; } catch { return value; }
}

// Grok Bot settings: sparse cards of rows, no explanatory prose.
function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <View className={cn("mb-4 overflow-hidden rounded-3xl bg-panel", className)}>{children}</View>;
}
function Row({ children, first, className }: { children: ReactNode; first?: boolean; className?: string }) {
  return <View className={cn("mx-4 min-h-14 flex-row items-center justify-between gap-4 py-3", !first && "border-t border-hairline", className)}>{children}</View>;
}

export default function SettingsScreen() {
  const { settings, settingsReady, updateSettings, profiles, switchInstance, signOut, authNotice, spaces, switchSpace } = useStore();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<"General" | "Updates">("General");
  const [baseUrl, setBaseUrl] = useState(settings.zakuraBaseUrl);
  const [token, setToken] = useState(settings.authToken);
  const [useMock, setUseMock] = useState(settings.useMockChannel);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [pluginsOpen, setPluginsOpen] = useState(false);
  const screenRef = useRef<ScrollView>(null);
  const headingRef = useRef<Text>(null);
  const headingFocusTarget = useCallback(() => headingRef.current as unknown as HTMLElement | null, []);
  useScreenFocus(screenRef, headingFocusTarget);
  const actionsRef = useRef<View>(null);
  const focusActions = useCallback(() => {
    if (Platform.OS === "web") (actionsRef.current as unknown as HTMLElement | null)?.focus({ preventScroll: true });
  }, []);
  const saveRef = useFocusOnRemoval(focusActions);

  useEffect(() => {
    if (!settingsReady || dirty) return;
    setBaseUrl(settings.zakuraBaseUrl);
    setToken(settings.authToken);
    setUseMock(settings.useMockChannel);
  }, [settings, settingsReady, dirty]);

  const edit = () => { setDirty(true); setSaved(false); setError(null); };
  const onSave = async () => {
    if (saving || !settingsReady) return;
    const next = { zakuraBaseUrl: baseUrl.trim() || (useMock ? DEFAULT_SETTINGS.zakuraBaseUrl : ""), authToken: token.trim(), useMockChannel: useMock };
    const problem = useMock ? null : validateLiveSettings({ baseUrl: next.zakuraBaseUrl, token: next.authToken });
    if (problem) { setError(problem); return; }
    setSaving(true);
    setError(null);
    try {
      await updateSettings(next);
      setSaved(true);
      setDirty(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save settings. Please try again.");
    } finally {
      setSaving(false);
    }
  };
  const close = () => router.canGoBack() ? router.back() : router.replace("/");
  const version = Constants.expoConfig?.version ?? "";
  const theme: ThemePreference = settings.theme ?? "system";
  const activeProfile = profiles.find((profile) => profile.id === settings.profileId);
  const accountLabel = settings.useMockChannel ? "Demo mode" : activeProfile?.label ?? instanceHost(settings.zakuraBaseUrl);
  const chooseTheme = (value: ThemePreference) => {
    if (value === theme || !settingsReady) return;
    applyTheme(value);
    void updateSettings({ theme: value, onboardingComplete: settings.onboardingComplete })
      .catch((cause: Error) => setError(cause.message));
  };
  const confirmSignOutNow = () => {
    setConfirmSignOut(false);
    setSaving(true);
    void signOut().then(() => router.dismissTo("/")).catch((cause: Error) => setError(cause.message)).finally(() => setSaving(false));
  };
  const input = "min-w-0 flex-1 py-2 text-right text-[16px] text-ink";

  return (
    <ScrollView ref={screenRef} className="flex-1 bg-app" keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 24), width: "100%", maxWidth: 680, alignSelf: "center" }}>
      <Head><title>Settings · Zakura Bot</title></Head>
      <View className="mb-3 flex-row items-center justify-between px-2">
        <Text ref={headingRef} {...(Platform.OS === "web" ? { tabIndex: -1 } : {})} accessibilityRole="header" className="text-[30px] font-bold tracking-tight text-ink">Settings</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close settings" onPress={close} className="min-h-11 justify-center px-2"><Text className="text-base text-accent">Close</Text></Pressable>
      </View>
      <View className="mb-5 flex-row rounded-xl bg-panel p-1">
        {(["General", "Updates"] as const).map(item => <Pressable key={item} accessibilityRole="tab" accessibilityState={{selected: section === item}} onPress={() => setSection(item)} className={cn("min-h-11 flex-1 items-center justify-center rounded-lg",section === item && "bg-raised")}><Text className={cn("text-[15px]", section === item ? "font-semibold text-ink" : "text-ink-secondary")}>{item}</Text></Pressable>)}
      </View>
      {section === "Updates" ? <ReleaseUpdates version={version} /> : <>
      <Text className="mb-2 px-4 text-[13px] text-ink-secondary" accessibilityRole="header">Your connection</Text>
      <Card>
        <Row first>
          <Text className="text-[17px] text-ink">Demo mode</Text>
          <Switch value={useMock} onValueChange={(value) => { edit(); setUseMock(value); }}
            disabled={!settingsReady || saving} accessibilityLabel="Use mock channel"
            trackColor={{ false: "#444", true: "#fcfcfc" }} thumbColor={useMock ? "#070707" : "#fcfcfc"} />
        </Row>
      </Card>

      {spaces.length > 0 ? <Card>
        <Text className="px-4 pt-3 pb-1 text-[13px] text-ink-secondary">Space</Text>
        <Pressable accessibilityRole="button" onPress={() => { void switchSpace(null).catch((cause: Error) => setError(cause.message)); }}><Row first><Text className="flex-1 text-[17px] text-ink">All spaces</Text>{!settings.spaceId && <Check size={18} color="#fcfcfc" />}</Row></Pressable>
        {spaces.map((space) => {
          const active = settings.spaceId === space.id;
          return <Pressable key={space.id} accessibilityRole="button" accessibilityLabel={`Switch to space ${space.name}`}
            onPress={() => { void switchSpace(space).catch((cause: Error) => setError(cause.message)); }}
            className="active:bg-raised/40">
            <Row>
              <View className="min-w-0 flex-1">
                <Text className="text-[17px] text-ink" numberOfLines={1}>{space.name}</Text>
                <Text className="mt-0.5 text-[13px] text-ink-secondary" numberOfLines={1}>
                  {space.agentCount} {space.agentCount === 1 ? "agent" : "agents"}
                </Text>
              </View>
              {active ? <Check size={18} color="#fcfcfc" /> : <ChevronRight size={18} color={ICON} />}
            </Row>
          </Pressable>;
        })}
      </Card> : null}

      <Card>
        {profiles.map((profile, index) => {
          const active = settings.profileId === profile.id && !settings.useMockChannel;
          return <Pressable key={profile.id} accessibilityRole="button" accessibilityLabel={`Switch to ${profile.label}`}
            onPress={() => { void switchInstance(profile.id).then(() => { setDirty(false); setError(null); }).catch((cause: Error) => setError(cause.message)); }}
            className="active:bg-raised/40">
            <Row first={index === 0}>
              <View className="min-w-0 flex-1">
                <Text className="text-[17px] text-ink" numberOfLines={1}>{profile.label}</Text>
                <Text className="mt-0.5 text-[13px] text-ink-secondary" numberOfLines={1}>{profile.baseUrl}</Text>
              </View>
              {active ? <Check size={18} color="#fcfcfc" /> : <ChevronRight size={18} color={ICON} />}
            </Row>
          </Pressable>;
        })}
        <Pressable accessibilityRole="button" accessibilityLabel="Add instance" onPress={() => router.push("/login")} className="active:bg-raised/40">
          <Row first={profiles.length === 0}>
            <Text className="text-[17px] text-ink">Add instance</Text>
            <Plus size={18} color={ICON} />
          </Row>
        </Pressable>
      </Card>

      <Card>
        <Row first>
          <Text className="text-[17px] text-ink">Base URL</Text>
          <TextInput value={baseUrl} onChangeText={(value) => { edit(); setBaseUrl(value); }}
            editable={settingsReady && !saving} autoCapitalize="none" autoCorrect={false} keyboardType="url"
            accessibilityLabel="Zakura Base URL" placeholder="https://zakura.example.com" placeholderTextColor="#8a8a8a" className={input} />
        </Row>
        <Row>
          <Text className="text-[17px] text-ink">Token</Text>
          <TextInput value={token} onChangeText={(value) => { edit(); setToken(value); }}
            editable={settingsReady && !saving} autoCapitalize="none" autoCorrect={false} autoComplete="off" secureTextEntry
            accessibilityLabel="Auth token" placeholder="OAuth access token" placeholderTextColor="#8a8a8a" className={input} />
        </Row>
      </Card>

      <Text className="mb-2 px-4 text-[13px] text-ink-secondary">Appearance</Text>
      <Card>
        {THEMES.map((option, index) => {
          const active = option.value === theme;
          return <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={`Theme: ${option.label}`}
            disabled={!settingsReady} onPress={() => chooseTheme(option.value)} className="active:bg-raised/40">
            <Row first={index === 0}>
              <Text className="text-[17px] text-ink">{option.label}</Text>
              {active ? <Check size={18} color="#fcfcfc" /> : null}
            </Row>
          </Pressable>;
        })}
      </Card>

      <Card>
        <Pressable accessibilityRole="button" accessibilityLabel="Plugins" onPress={() => setPluginsOpen(true)} className="active:bg-raised/40">
          <Row first>
            <Text className="text-[17px] text-ink">Plugins</Text>
            <ChevronRight size={18} color={ICON} />
          </Row>
        </Pressable>
      </Card>

      {settings.onboardingComplete ? <>
        <Text className="mb-2 px-4 text-[13px] text-ink-secondary">Account</Text>
        <Card>
          <Row first>
            <View className="min-w-0 flex-1">
              <Text className="text-[17px] text-ink" numberOfLines={1}>{accountLabel}</Text>
              <Text className="mt-0.5 text-[13px] text-ink-secondary" numberOfLines={1}>{settings.zakuraBaseUrl}</Text>
            </View>
          </Row>
          <Pressable accessibilityRole="button" accessibilityLabel="Sign out" disabled={saving}
            onPress={() => setConfirmSignOut(true)} className="active:bg-raised/40">
            <Row><Text className="text-[17px] text-danger">Sign out</Text></Row>
          </Pressable>
        </Card>
      </> : null}

      <Card>
        <Row first>
          <Text className="text-[17px] text-ink">About</Text>
          <Text className="text-[15px] text-ink-secondary">{version ? `Version ${version}` : "Zakura Bot"}</Text>
        </Row>
        <Pressable accessibilityRole="button" accessibilityLabel="Send feedback" onPress={() => setFeedbackOpen(true)} className="active:bg-raised/40">
          <Row>
            <Text className="text-[17px] text-ink">Send feedback</Text>
            <ChevronRight size={18} color={ICON} />
          </Row>
        </Pressable>
      </Card>

      {error || authNotice ? <View className="mb-4 px-4" accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Text className="text-[13px] leading-5 text-danger">{error ?? authNotice}</Text>
      </View> : null}
      <View ref={actionsRef} tabIndex={Platform.OS === "web" ? -1 : undefined}
        role={Platform.OS === "web" ? "group" : undefined} accessibilityLabel="Settings actions">
        <Pressable ref={saveRef} onPress={() => void onSave()} disabled={!settingsReady || saving}
          accessibilityRole="button" accessibilityLabel="Save settings" aria-busy={saving} accessibilityState={{ disabled: !settingsReady || saving, busy: saving }}
          className="min-h-12 flex-row items-center justify-center gap-2 rounded-full bg-ink py-3 active:opacity-80">
          {saving ? <ActivityIndicator size="small" color="#070707" /> : saved ? <Check size={18} color="#070707" /> : null}
          <Text className="text-[16px] font-semibold text-app">{saving ? "Saving…" : saved ? "Saved" : "Save"}</Text>
        </Pressable>
        <Text accessibilityLiveRegion="polite" className="mt-2 text-center text-[12px] text-ink-secondary">{saved ? "Settings saved on this device." : " "}</Text>
      </View>
      </>}

      <Modal visible={confirmSignOut} transparent animationType="fade" onRequestClose={() => setConfirmSignOut(false)} statusBarTranslucent>
        <View className="flex-1 items-center justify-center bg-black/60 px-6" accessibilityViewIsModal>
          <Pressable className="absolute inset-0" onPress={() => setConfirmSignOut(false)} accessibilityLabel="Cancel sign out" accessible={false} focusable={false} />
          <View className="w-full max-w-sm rounded-3xl bg-panel p-5">
            <Text className="text-[17px] font-medium text-ink">Sign out?</Text>
            <Text className="mt-1 text-[14px] leading-5 text-ink-secondary">You'll need to sign in again.</Text>
            <View className="mt-5 flex-row items-center justify-end gap-1">
              <Pressable onPress={() => setConfirmSignOut(false)} accessibilityRole="button" accessibilityLabel="Cancel sign out"
                className="min-h-11 items-center justify-center rounded-full px-4 active:bg-raised/40">
                <Text className="text-[15px] text-ink-secondary">Cancel</Text>
              </Pressable>
              <Pressable onPress={confirmSignOutNow} accessibilityRole="button" accessibilityLabel="Confirm sign out"
                className="min-h-11 items-center justify-center rounded-full px-4 active:bg-raised/40">
                <Text className="text-[15px] font-semibold text-danger">Sign out</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <FeedbackSheet visible={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      <PluginsModal visible={pluginsOpen} onClose={() => setPluginsOpen(false)} />
    </ScrollView>
  );
}
