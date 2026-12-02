import { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { AgentMood } from "@/lib/agent-mood";
import geometry from "./geometry.json";

const motion: Record<AgentMood, [number, number, number, number]> = {
  idle:[0,0,0,0], sleeping:[0,0,0,0], sad:[0,0,-6,0], thinking:[0,-1,6,1000],
  searching:[2,0,10,650], writing:[1,1,5,320], receiving:[0,1,0,720],
  sending:[2,-2,-6,530], uploading:[0,-3,0,610], listening:[0,0,5,1250], working:[0,-1,8,460],
};
export function AgentCharacter({mood,size,reduced,dark}: {mood:AgentMood;size:number;reduced:boolean;dark:boolean}) {
  const phase = useRef(new Animated.Value(0)).current;
  const [x,y,tilt,duration] = motion[mood];
  useEffect(() => {
    phase.setValue(0);
    if (reduced || !duration) return;
    const ease = (toValue:number) => Animated.timing(phase,{toValue,duration,easing:Easing.inOut(Easing.sin),useNativeDriver:true,isInteraction:false});
    const loop = Animated.loop(Animated.sequence([ease(1),ease(0)]));
    loop.start(); return () => loop.stop();
  }, [mood, duration, reduced, phase]);
  const fg = dark ? "#eeeae4" : "#202020";
  const eyes = dark ? "#212121" : "#fafafa";
  return <Animated.View accessible={false} style={{width:size,height:size, transform:[{translateX:Animated.multiply(phase,x)},{translateY:Animated.multiply(phase,y)},{rotate:phase.interpolate({inputRange:[0,1],outputRange:["0deg",`${tilt}deg`]})}]}}>
    <Svg width={size} height={size} viewBox="-18 -18 275 275"><Path d={geometry.body} fill={fg}/>{geometry.eyes[mood].map((d,i)=><Path key={i} d={d} fill={eyes}/>)}
      {mood === "searching" && <><Circle cx={175} cy={145} r={31} fill={eyes} stroke={fg} strokeWidth={12}/><Path d="M197 168l31 33" stroke={fg} strokeWidth={16} strokeLinecap="round"/></>}
      {mood === "writing" && <Path d="M150 192l9-34 53-53 22 22-54 53z" fill={eyes} stroke={fg} strokeWidth={8}/>}
    </Svg>
  </Animated.View>;
}
