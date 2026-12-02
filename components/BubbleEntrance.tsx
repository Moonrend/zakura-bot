import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, View } from "react-native";

/** Grow the list cell and its contents together so adjacent messages slide. */
export function BubbleEntrance({ children, fromHeight, reduced, mine = false }: {
  children: ReactNode; fromHeight?: number; reduced: boolean; mine?: boolean;
}) {
  const [start] = useState(reduced ? undefined : fromHeight);
  const [done, setDone] = useState(start === undefined);
  const [height, setHeight] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) { setDone(true); return; }
    if (done || !height) return;
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 240, easing: Easing.bezier(.2,.75,.25,1), useNativeDriver: false, isInteraction: false,
    });
    animation.start(({finished}) => { if (finished) setDone(true); });
    return () => animation.stop();
  }, [reduced, done, height, progress]);
  const moving = !done && !reduced;
  return <Animated.View style={moving ? {overflow: "hidden", height: progress.interpolate({inputRange:[0,1],outputRange:[start ?? 0,height || (start ?? 0)]})} : undefined}>
    <Animated.View style={moving ? {position:"absolute", top:0,left:0,right:0, opacity:progress.interpolate({inputRange:[0,1],outputRange:[.25,1]}), transformOrigin:mine ? "right bottom" : "left bottom", transform:[{scale:progress.interpolate({inputRange:[0,1],outputRange:[start ? .94 : .8,1]})}]} : undefined}>
      <View onLayout={moving ? event => setHeight(event.nativeEvent.layout.height) : undefined}>{children}</View>
    </Animated.View>
  </Animated.View>;
}
