import { useEffect, useRef } from "react";
import { Animated, Text, View } from "react-native";
import { useReducedMotion } from "@/lib/use-reduced-motion";

export function TypingBubble({ label, showLabel = false }: { label: string; showLabel?: boolean }) {
  const phase = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.timing(phase, { toValue: 1, duration: 1200, useNativeDriver: true, isInteraction: false }));
    loop.start();
    return () => { loop.stop(); phase.setValue(0); };
  }, [phase, reduced]);
  return <View accessible accessibilityLabel={label} accessibilityLiveRegion="polite" className="my-1 h-8 flex-row items-center gap-1 self-start rounded-xl rounded-bl-sm bg-panel px-3">
    {showLabel && <Text className="mr-1 text-xs text-ink-secondary">{label}</Text>}
    {[0,1,2].map(i => <Animated.View key={i} className="h-1.5 w-1.5 rounded-full bg-ink-secondary" style={{opacity: reduced ? 0.7 : phase.interpolate({inputRange:[0,0.15+i*0.17,0.45+i*0.17,1],outputRange:[0.4,1,0.4,0.4]})}} />)}
  </View>;
}
