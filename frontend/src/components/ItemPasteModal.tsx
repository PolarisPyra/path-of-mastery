"use client";

import { useState } from "react";
import {
  CalculatorIcon as Calculator,
  CheckIcon as Check,
  ClipboardTextIcon as ClipboardPaste,
  XIcon as X,
} from "@phosphor-icons/react";
import { ParsedPoEItem, parsePoE2Items } from "@/lib/api";

interface ItemPasteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsert: (rawItemText: string) => void;
}

export default function ItemPasteModal({
  isOpen,
  onClose,
  onInsert,
}: ItemPasteModalProps) {
  const [rawText, setRawText] = useState("");
  const [parsed, setParsed] = useState<ParsedPoEItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handlePreview = async () => {
    if (!rawText.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const items = await parsePoE2Items(rawText);
      if (items.length === 0) {
        setError(
          "No valid PoE 2 Ctrl+C item text detected. Hover an item in-game, press Ctrl+C, and paste it below."
        );
      }
      setParsed(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse item text.");
    } finally {
      setLoading(false);
    }
  };

  const handleInsert = () => {
    if (!rawText.trim()) return;
    onInsert(rawText.trim());
    setRawText("");
    setParsed(null);
    setError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-lg border border-[#2c2c32] bg-[#000000] shadow-[0_24px_64px_rgba(0,0,0,0.88)]">
        <div className="flex items-center justify-between border-b border-[#202024] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ClipboardPaste className="h-6 w-6 text-[#ffffff]" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#f5f5f7]">
                Paste PoE 2 Item (Ctrl+C)
              </h2>
              <p className="text-xs text-[#b4b4bf]">
                Hover an item in Path of Exile 2, press Ctrl+C, and paste one or more items below.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded p-1.5 text-[#b4b4bf] transition hover:bg-[#111113] hover:text-[#f5f5f7]"
            aria-label="Close"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={8}
            placeholder={`Item Class: Bows\nRarity: Rare\nStorm Song\nDualstring Bow\n--------\nPhysical Damage: 80-160 (augmented)\nAttacks per Second: 1.50\n...`}
            className="w-full rounded border border-[#202024] bg-[#000000] p-3 font-mono text-xs text-[#e4e4e9] placeholder:text-[#2c2c32] focus:border-[#38383f] focus:outline-none"
          />

          {error && (
            <div className="rounded border border-[#38383f]/60 bg-[#202024] px-3 py-2 text-xs text-[#f2a7a7]">
              {error}
            </div>
          )}

          {parsed && parsed.length > 0 && (
            <div className="space-y-2.5 rounded border border-[#2c2c32] bg-[#000000] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#ffffff]">
                <Check className="h-5 w-5" />
                Exact stats computed ({parsed.length} {parsed.length === 1 ? "item" : "items"})
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {parsed.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded border border-[#202024] bg-[#09090b] p-3 text-xs"
                  >
                    <div className="font-semibold text-[#ffffff]">
                      {item.name || item.base_type}
                    </div>
                    <div className="text-[#b4b4bf]">
                      {item.rarity} {item.base_type}{" "}
                      {item.item_level ? `• iLvl ${item.item_level}` : ""}
                    </div>
                    {item.dps && (
                      <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-[11px] text-[#e4e4e9]">
                        <div>Total DPS: {item.dps.total_dps}</div>
                        <div>pDPS: {item.dps.physical_dps}</div>
                        <div>eDPS: {item.dps.elemental_dps}</div>
                        <div>APS: {item.dps.attacks_per_second}</div>
                      </div>
                    )}
                    {item.resistances && (
                      <div className="mt-1.5 font-mono text-[11px] text-[#ffffff]">
                        Total Ele Res: {item.resistances.total_elemental_res ?? 0}%
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handlePreview}
              disabled={loading || !rawText.trim()}
              className="inline-flex items-center gap-1.5 rounded border border-[#2c2c32] bg-[#111113] px-3.5 py-2 text-xs font-medium text-[#ffffff] transition hover:border-[#38383f] disabled:opacity-50"
            >
              <Calculator className="h-5 w-5" />
              {loading ? "Calculating..." : "Preview stats"}
            </button>
            <button
              type="button"
              onClick={handleInsert}
              disabled={!rawText.trim()}
              className="inline-flex items-center gap-1.5 rounded bg-[#f5f5f7] px-4 py-2 text-xs font-semibold text-black shadow-[0_0_14px_rgba(181,53,53,0.3)] transition hover:brightness-110 disabled:opacity-50"
            >
              Add to chat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
