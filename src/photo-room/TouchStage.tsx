import CRTStage, { type CRTStageProps } from "../components/CRTStage";
import { createTouchScene } from "./createTouchScene";

/** The photo room at once, and live 3D once a mouse touches it. */
export default function TouchStage(props: Omit<CRTStageProps, "createScene">) {
  return <CRTStage {...props} createScene={createTouchScene} />;
}
