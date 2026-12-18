"use client";

import {
  DotsSixVerticalIcon as GripVertical,
} from "@phosphor-icons/react";
import { AttachedBuildElement, MobalyticsSkill } from "@/lib/api";
import { DRAG_MIME } from "./MobalyticsPanel";

interface SkillsGridProps {
  skills: MobalyticsSkill[];
  gemRequirements?: { str?: number; dex?: number; int?: number };
  onSelectElement: (el: AttachedBuildElement) => void;
}

export default function SkillsGrid({
  skills,
  gemRequirements,
  onSelectElement,
}: SkillsGridProps) {
  const makeSkillElement = (skill: MobalyticsSkill): AttachedBuildElement => ({
    kind: "skill",
    name: skill.name,
    subtitle: `${skill.supports.length} ${skill.supports.length === 1 ? "Support Gem" : "Support Gems"}`,
    icon_url: skill.icon_url,
    data: skill as unknown as Record<string, unknown>,
  });

  const handleDragStart = (e: React.DragEvent, el: AttachedBuildElement) => {
    e.dataTransfer.setData(DRAG_MIME, JSON.stringify(el));
    e.dataTransfer.effectAllowed = "copy";
  };

  return (
    <div className="space-y-4 py-3">
      {/* Support Gem Capacity Header (like Mobalytics) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#202024] bg-[#000000]/90 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          {gemRequirements && (
            <div className="flex items-center gap-2">
              <span className="text-[#b4b4bf]">Support gem requirements:</span>
              <span className="font-semibold text-[#e05b5b]">
                Str {gemRequirements.str ?? 0}
              </span>
              <span className="text-[#2c2c32]">•</span>
              <span className="font-semibold text-[#69c97a]">
                Dex {gemRequirements.dex ?? 0}
              </span>
              <span className="text-[#2c2c32]">•</span>
              <span className="font-semibold text-[#7b9cf5]">
                Int {gemRequirements.int ?? 0}
              </span>
            </div>
          )}
        </div>
        <span className="text-[11px] text-[#b4b4bf]">
          Drag or click a skill card to ask in chat
        </span>
      </div>

      {/* 3-Column Skill & Support Gem Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {skills.map((skill, idx) => {
          const el = makeSkillElement(skill);
          return (
            <div
              key={`${skill.name}-${idx}`}
              draggable
              onDragStart={(e) => handleDragStart(e, el)}
              onClick={() => onSelectElement(el)}
              className="group cursor-grab rounded-lg border border-[#202024] bg-[#09090b]/95 transition hover:border-[#38383f] active:cursor-grabbing"
            >
              {/* Active Skill Header */}
              <div className="flex items-center gap-3 border-b border-[#202024] px-3.5 py-3">
                <div className="relative h-10 w-10 shrink-0">
                  {skill.icon_url && (
                    <img
                      src={skill.icon_url}
                      alt={skill.name}
                      className="h-10 w-10 rounded border border-[#2c2c32] bg-[#000000] object-contain"
                    />
                  )}
                  <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded bg-[#111113] text-[10px] font-bold text-[#ffffff] ring-1 ring-[#2c2c32]">
                    {idx + 1}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-[#f5f5f7]">
                    {skill.name}
                  </div>
                  <div className="text-[11px] text-[#b4b4bf]">
                    {skill.supports.length} {skill.supports.length === 1 ? "support gem" : "support gems"}
                  </div>
                </div>
                <GripVertical className="h-5 w-5 text-[#a9a9bd] opacity-40 group-hover:opacity-100" />
              </div>

              {/* Linked Support Gems */}
              <div className="space-y-2 p-3">
                {skill.supports.length === 0 ? (
                  <div className="py-1 text-xs text-[#2c2c32]">No linked support gems</div>
                ) : (
                  skill.supports.map((sub) => (
                    <div
                      key={sub.name}
                      className="flex items-center gap-2.5 text-xs text-[#e4e4e9]"
                    >
                      {sub.icon_url ? (
                        <img
                          src={sub.icon_url}
                          alt={sub.name}
                          className="h-6 w-6 shrink-0 rounded-full border border-[#202024] bg-[#000000] object-contain"
                        />
                      ) : (
                        <span className="h-5 w-5 shrink-0 rounded-full border border-[#202024] bg-[#111113]" />
                      )}
                      <span className="truncate">{sub.name}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
