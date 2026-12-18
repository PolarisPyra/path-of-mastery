"use client";

import { useEffect, useState } from "react";
import {
  BookmarkSimpleIcon as BookmarkCheck,
  PlusIcon as Plus,
  FloppyDiskIcon as Save,
  TrashIcon as Trash2,
  XIcon as X,
} from "@phosphor-icons/react";
import { CharacterMemory } from "@/lib/api";

interface BuildMemoryModalProps {
  isOpen: boolean;
  sessionTitle: string;
  memory: CharacterMemory;
  onClose: () => void;
  onSave: (title: string, memory: CharacterMemory) => Promise<void>;
}

export default function BuildMemoryModal({
  isOpen,
  sessionTitle,
  memory,
  onClose,
  onSave,
}: BuildMemoryModalProps) {
  const [title, setTitle] = useState(sessionTitle);
  const [className, setClassName] = useState(memory.class_name);
  const [ascendancy, setAscendancy] = useState(memory.ascendancy);
  const [stage, setStage] = useState(memory.level_or_stage);
  const [skillsText, setSkillsText] = useState((memory.main_skills || []).join(", "));
  const [passiveNodes, setPassiveNodes] = useState<string[]>(memory.passive_nodes || []);
  const [newNode, setNewNode] = useState("");
  const [items, setItems] = useState(memory.equipped_items || []);
  const [notes, setNotes] = useState(memory.notes || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(sessionTitle);
    setClassName(memory.class_name || "");
    setAscendancy(memory.ascendancy || "");
    setStage(memory.level_or_stage || "");
    setSkillsText((memory.main_skills || []).join(", "));
    setPassiveNodes(memory.passive_nodes || []);
    setItems(memory.equipped_items || []);
    setNotes(memory.notes || "");
  }, [isOpen, sessionTitle, memory]);

  if (!isOpen) return null;

  const handleAddNode = () => {
    const clean = newNode.trim();
    if (!clean) return;
    if (!passiveNodes.some((n) => n.toLowerCase() === clean.toLowerCase())) {
      setPassiveNodes([...passiveNodes, clean]);
    }
    setNewNode("");
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated: CharacterMemory = {
        class_name: className.trim(),
        ascendancy: ascendancy.trim(),
        level_or_stage: stage.trim(),
        main_skills: skillsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        equipped_items: items,
        passive_nodes: passiveNodes,
        notes: notes.trim(),
      };
      await onSave(title.trim() || sessionTitle, updated);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-lg border border-[#2c2c32] bg-[#000000] shadow-[0_24px_64px_rgba(0,0,0,0.88)]">
        <div className="flex items-center justify-between border-b border-[#202024] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BookmarkCheck className="h-6 w-6 text-[#ffffff]" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#f5f5f7]">
                Pinned Build Memory
              </h2>
              <p className="text-xs text-[#b4b4bf]">
                Auto-updated from chat, PoB2 imports, and Ctrl+C items — remembered across this session.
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

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          <div>
            <label className="mb-1 block text-[#b4b4bf]">Session name</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded border border-[#202024] bg-[#000000] px-3 py-2 text-sm text-[#f5f5f7] focus:border-[#38383f] focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[#b4b4bf]">Class</label>
              <input
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="Ranger"
                className="w-full rounded border border-[#202024] bg-[#000000] px-3 py-2 text-[#f5f5f7] focus:border-[#38383f] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#b4b4bf]">Ascendancy</label>
              <input
                value={ascendancy}
                onChange={(e) => setAscendancy(e.target.value)}
                placeholder="Deadeye"
                className="w-full rounded border border-[#202024] bg-[#000000] px-3 py-2 text-[#f5f5f7] focus:border-[#38383f] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#b4b4bf]">Level / Stage</label>
              <input
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                placeholder="Lv 82 • T15 Maps"
                className="w-full rounded border border-[#202024] bg-[#000000] px-3 py-2 text-[#f5f5f7] focus:border-[#38383f] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[#b4b4bf]">Main skills (comma-separated)</label>
            <input
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="Lightning Arrow, Lightning Rod, Herald of Thunder"
              className="w-full rounded border border-[#202024] bg-[#000000] px-3 py-2 text-[#f5f5f7] focus:border-[#38383f] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[#b4b4bf]">
              Tracked passive nodes ({passiveNodes.length})
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {passiveNodes.map((node) => (
                <span
                  key={node}
                  className="inline-flex items-center gap-1 rounded border border-[#2c2c32]/60 bg-[#111113] px-2 py-1 text-[#ffffff]"
                >
                  {node}
                  <button
                    type="button"
                    onClick={() => setPassiveNodes(passiveNodes.filter((n) => n !== node))}
                    className="opacity-70 hover:opacity-100"
                    aria-label={`Remove ${node}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </span>
              ))}
              {passiveNodes.length === 0 && (
                <span className="text-[#2c2c32]">
                  None yet — nodes mentioned in chat or imported from PoB2 appear here.
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                value={newNode}
                onChange={(e) => setNewNode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddNode();
                  }
                }}
                placeholder="Add Keystone or Notable (e.g. Arcane Archery)"
                className="flex-1 rounded border border-[#202024] bg-[#000000] px-3 py-1.5 text-[#f5f5f7] focus:border-[#38383f] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddNode}
                className="inline-flex items-center gap-1 rounded border border-[#2c2c32] bg-[#111113] px-3 py-1.5 text-[#ffffff] hover:border-[#38383f]"
              >
                <Plus className="h-5 w-5" /> Add
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[#b4b4bf]">
              Tracked items ({items.length})
            </label>
            {items.length === 0 ? (
              <div className="rounded border border-[#202024] bg-[#000000] p-3 text-[#2c2c32]">
                No items yet — paste an item with Ctrl+C in chat to save it automatically.
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {items.map((item, idx) => (
                  <div
                    key={`${item.name}-${idx}`}
                    className="flex items-start justify-between gap-2 rounded border border-[#202024] bg-[#09090b] p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#ffffff]">
                        {item.name || item.base_type}
                      </div>
                      <div className="text-[11px] text-[#b4b4bf]">
                        {item.rarity} {item.base_type}
                      </div>
                      {item.dps && (
                        <div className="mt-1 font-mono text-[11px] text-[#e4e4e9]">
                          DPS: {item.dps.total_dps} (p:{item.dps.physical_dps} / e:{item.dps.elemental_dps})
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="rounded p-1 text-[#b4b4bf] hover:bg-[#202024] hover:text-[#f2a7a7]"
                      title="Remove item from memory"
                    >
                      <Trash2 className="h-5 w-5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-[#b4b4bf]">
              Build notes (resistances, Spirit, upgrade goals)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="e.g. 75% Ele Res, 120 Spirit, looking for a higher-DPS Dualstring Bow..."
              className="w-full rounded border border-[#202024] bg-[#000000] p-2.5 text-[#f5f5f7] placeholder:text-[#2c2c32] focus:border-[#38383f] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[#202024] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#202024] bg-[#09090b] px-3.5 py-2 text-xs text-[#e4e4e9] hover:border-[#2c2c32]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded bg-[#f5f5f7] px-4 py-2 text-xs font-semibold text-black shadow-[0_0_14px_rgba(181,53,53,0.3)] hover:brightness-110 disabled:opacity-50"
          >
            <Save className="h-5 w-5" />
            {saving ? "Saving..." : "Save memory"}
          </button>
        </div>
      </div>
    </div>
  );
}
