import ImageViewing from "react-native-image-viewing";
import { useReducedMotion } from "@/lib/use-reduced-motion";

export type MediaViewerProps = {visible: boolean; uri: string | null; alt?: string; onClose: () => void};

export function MediaViewer({visible, uri, onClose}: MediaViewerProps) {
  const reduced = useReducedMotion();
  if (!visible || !uri) return null;
  return <ImageViewing images={[{uri}]} imageIndex={0} visible onRequestClose={onClose}
    animationType={reduced ? "none" : "fade"} swipeToCloseEnabled doubleTapToZoomEnabled />;
}
