import portraits from "@/lib/portraits.json";
import { BookOpenIcon } from "@phosphor-icons/react";
import type { CharacterMemory } from "@/lib/api";

// PoE2DB /us/Character_class sigils. Ascendancies resolve to their base class,
// whose name is in the portrait file name (e.g. IconStrDexFour_Duelist1.webp).
const entries = Object.entries(portraits).flatMap(([name, art]) => {
  const cls = art.match(/ClassButton([A-Za-z]+)Normal|_([A-Za-z]+?)\d/);
  const base = cls?.[1] || cls?.[2];
  return base ? [{
    name, cls: base, art, src: `/portraits/ClassButton${base}Normal.webp`,
    pattern: new RegExp(`\\b${name.replaceAll(" ", "[ -]*")}\\b`, "i"),
  }] : [];
});

export function resolveCharacter(memory: CharacterMemory | undefined, title: string) {
  return entries.find(p => p.pattern.test(memory?.ascendancy || ""))
    ?? entries.find(p => p.pattern.test(title))
    ?? entries.find(p => p.pattern.test(memory?.class_name || ""));
}

/** Character portrait art (ascendancy splash), rounded tile for the sidebar. */
export function CharacterArt({ memory, title, className = "h-10 w-10" }: {
  memory?: CharacterMemory; title: string; className?: string;
}) {
  const p = resolveCharacter(memory, title);
  return p ? (
    <img src={p.art} alt={p.name} className={`${className} shrink-0 rounded-lg object-cover object-top`} />
  ) : (
    <span className={`${className} flex shrink-0 items-center justify-center rounded-lg bg-[#141414] text-[#8f8a84]`}>
      <BookOpenIcon aria-hidden="true" className="h-1/2 w-1/2" />
    </span>
  );
}

export function Crest({ memory, title, large = false, compact = false, tiny = false }: {
  memory?: CharacterMemory; title: string; large?: boolean; compact?: boolean; tiny?: boolean;
}) {
  const portrait = resolveCharacter(memory, title);
  const size = large ? "mb-4 h-24 w-24" : tiny ? "h-5 w-5" : compact ? "h-11 w-11" : "h-16 w-16";
  return portrait ? (
    <img src={portrait.src} alt={portrait.cls} title={portrait.name === portrait.cls ? portrait.cls : `${portrait.cls} — ${portrait.name}`}
      className={`${size} shrink-0 object-contain`} />
  ) : (
    <BookOpenIcon aria-hidden="true" weight="regular" className={`${size} shrink-0 text-[#c8bdae]`} />
  );
}

export function Ornament() {
  return (
    <div aria-hidden="true" className="ornament">
      <svg viewBox="0 0 104 24" width="104" height="24" fill="none" stroke="currentColor">
        <path d="M0 12h26l11-5 9 5-9 5-11-5M104 12H78L67 7l-9 5 9 5 11-5M32 12h40M41 12 52 1l11 11-11 11Z"/>
        <path fill="#873632" stroke="#b66a60" d="m52 5 4 7-4 7-4-7Z"/>
      </svg>
    </div>
  );
}
