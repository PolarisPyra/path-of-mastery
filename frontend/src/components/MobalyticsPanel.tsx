"use client";

import { useState } from "react";
import {
  ArrowSquareOutIcon as ExternalLink,
  DotsSixVerticalIcon as GripVertical,
  LinkSimpleIcon as Link2,
  SpinnerGapIcon as Loader2,
  ShieldIcon as Shield,
  SparkleIcon as Sparkles,
  SwordIcon as Swords,
  XIcon as X,
} from "@phosphor-icons/react";
import {
  AttachedBuildElement,
  MobalyticsBuild,
  MobalyticsItem,
  MobalyticsSkill,
  parseMobalyticsBuild,
} from "@/lib/api";

interface MobalyticsPanelProps {
  sessionId: string | null;
  build: MobalyticsBuild | null;
  activeVariantIdx: number;
  onBuildLoaded: (build: MobalyticsBuild) => void;
  onVariantChange: (idx: number) => void;
  onSelectElement: (el: AttachedBuildElement) => void;
  onClose: () => void;
}

type InspectorTab = "items" | "skills" | "passives";

export const DRAG_MIME = "application/x-poe2-element";

export default function MobalyticsPanel({
  sessionId,
  build,
  activeVariantIdx,
  onBuildLoaded,
  onVariantChange,
  onSelectElement,
  onClose,
}: MobalyticsPanelProps) {
  const [urlInput, setUrlInput] = useState(build?.url || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<InspectorTab>("items");

  const variant = build?.variants?.[activeVariantIdx] || build?.variants?.[0] || null;

  const handleLoad = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = urlInput.trim();
    if (!clean || loading) return;
    setLoading(true);
    setError(null);
    try {
      const parsed = await parseMobalyticsBuild(clean, sessionId);
      onBuildLoaded(parsed);
      onVariantChange(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load build.");
    } finally {
      setLoading(false);
    }
  };

  const makeItemElement = (item: MobalyticsItem): AttachedBuildElement => ({
    kind: "item",
    name: item.name,
    subtitle: `${item.slot_label}${item.is_unique ? " • Unique" : ""}`,
    icon_url: item.icon_url,
    data: item as unknown as Record<string, unknown>,
  });

  const makeSkillElement = (skill: MobalyticsSkill): AttachedBuildElement => ({
    kind: "skill",
    name: skill.name,
    subtitle: `${skill.supports.length} Support Gem`,
    icon_url: skill.icon_url,
    data: skill as unknown as Record<string, unknown>,
  });

  const handleDragStart = (e: React.DragEvent, el: AttachedBuildElement) => {
    e.dataTransfer.setData(DRAG_MIME, JSON.stringify(el));
    e.dataTransfer.effectAllowed = "copy";
  };

  return (
    <aside className="flex w-[360px] shrink-0 flex-col border-l border-[#202024] bg-[#000000]/95 xl:w-[390px]">
      {/* Panel Header */}
      <div className="flex items-center justify-between border-b border-[#202024] px-3.5 py-3">
        <div className="flex items-center gap-2">
          <Swords className="h-5 w-5 text-[#ffffff]" />
          <span className="font-display text-xs font-semibold text-[#ffffff]">
            Build Inspector
          </span>
        </div>
        <button
          onClick={onClose}
          className="rounded p-1 text-[#b4b4bf] transition hover:bg-[#111113] hover:text-[#f5f5f7]"
          title="Close panel"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* URL Input Form */}
      <form onSubmit={handleLoad} className="border-b border-[#202024] p-3">
        <div className="flex gap-1.5">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-5 w-5 text-[#c5c5d6]" />
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://mobalytics.gg/poe-2/builds/..."
              className="w-full rounded border border-[#202024] bg-[#000000] py-2 pl-8 pr-2 text-xs text-[#f5f5f7] placeholder:text-[#2c2c32] focus:border-[#38383f] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !urlInput.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded bg-gradient-to-r from-[#8f2424] to-[#b53333] px-3 py-2 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-40"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : "Import"}
          </button>
        </div>
        {error && (
          <div className="mt-2 rounded border border-[#38383f]/60 bg-[#202024] px-2.5 py-1.5 text-[11px] text-[#f2a7a7]">
            {error}
          </div>
        )}
      </form>

      {/* Loaded Build Content */}
      {!build || !variant ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#2c2c32] bg-[#09090b] text-[#ffffff]">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="font-display text-sm font-semibold text-[#f5f5f7]">
            Paste a Mobalytics Build Link
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#b4b4bf]">
            Inspect all gear with artwork, linked support gems, and passive nodes here.{" "}
            <strong className="text-[#ffffff]">Drag or click</strong> any card into chat to ask
            Assistant about its role and upgrades.
          </p>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Build Meta */}
          <div className="border-b border-[#202024] bg-[#000000]/80 px-3.5 py-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-display text-sm font-semibold text-[#f5f5f7]">
                  {build.title}
                </div>
                <div className="mt-0.5 flex flex-wrap gap-1 text-[10px] text-[#b4b4bf]">
                  {build.tags.slice(0, 5).map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-[#202024] bg-[#09090b] px-1.5 py-0.5"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <a
                href={build.url}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 rounded p-1 text-[#ffffff] hover:bg-[#111113]"
                title="Open on Mobalytics"
              >
                <ExternalLink className="h-5 w-5" />
              </a>
            </div>

            {/* Variant Switcher */}
            {build.variants.length > 1 && (
              <div className="mt-2 flex gap-1 overflow-x-auto pb-0.5">
                {build.variants.map((v, idx) => (
                  <button
                    key={v.id}
                    onClick={() => onVariantChange(idx)}
                    className={`shrink-0 rounded border px-2 py-1 text-[11px] transition ${
                      idx === activeVariantIdx
                        ? "border-[#38383f] bg-[#202024] font-medium text-[#f5f5f7]"
                        : "border-[#202024] bg-[#09090b] text-[#b4b4bf] hover:text-[#e4e4e9]"
                    }`}
                  >
                    {v.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sub-Tabs */}
          <div className="grid grid-cols-3 border-b border-[#202024] bg-[#000000] text-xs">
            <button
              onClick={() => setTab("items")}
              className={`py-2 font-medium transition ${
                tab === "items"
                  ? "border-b-2 border-[#ffffff] text-[#ffffff]"
                  : "text-[#b4b4bf] hover:text-[#e4e4e9]"
              }`}
            >
              Items ({variant.items.length})
            </button>
            <button
              onClick={() => setTab("skills")}
              className={`py-2 font-medium transition ${
                tab === "skills"
                  ? "border-b-2 border-[#ffffff] text-[#ffffff]"
                  : "text-[#b4b4bf] hover:text-[#e4e4e9]"
              }`}
            >
              Skills ({variant.skills.length})
            </button>
            <button
              onClick={() => setTab("passives")}
              className={`py-2 font-medium transition ${
                tab === "passives"
                  ? "border-b-2 border-[#ffffff] text-[#ffffff]"
                  : "text-[#b4b4bf] hover:text-[#e4e4e9]"
              }`}
            >
              Passives ({variant.passives.keystones.length + variant.passives.notables.length})
            </button>
          </div>

          {/* Drag Hint */}
          <div className="border-b border-[#111113] bg-[#09090b] px-3 py-1.5 text-center text-[10px] text-[#b4b4bf]">
            <span className="text-[#ffffff]">Drag</span> or <span className="text-[#ffffff]">click</span> any card to ask about it
          </div>

          {/* Scrollable Visual Grid */}
          <div className="flex-1 overflow-y-auto p-3">
            {tab === "items" && (
              <div className="grid grid-cols-2 gap-2.5">
                {variant.items.map((item) => {
                  const el = makeItemElement(item);
                  return (
                    <div
                      key={`${item.slot}-${item.name}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, el)}
                      onClick={() => onSelectElement(el)}
                      className={`group relative flex cursor-grab flex-col items-center rounded-md border p-2.5 text-center transition active:cursor-grabbing ${
                        item.is_unique
                          ? "border-[#9c5a24]/70 bg-gradient-to-b from-[#111113] to-[#09090b] hover:border-[#d9843b]"
                          : "border-[#202024] bg-gradient-to-b from-[#09090b] to-[#000000] hover:border-[#38383f]"
                      }`}
                      title="Drag or click to attach to chat"
                    >
                      <GripVertical className="absolute right-1.5 top-1.5 h-5 w-5 text-[#a9a9bd] opacity-50 group-hover:opacity-100" />
                      <span className="mb-1.5 rounded bg-[#000000]/80 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-[#b4b4bf]">
                        {item.slot_label}
                      </span>

                      <div className="flex h-16 w-16 items-center justify-center rounded border border-[#202024] bg-[#000000] p-1">
                        {item.icon_url ? (
                          <img
                            src={item.icon_url}
                            alt={item.name}
                            className="max-h-14 max-w-14 object-contain"
                            loading="lazy"
                          />
                        ) : (
                          <Shield className="h-6 w-6 text-[#a9a9bd]" />
                        )}
                      </div>

                      <div
                        className={`mt-2 line-clamp-2 text-xs font-semibold leading-tight ${
                          item.is_unique ? "text-[#f29f4b]" : "text-[#ffffff]"
                        }`}
                      >
                        {item.name}
                      </div>

                      {item.stats.length > 0 && (
                        <div className="mt-1 line-clamp-2 text-[10px] text-[#b4b4bf]">
                          {item.stats.slice(0, 2).join(" • ")}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {tab === "skills" && (
              <div className="space-y-2.5">
                {variant.skills.map((skill) => {
                  const el = makeSkillElement(skill);
                  return (
                    <div
                      key={skill.name}
                      draggable
                      onDragStart={(e) => handleDragStart(e, el)}
                      onClick={() => onSelectElement(el)}
                      className="group cursor-grab rounded-md border border-[#202024] bg-[#09090b] p-2.5 transition hover:border-[#38383f] active:cursor-grabbing"
                    >
                      <div className="flex items-center gap-2.5">
                        {skill.icon_url && (
                          <img
                            src={skill.icon_url}
                            alt={skill.name}
                            className="h-9 w-9 shrink-0 rounded border border-[#2c2c32] bg-[#000000] object-contain"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-[#f5f5f7]">
                            {skill.name}
                          </div>
                          <div className="text-[10px] text-[#b4b4bf]">
                            {skill.supports.length} {skill.supports.length === 1 ? "support gem" : "support gems"}
                          </div>
                        </div>
                        <GripVertical className="h-5 w-5 text-[#a9a9bd] opacity-60 group-hover:opacity-100" />
                      </div>
                      {skill.supports.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[#202024] pt-2">
                          {skill.supports.map((sub) => (
                            <span
                              key={sub.name}
                              className="inline-flex items-center gap-1 rounded border border-[#202024] bg-[#000000] px-1.5 py-0.5 text-[10px] text-[#e4e4e9]"
                            >
                              {sub.icon_url && (
                                <img
                                  src={sub.icon_url}
                                  alt={sub.name}
                                  className="h-3.5 w-3.5 object-contain"
                                />
                              )}
                              {sub.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {tab === "passives" && (
              <div className="space-y-3">
                {variant.passives.keystones.length > 0 && (
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold text-[#ffffff]">
                      Keystones
                    </div>
                    <div className="space-y-1.5">
                      {variant.passives.keystones.map((k) => {
                        const el: AttachedBuildElement = {
                          kind: "passive",
                          name: k.name,
                          subtitle: "Keystone",
                          data: k as unknown as Record<string, unknown>,
                        };
                        return (
                          <div
                            key={k.name}
                            draggable
                            onDragStart={(e) => handleDragStart(e, el)}
                            onClick={() => onSelectElement(el)}
                            className="cursor-grab rounded border border-[#2c2c32]/70 bg-[#111113] p-2.5 transition hover:border-[#ffffff]"
                          >
                            <div className="text-xs font-semibold text-[#f5f5f7]">{k.name}</div>
                            <div className="mt-0.5 text-[10px] text-[#b4b4bf]">
                              {k.stats.join(" • ")}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-[#b4b4bf]">
                    Notables ({variant.passives.notables.length})
                  </div>
                  <div className="space-y-1.5">
                    {variant.passives.notables.map((n) => {
                      const el: AttachedBuildElement = {
                        kind: "passive",
                        name: n.name,
                        subtitle: "Notable",
                        data: n as unknown as Record<string, unknown>,
                      };
                      return (
                        <div
                          key={n.name}
                          draggable
                          onDragStart={(e) => handleDragStart(e, el)}
                          onClick={() => onSelectElement(el)}
                          className="cursor-grab rounded border border-[#202024] bg-[#09090b] p-2 transition hover:border-[#38383f]"
                        >
                          <div className="text-xs font-medium text-[#ffffff]">{n.name}</div>
                          <div className="mt-0.5 line-clamp-2 text-[10px] text-[#b4b4bf]">
                            {n.stats.join(" • ")}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
