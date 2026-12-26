import { createPortfolioScene } from "../three/createPortfolioScene";
import CRTStage, { type CRTStageProps } from "./CRTStage";

/** The live 3D room. */
export default function ThreeCRTStage(props: Omit<CRTStageProps, "createScene">) {
  return <CRTStage {...props} createScene={createPortfolioScene} />;
}
