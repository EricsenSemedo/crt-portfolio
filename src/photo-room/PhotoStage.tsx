import CRTStage, { type CRTStageProps } from "../components/CRTStage";
import { createPhotoScene } from "./createPhotoScene";

/** The room as a photograph with live screens: no 3D at all. */
export default function PhotoStage(props: Omit<CRTStageProps, "createScene">) {
  return <CRTStage {...props} createScene={createPhotoScene} />;
}
