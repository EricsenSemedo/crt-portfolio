import { useState } from "react";
import { FLOWS, FORMATS, setVariant, useVariant } from "./variant";

function Options<T extends string>({ name, options, value, onPick }: {
  name: string;
  options: readonly { id: T; name: string }[];
  value: T;
  onPick: (id: T) => void;
}) {
  return (
    <div className="proto-switcher__row" role="group" aria-label={name}>
      <span className="proto-switcher__name">{name}</span>
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={option.id === value} onClick={() => onPick(option.id)}>
          {option.name}
        </button>
      ))}
    </div>
  );
}

/** Prototype only: flips between the versions while staying on the same page. */
export default function ProtoSwitcher() {
  const { format, flow } = useVariant();
  const [open, setOpen] = useState(false);
  const formatName = FORMATS.find((option) => option.id === format)?.name;
  const flowName = FLOWS.find((option) => option.id === flow)?.name;

  return (
    <aside className={"proto-switcher" + (open ? " is-open" : "")} aria-label="Prototype versions" data-modal-companion>
      <button type="button" className="proto-switcher__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        Format: <b>{formatName}</b> Flow: <b>{flowName}</b> <span aria-hidden="true">{open ? "▾" : "▴"}</span>
      </button>
      <div className="proto-switcher__options">
        <Options name="Format" options={FORMATS} value={format} onPick={(id) => setVariant({ format: id })} />
        <Options name="Flow" options={FLOWS} value={flow} onPick={(id) => setVariant({ flow: id })} />
      </div>
    </aside>
  );
}
