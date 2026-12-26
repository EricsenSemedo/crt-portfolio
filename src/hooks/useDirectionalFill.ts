import { useState, type PointerEvent } from "react";

type FillOrigin = "top" | "bottom";

export default function useDirectionalFill<T extends HTMLElement>() {
  const [fillOrigin, setFillOrigin] = useState<FillOrigin>("bottom");
  const [fillVisible, setFillVisible] = useState(false);

  function pointerEdge(event: PointerEvent<T>): FillOrigin {
    const bounds = event.currentTarget.getBoundingClientRect();
    return event.clientY < bounds.top + bounds.height / 2 ? "top" : "bottom";
  }

  function handlePointerEnter(event: PointerEvent<T>) {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return false;
    setFillOrigin(pointerEdge(event));
    setFillVisible(true);
    return true;
  }

  function handlePointerLeave(event: PointerEvent<T>) {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return false;
    setFillOrigin(pointerEdge(event));
    setFillVisible(false);
    return true;
  }

  function handleFocus() {
    setFillOrigin("bottom");
    setFillVisible(true);
  }

  function handleBlur() {
    setFillVisible(false);
  }

  return { fillOrigin, fillVisible, handlePointerEnter, handlePointerLeave, handleFocus, handleBlur };
}
