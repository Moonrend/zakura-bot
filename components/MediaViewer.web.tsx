import Lightbox from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import type { MediaViewerProps } from "./MediaViewer";

export function MediaViewer({visible, uri, alt, onClose}: MediaViewerProps) {
  if (!uri || !visible) return null;
  return <Lightbox open close={onClose} slides={[{src:uri,alt}]} plugins={[Zoom]}
    labels={{Close:"Close image"}} carousel={{finite:true}} render={{buttonPrev:()=>null,buttonNext:()=>null}} />;
}
