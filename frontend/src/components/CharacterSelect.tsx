"use client";
import { useEffect, useRef, useState } from "react";
import { XIcon } from "@phosphor-icons/react";
import classes from "@/lib/classes.json";
import { Ornament } from "./Crest";

export interface NewCharacter {
  name: string;
  className: string;
  ascendancy: string;
}

// Class sigils, feature icons and ascendancy art from poe2db.tw/us/Character_class.
export function CharacterSelect({ open, onClose, onCreate }: {
  open: boolean;
  onClose: () => void;
  onCreate: (character: NewCharacter) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [ascendancy, setAscendancy] = useState("");
  const [name, setName] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const cls = classes[idx];

  useEffect(() => { setAscendancy(""); }, [idx]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (document.activeElement === nameRef.current) return;
      if (e.key === "ArrowRight") setIdx(i => (i + 1) % classes.length);
      if (e.key === "ArrowLeft") setIdx(i => (i - 1 + classes.length) % classes.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;

  const create = () => onCreate({
    name: name.trim() || `Unnamed ${ascendancy || cls.name}`,
    className: cls.name,
    ascendancy,
  });

  return (
    <div role="dialog" aria-modal="true" aria-label="Create a new character"
      className="character-select fixed inset-0 z-50 flex flex-col overflow-y-auto bg-black text-[#ede8df]">
      <header className="relative px-6 pt-8 text-center">
        <p className="font-display text-xs tracking-[0.35em] text-[#8f8a84]">CHOOSE YOUR CLASS</p>
        <button type="button" onClick={onClose} aria-label="Close"
          className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center text-[#8f8a84] hover:text-white">
          <XIcon size={24} />
        </button>
      </header>

      <nav aria-label="Classes" className="mx-auto mt-6 flex max-w-6xl flex-wrap justify-center gap-x-3 gap-y-4 px-6">
        {classes.map((c, i) => (
          <button key={c.name} type="button" onClick={() => setIdx(i)} aria-pressed={i === idx}
            className={`class-sigil flex w-[92px] flex-col items-center gap-2 ${i === idx ? "is-active" : ""}`}>
            <img src={c.sigil} alt="" className="h-[76px] w-[76px]" />
            <span className="font-display text-[11px] tracking-widest">{c.name}</span>
          </button>
        ))}
      </nav>

      <Ornament />

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-8 pb-6 lg:grid-cols-[1.1fr_1fr]">
        <section aria-label={`${cls.name} playstyles`}>
          <h2 className="font-display text-4xl font-semibold tracking-wider text-white">{cls.name}</h2>
          <ul className="mt-6 space-y-5">
            {cls.features.map(f => (
              <li key={f.title} className="flex items-center gap-4">
                <img src={f.icon} alt="" className="h-16 w-16 shrink-0" />
                <div>
                  <p className="font-display text-sm font-semibold tracking-wider text-[#ede8df]">{f.title}</p>
                  <p className="mt-1 text-sm leading-6 text-[#a8a29a]">{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Ascendancy">
          <p className="font-display text-sm tracking-[0.25em] text-[#8f8a84]">ASCENDANCY</p>
          <div className="mt-4 grid max-w-[460px] grid-cols-3 gap-2">
            {cls.ascendancies.map(a => (
              <button key={a.name} type="button" onClick={() => setAscendancy(ascendancy === a.name ? "" : a.name)}
                aria-pressed={ascendancy === a.name} title={ascendancy === a.name ? "Click again to clear" : a.name}
                className={`asc-card flex flex-col overflow-hidden rounded-md ${ascendancy === a.name ? "is-active" : ""}`}>
                <img src={a.portrait} alt="" className="aspect-[134/104] w-full object-cover" />
                <span className="px-2 py-2 text-center font-display text-xs tracking-wider">{a.name}</span>
              </button>
            ))}
          </div>
        </section>
      </main>

      <footer className="sticky bottom-0 bg-black px-8 py-5">
        <form onSubmit={e => { e.preventDefault(); create(); }}
          className="mx-auto flex max-w-xl flex-wrap items-center justify-center gap-3">
          <input ref={nameRef} value={name} onChange={e => setName(e.target.value)} maxLength={40}
            placeholder="Character name" aria-label="Character name"
            className="min-w-0 flex-1 rounded-md bg-[#141414] px-4 py-2.5 text-sm text-white placeholder:text-[#6f6a64] focus:outline-none focus:ring-1 focus:ring-white/40" />
          <button type="submit"
            className="rounded-md bg-[#ffffff] px-5 py-2.5 font-display text-sm font-semibold tracking-wider text-black">
            Create {ascendancy || cls.name}
          </button>
        </form>
      </footer>
    </div>
  );
}
