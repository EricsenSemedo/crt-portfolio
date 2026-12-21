import { type HTMLAttributes } from "react";
import useScrambleText from "../hooks/useScrambleText";

interface ScrambleHeadingProps extends HTMLAttributes<HTMLHeadingElement> {
  as?: "h1" | "h2" | "h3";
  children: string;
  delay?: number;
}

/** Each word with the index of its first letter, so scrambled glyphs line up with the real text. */
function splitWords(text: string) {
  let start = 0;
  return text.split(" ").map((word) => {
    const entry = { word, start };
    start += word.length + 1;
    return entry;
  });
}

export default function ScrambleHeading({
  as: Heading = "h1",
  children,
  delay = 360,
  ...props
}: ScrambleHeadingProps) {
  const label = useScrambleText(children, false, { autoPlay: "touch", delay });
  const shown = label.visibleLabel;
  const scrambling = shown !== children && shown.length === children.length;

  // Scramble glyphs are wider than the letters they replace and would rewrap the heading,
  // moving everything below it. The real letters keep the box; each glyph sits over its own letter.
  return (
    <Heading {...props} aria-label={children}>
      {scrambling ? splitWords(children).map(({ word, start }) => (
        <span key={start}>
          {start > 0 && " "}
          <span className="whitespace-nowrap">
            {[...word].map((character, offset) => (
              <span key={offset} className="relative inline-block">
                <span className="invisible">{character}</span>
                <span className="absolute inset-y-0 left-1/2 -translate-x-1/2" aria-hidden="true">
                  {shown[start + offset]}
                </span>
              </span>
            ))}
          </span>
        </span>
      )) : shown}
    </Heading>
  );
}
