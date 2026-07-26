import { useEffect, useState } from "react";
import NotePanel from "./components/NotePanel";
import PetCharacter from "./components/PetCharacter";
import { setWindowMode } from "./lib/api";
import type { PetId } from "./types";

type WindowMode = "compact" | "card" | "notebook";

function App() {
  const [mode, setMode] = useState<WindowMode>("compact");
  const [pet, setPet] = useState<PetId>(() => (localStorage.getItem("ralle-pet") as PetId) || "roli");

  useEffect(() => { void setWindowMode(mode); }, [mode]);
  useEffect(() => { localStorage.setItem("ralle-pet", pet); }, [pet]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(mode === "notebook" ? "card" : "compact");
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [mode]);

  function changePet(nextPet: PetId) {
    setPet(nextPet);
    localStorage.setItem("ralle-pet", nextPet);
  }

  if (mode === "compact") {
    return <main className="drag-region grid h-full w-full place-items-center bg-transparent">
      <PetCharacter
        key={pet}
        pet={pet}
        size="widget"
        onClick={() => setMode("card")}
        ariaLabel="Ralle notlarını aç"
      />
    </main>;
  }

  return <main className="h-full w-full p-3">
    <NotePanel
      full={mode === "notebook"}
      pet={pet}
      onPetChange={changePet}
      onClose={() => setMode("compact")}
      onExpand={() => setMode("notebook")}
    />
  </main>;
}

export default App;
