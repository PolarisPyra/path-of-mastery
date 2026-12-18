"use client";

import { Ornament } from "./Crest";
import { useEffect, useState } from "react";
import {
  ScanIcon as Scan,
  PushPinIcon as PushPin,
  ShieldIcon as Shield,
  SwordIcon as Sword,
  CrownIcon as Crown,
  TShirtIcon as Shirt,
  BootIcon as Footprints,
  HandIcon as Hand,
  CircleIcon as Circle,
  SketchLogoIcon as Gem,
  FlaskIcon as FlaskRound,
  RectangleIcon as RectangleHorizontal,
  type Icon as EquipmentIcon,
} from "@phosphor-icons/react";
import { AttachedBuildElement, MobalyticsItem } from "@/lib/api";
import { DRAG_MIME } from "./MobalyticsPanel";

interface EquipmentPaperdollProps {
  items: MobalyticsItem[];
  variantTabs?: React.ReactNode;
  onSelectElement: (el: AttachedBuildElement) => void;
}

function makeItemElement(item: MobalyticsItem): AttachedBuildElement {
  return {
    kind: "item",
    name: item.name,
    subtitle: `${item.slot_label}${item.is_unique ? " • Unique" : ""}`,
    icon_url: item.icon_url,
    data: item as unknown as Record<string, unknown>,
  };
}

// Coordinates in the 568 x 536 design space. Scale all slots together.
const slots: [string, string, EquipmentIcon, number, number, number, number][] = [
  ["mainHand", "Main hand", Sword, 12, 8, 128, 256],
  ["helmet", "Helmet", Crown, 220, 0, 128, 128],
  ["offHand", "Off hand", Shield, 428, 8, 128, 256],
  ["amulet", "Amulet", Gem, 356, 128, 64, 64],
  ["leftRing", "Left ring", Circle, 148, 200, 64, 64],
  ["rightRing", "Right ring", Circle, 356, 200, 64, 64],
  ["body", "Body armour", Shirt, 220, 136, 128, 192],
  ["gloves", "Gloves", Hand, 84, 272, 128, 128],
  ["boots", "Boots", Footprints, 356, 272, 128, 128],
  ["belt", "Belt", RectangleHorizontal, 220, 336, 128, 64],
  ["flask1", "Flask 1", FlaskRound, 112, 408, 64, 128],
  ["charm1", "Charm 1", Gem, 184, 440, 64, 64],
  ["charm2", "Charm 2", Gem, 256, 440, 64, 64],
  ["charm3", "Charm 3", Gem, 328, 440, 64, 64],
  ["flask2", "Flask 2", FlaskRound, 400, 408, 64, 128],
];


const RARITY: Record<string, { name: string }> = {
  unique: { name: "#d0874a" },
  rare: { name: "#e9d68a" },
  magic: { name: "#8fb0ea" },
  normal: { name: "#ece7df" },
};

function rarityOf(item: MobalyticsItem) {
  const key = item.is_unique ? "unique" : (item.rarity.split(/[\s/]/)[0] || "normal").toLowerCase();
  return RARITY[key] ?? RARITY.normal;
}

/** Wraps every number (+12, 1.47, 30%) so it reads like an in-game tooltip value. */
function Rolls({ text }: { text: string }) {
  return (
    <>
      {text.split(/([+-]?\d+(?:\.\d+)?%?)/).map((part, i) =>
        i % 2 ? <span key={i} className="font-semibold text-white">{part}</span> : part)}
    </>
  );
}

const STAT_UNITS: Record<string, string> = { "Critical Hit Chance": "%", "Weapon Speed": "/s", "Block Chance": "%" };

