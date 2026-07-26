import Lottie from "lottie-react";
import idleAnimation from "../data/idleAnimation";
import type { PetId } from "../types";

export const pets: { id: PetId; name: string; color: string }[] = [
  { id: "roli", name: "Roli", color: "#f2a56f" },
  { id: "rufi", name: "Rufi", color: "#ed8b72" },
  { id: "reli", name: "Reli", color: "#b7a5df" },
  { id: "rumi", name: "Rumi", color: "#8fc7a8" },
];

interface PetCharacterProps {
  pet: PetId;
  onClick: () => void;
  compact?: boolean;
  size?: "widget" | "panel" | "avatar";
  ariaLabel?: string;
}

export default function PetCharacter({
  pet,
  onClick,
  compact = false,
  size,
  ariaLabel,
}: PetCharacterProps) {
  const selected = pets.find((item) => item.id === pet)!;
  const resolvedSize = size ?? (compact ? "widget" : "panel");
  const sizeClass = {
    widget: "h-[140px] w-[140px]",
    panel: "h-[170px] w-[170px]",
    avatar: "h-[62px] w-[62px]",
  }[resolvedSize];
  return <button
    type="button"
    onClick={onClick}
    aria-label={ariaLabel ?? `${selected.name} not kartını aç`}
    className={`no-drag group relative border-0 bg-transparent p-0 outline-none ${sizeClass}`}
  >
    <Lottie animationData={idleAnimation} loop className="pointer-events-none absolute inset-0 h-full w-full" />
    <div className="pet-breathe absolute inset-1 transition-[filter] duration-200 group-hover:brightness-105 group-active:scale-95">
      {pet === "roli" ? (
        <div className="relative h-full w-full">
          <img
            src="/pets/masters/roli-master.png"
            alt=""
            draggable={false}
            className="pointer-events-none h-full w-full select-none object-contain"
          />
          <span className="roli-blink roli-blink-left" />
          <span className="roli-blink roli-blink-right" />
        </div>
      ) : pet === "rufi" ? (
        <div className="rufi-sway relative h-full w-full">
          <img
            src="/pets/masters/rufi-master.png"
            alt=""
            draggable={false}
            className="pointer-events-none h-full w-full select-none object-contain"
          />
          <span className="rufi-blink rufi-blink-left" />
          <span className="rufi-blink rufi-blink-right" />
          <span className="rufi-spark rufi-spark-one">✦</span>
          <span className="rufi-spark rufi-spark-two">•</span>
        </div>
      ) : pet === "reli" ? (
        <div className="reli-dream relative h-full w-full">
          <img
            src="/pets/masters/reli-master.png"
            alt=""
            draggable={false}
            className="pointer-events-none h-full w-full select-none object-contain"
          />
          <span className="reli-moon-glow" />
          <span className="reli-blink reli-blink-left" />
          <span className="reli-blink reli-blink-right" />
          <span className="reli-dream-star reli-dream-star-one">✦</span>
          <span className="reli-dream-star reli-dream-star-two">·</span>
        </div>
      ) : (
        <div className="rumi-squish relative h-full w-full">
          <img
            src="/pets/masters/rumi-master.png"
            alt=""
            draggable={false}
            className="pointer-events-none h-full w-full select-none object-contain"
          />
          <span className="rumi-sprout-glow" />
          <span className="rumi-blink rumi-blink-left" />
          <span className="rumi-blink rumi-blink-right" />
          <span className="rumi-leaf rumi-leaf-one" />
          <span className="rumi-leaf rumi-leaf-two" />
        </div>
      )}
    </div>
    <span className={`absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-white/80 bg-white/90 px-3 py-1 text-xs font-bold text-[#76545a] opacity-0 shadow-sm transition-opacity group-hover:opacity-100 ${resolvedSize === "avatar" ? "hidden" : ""}`}>
      {selected.name}
    </span>
  </button>;
}
