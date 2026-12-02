import { useEffect, useRef, useState } from "react";
import { Text, View, Pressable } from "react-native";
import { ExternalLink } from "./ExternalLink";

const repository = "Moonrend/zakura-bot";
const installed = process.env.EXPO_PUBLIC_BUILD_SHA?.slice(0, 7);

export function ReleaseUpdates({ version }: { version: string }) {
  const [message, setMessage] = useState("");
  const [release, setRelease] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function check() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setMessage("");
    setRelease("");
    try {
      const response = await fetch(`https://api.github.com/repos/${repository}/releases/latest`, { signal: controller.signal });
      if (!response.ok) throw new Error();
      const latest = await response.json();
      const match = typeof latest.tag_name === "string" && /^android-([a-f0-9]{7})$/.exec(latest.tag_name);
      if (!match) throw new Error();
      if (controller.signal.aborted) return;
      if (installed === match[1]) setMessage("You’re running the latest Android release.");
      else {
        setMessage(`Latest Android release · ${match[1]}`);
        setRelease(`https://github.com/${repository}/releases/tag/${latest.tag_name}`);
      }
    } catch {
      if (!controller.signal.aborted) setMessage("Couldn’t check GitHub Releases. Try again.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <View className="gap-3 rounded-2xl bg-panel p-4">
    <Text accessibilityRole="header" className="text-[17px] font-semibold text-ink">App updates</Text>
    <Text className="text-sm text-ink-secondary">Installed version {version}{installed ? ` (${installed})` : ""}</Text>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void check()} className="min-h-11 justify-center">
      <Text className="text-base text-accent">{busy ? "Checking…" : "Check for updates"}</Text>
    </Pressable>
    {message && <Text accessibilityLiveRegion="polite" className="text-sm text-ink-secondary">{message}</Text>}
    {release && <ExternalLink url={release} label="View Android release" />}
  </View>;
}