function ItemTooltip({ item }: { item: MobalyticsItem }) {
  const tone = rarityOf(item);
  const pairs: [string, string][] = [];
  const implicits: string[] = [];
  for (const s of item.stats) {
    const m = s.match(/^([^:]+):\s*(.+)$/);
    if (m) pairs.push([m[1].trim(), m[2].trim()]); else implicits.push(s);
  }
  const get = (k: string) => pairs.find(([l]) => l === k)?.[1];
  const min = get("Minimum Physical Damage"), max = get("Maximum Physical Damage"), aps = get("Weapon Speed");
  const tiles: { label: string; value: string; hero?: boolean }[] = [];
  if (min && max) {
    if (aps) tiles.push({ label: "Physical DPS", value: ((+min + +max) / 2 * +aps).toFixed(1), hero: true });
    tiles.push({ label: "Physical Damage", value: `${min}–${max}` });
  }
  for (const [label, value] of pairs) {
    if (/^(Minimum|Maximum) Physical Damage$/.test(label)) continue;
    tiles.push({ label, value: value + (STAT_UNITS[label] && !value.endsWith("%") ? STAT_UNITS[label] : "") });
  }
  const [rarityName, base] = item.is_unique ? ["Unique", ""] : item.rarity.split(/\s*\/\s*/);

  return (
    <div className="gear-tooltip relative">
      <div className="relative flex items-center justify-center gap-4">
        {item.icon_url && <img src={item.icon_url} alt="" className="h-14 w-14 object-contain drop-shadow-none" />}
        <div className="text-left">
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8f8a84]">
            {item.slot_label}{item.item_class && item.item_class !== item.slot_label ? ` · ${item.item_class}` : ""}
          </p>
          <h3 className="font-display text-2xl font-semibold tracking-wide" style={{ color: tone.name }}>{item.name}</h3>
          <p className="text-xs" style={{ color: tone.name, opacity: 0.7 }}>{rarityName}{base ? ` · ${base}` : ""}</p>
        </div>
      </div>

      {!!tiles.length && (
        <dl className="relative mx-auto mt-5 flex max-w-[680px] flex-wrap justify-center gap-2">
          {tiles.map(t => (
            <div key={t.label} className={`min-w-[104px] rounded-lg px-3 py-2 ${t.hero ? "bg-white/[0.09]" : "bg-white/[0.04]"}`}>
              <dt className="text-[10px] uppercase tracking-[0.14em] text-[#8f8a84]">{t.label}</dt>
              <dd className={`tabular-nums font-semibold ${t.hero ? "text-xl" : "text-base"}`} style={t.hero ? { color: tone.name } : { color: "#f1ebe1" }}>
                {t.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {!!implicits.length && (
        <ul className="mx-auto mt-4 max-w-[620px] space-y-1 text-sm italic text-[#a9a39b]">
          {implicits.map((s, i) => <li key={i}><Rolls text={s} /></li>)}
        </ul>
      )}

      {!!item.modifiers.length && (
        <>
          <div aria-hidden="true" className="mx-auto mt-5 flex items-center justify-center gap-3 text-[10px] uppercase tracking-[0.24em] text-[#6f6a64]">
            <span className="h-px w-16 bg-gradient-to-r from-transparent to-[#3a3631]" />Modifiers<span className="h-px w-16 bg-gradient-to-l from-transparent to-[#3a3631]" />
          </div>
          <ul className="mx-auto mt-3 max-w-[620px] space-y-1.5 text-[15px] leading-6 text-[#b9b3aa]">
            {item.modifiers.map((mod, i) => <li key={i}><Rolls text={mod} /></li>)}
          </ul>
        </>
      )}

      {!!item.runes?.length && (
        <p className="mt-4 text-xs text-[#8f8a84]">
          <span className="uppercase tracking-[0.16em]">Socketed</span> · {item.runes.join(" · ")}
        </p>
      )}
    </div>
  );
}

const PIN_KEY = "poa.pinnedGearSlots";

export default function EquipmentPaperdoll({ items, onSelectElement, variantTabs }: EquipmentPaperdollProps) {
  const [hovered, setHovered] = useState<MobalyticsItem | null>(null);
  const [focused, setFocused] = useState(false);
  const bySlot = new Map(items.map(item => [item.slot, item]));
  // Pinned slots keep their stats on screen; remembered across reloads and build variants.
  const [pinned, setPinned] = useState<string[]>([]);
  useEffect(() => {
    try { setPinned(JSON.parse(localStorage.getItem(PIN_KEY) || "[]")); } catch { /* ignore */ }
  }, []);
  const isPinned = (slot: string) => pinned.includes(slot);
  const togglePin = (slot: string) => setPinned(prev => {
    const next = prev.includes(slot) ? prev.filter(s => s !== slot) : [...prev, slot];
    localStorage.setItem(PIN_KEY, JSON.stringify(next));
    return next;
  });
  const pinnedItems = slots.map(([slot]) => slot).filter(isPinned).flatMap(slot => bySlot.get(slot) ?? []);
  const preview = hovered && items.includes(hovered) && !isPinned(hovered.slot) ? hovered : null;

  return (
    <section className={`mx-auto w-full overflow-auto bg-black text-[#f5f5f7] [overflow-anchor:none] ${focused ? "fixed inset-0 z-50 flex flex-col" : "max-w-[884px]"}`}
      onKeyDown={event => { if (event.key === "Escape") setFocused(false); }}>
      <header className="flex items-center justify-between mx-auto w-full max-w-[884px] px-3 py-3">
        <h2 className="font-display text-lg font-semibold tracking-wider">Equipment</h2>
        <button type="button" aria-pressed={focused}
          onClick={() => setFocused(!focused)}
          className="flex items-center gap-2 rounded-md bg-[#141414] text-neutral-200 px-3 py-1.5 text-sm font-medium hover:bg-[#38383f]">
          <Scan size={20} />{focused ? "Exit Focus" : "Focus Mode"}
        </button>
      </header>
      {variantTabs && <nav aria-label="Build variants" className="mx-auto w-full max-w-[884px] px-3 py-1">{variantTabs}</nav>}
      <div className="my-auto px-3 py-3">
        <Ornament />
        <div className="armoury relative mx-auto aspect-[568/536] w-full max-w-[clamp(640px,69vh,860px)]">
          {slots.map(([slot, label, Icon, x, y, width, height]) => {
            const item = bySlot.get(slot);
            const title = item ? `${label} - ${item.name}` : `${label} (empty)`;
            return (
              <div key={slot} className="group/slot absolute"
                style={{
                  left: `${100*x/568}%`, top: `${100*y/536}%`,
                  width: `${100*width/568}%`, height: `${100*height/536}%`,
                }}
              >
                <button type="button" disabled={!item} title={title} aria-label={title}
                  className="equipment-slot absolute inset-0 flex items-center justify-center enabled:cursor-grab enabled:active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                  draggable={!!item}
                  onDragStart={event => {
                    if (!item) return;
                    event.dataTransfer.setData(DRAG_MIME, JSON.stringify(makeItemElement(item)));
                    event.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => {
                    if (item) onSelectElement(makeItemElement(item));
                    setFocused(false);
                  }}
                  onMouseEnter={() => item && setHovered(item)}
                  onFocus={() => setHovered(item ?? null)}>
                  {item?.icon_url ? (
                    <img draggable={false} src={item.icon_url} alt={item.name}
                      className="pointer-events-none h-[94%] w-[94%] object-contain" />
                  ) : (
                    <Icon weight="regular" className={item ? "w-1/2 h-1/2 text-white/60" : "w-1/2 h-1/2 text-white/20"} />
                  )}
                </button>
                  {item && (
                  <button type="button" aria-pressed={isPinned(slot)}
                    title={isPinned(slot) ? `Unpin ${item.name}` : `Pin ${item.name} stats`}
                    aria-label={isPinned(slot) ? `Unpin ${item.name}` : `Pin ${item.name} stats`}
                    onClick={() => togglePin(slot)}
                    className={`pin-btn absolute right-1 top-1 z-10 flex h-6 w-6 items-center justify-center rounded-full ${
                      isPinned(slot) ? "is-pinned text-white" : "text-[#b4b4bf] opacity-0 group-hover/slot:opacity-100 focus-visible:opacity-100"
                    }`}>
                    <PushPin size={14} weight={isPinned(slot) ? "fill" : "regular"} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <Ornament />
      </div>

      <section aria-label="Gear details" className="mx-auto w-full max-w-[880px] shrink-0 px-5 pb-10 text-center">
        {!pinnedItems.length && <div className="min-h-[380px]">
          {preview ? (
            <ItemTooltip item={preview} />
          ) : (
            <>
              <h3 className="font-display text-base font-semibold tracking-widest text-[#ddd4c6]">Gear Details</h3>
              <p className="mt-2 text-sm text-neutral-400">
                Hover to inspect gear. Pin <PushPin size={13} className="inline -mt-0.5" /> an item to keep its stats on screen. Click or drag an item into chat.
              </p>
            </>
          )}
        </div>}
        {!!pinnedItems.length && (
          <>
            <div aria-hidden="true" className="mx-auto mb-4 flex items-center justify-center gap-3 text-[10px] uppercase tracking-[0.24em] text-[#6f6a64]">
              <span className="h-px w-16 bg-gradient-to-r from-transparent to-[#3a3631]" />Pinned<span className="h-px w-16 bg-gradient-to-l from-transparent to-[#3a3631]" />
            </div>
            <div className="grid items-start gap-3 md:grid-cols-2">
              {pinnedItems.map(item => (
                <div key={item.slot} className="relative rounded-xl bg-white/[0.03] px-4 pb-5 pt-6">
                  <button type="button" onClick={() => togglePin(item.slot)}
                    title={`Unpin ${item.name}`} aria-label={`Unpin ${item.name}`}
                    className="pin-btn is-pinned absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-white">
                    <PushPin size={14} weight="fill" />
                  </button>
                  <ItemTooltip item={item} />
                </div>
              ))}
              {/* Hovering an unpinned item previews it after the pins, so pinned cards never move. */}
              {preview && (
                <div className="relative rounded-xl bg-white/[0.015] px-4 pb-5 pt-6">
                  <span className="absolute left-3 top-2 text-[10px] uppercase tracking-[0.2em] text-[#6f6a64]">Preview</span>
                  <ItemTooltip item={preview} />
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </section>
  );
}
