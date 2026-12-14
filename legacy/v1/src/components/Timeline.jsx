import React, { useRef, useEffect, useState, useMemo } from "react";
import { RotateCcw, Filter } from "lucide-react";
import { PARTY_SLOTS } from "../data/jobs";
import { ROW_HEIGHT, PIXELS_PER_SECOND } from "../data/bossTimelines";
import { useTimelineZoom } from "../hooks/useTimelineZoom";
import { useTimelinePan } from "../hooks/useTimelinePan";
import { calculateAbilityLanes } from "../utils/laneCalculations";
import {
  calculateValidDropZones,
  snapToValidZone,
} from "../utils/validDropZones";
import TimeMarkers from "./timeline/TimeMarkers";
import TimelineRow from "./timeline/TimelineRow";
import PartyList from "./timeline/PartyList";
import AbilityTooltip from "./timeline/AbilityTooltip";
import DragPreview from "./timeline/DragPreview";
import DragTooltip from "./timeline/DragTooltip";
import ValidDropZones from "./timeline/ValidDropZones";

export default function Timeline({
  timeline,
  placements,
  partyComp,
  onDragOver,
  onDragLeave,
  onDropOnRow,
  onDragStart,
  onRemovePlacement,
  pixelsPerSecond,
  zoom,
  onZoomChange,
  draggedAbility,
  dragPreview,
  draggedFrom,
  onClearAll,
}) {
  const timelineContainerRef = useRef(null);
  const timelineWrapperRef = useRef(null);
  const [hoveredAbility, setHoveredAbility] = useState(null);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
  const [minZoom, setMinZoom] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const [attackFilters, setAttackFilters] = useState({
    attackTypes: [], // Empty = show all
    damageTypes: [], // Empty = show all
  });

  const timelineWidth = timeline.duration * pixelsPerSecond;
  const labelWidth = 128;

  // Calculate valid drop zones for dragged ability
  const validDropZones = useMemo(() => {
    if (!draggedAbility) return null;

    const excludeId =
      draggedFrom === "timeline" ? draggedAbility.placementId : null;

    return calculateValidDropZones(
      placements,
      draggedAbility,
      timeline.duration,
      excludeId
    );
  }, [draggedAbility, placements, timeline.duration, draggedFrom]);

  // Snap drag preview to valid zones
  const snappedDragPreview = useMemo(() => {
    if (!dragPreview || !validDropZones) return dragPreview;

    const snappedTime = snapToValidZone(
      dragPreview.startTime,
      validDropZones,
      draggedAbility
    );

    return {
      ...dragPreview,
      startTime: snappedTime,
    };
  }, [dragPreview, validDropZones, draggedAbility]);

  // Calculate minimum zoom to fill container
  useEffect(() => {
    const updateMinZoom = () => {
      if (timelineWrapperRef.current) {
        const containerWidth =
          timelineWrapperRef.current.clientWidth - labelWidth;
        const basePixelsPerSecond = PIXELS_PER_SECOND;
        const baseTimelineWidth = timeline.duration * basePixelsPerSecond;

        const neededZoom = (containerWidth / baseTimelineWidth) * 4;
        const calculatedMinZoom = Math.max(1, Math.ceil(neededZoom * 10) / 10);

        setMinZoom(calculatedMinZoom);

        if (zoom < calculatedMinZoom) {
          onZoomChange(calculatedMinZoom);
        }
      }
    };

    updateMinZoom();
    window.addEventListener("resize", updateMinZoom);

    return () => window.removeEventListener("resize", updateMinZoom);
  }, [timeline.duration, zoom, onZoomChange, labelWidth]);

  // Use custom hooks for zoom and pan
  useTimelineZoom(timelineContainerRef, zoom, onZoomChange, minZoom);
  const { isPanning, handleMouseDown } = useTimelinePan(timelineContainerRef);

  // Dynamic marker interval based on zoom level
  const markerInterval = useMemo(() => {
    const pixelsPerMarker = 100;
    const secondsPerMarker = pixelsPerMarker / pixelsPerSecond;

    if (secondsPerMarker <= 7.5) return 5;
    if (secondsPerMarker <= 12.5) return 10;
    if (secondsPerMarker <= 22.5) return 15;
    if (secondsPerMarker <= 45) return 30;
    if (secondsPerMarker <= 90) return 60;
    if (secondsPerMarker <= 180) return 120;
    return 300;
  }, [pixelsPerSecond]);

  const timeMarkers = useMemo(
    () =>
      Array.from(
        { length: Math.floor(timeline.duration / markerInterval) + 1 },
        (_, i) => i * markerInterval
      ),
    [timeline.duration, markerInterval]
  );

  // Filter toggle functions
  const toggleAttackType = (type) => {
    setAttackFilters((prev) => {
      const current = prev.attackTypes;
      const updated = current.includes(type)
        ? current.filter((t) => t !== type)
        : [...current, type];
      return { ...prev, attackTypes: updated };
    });
  };

  const toggleDamageType = (type) => {
    setAttackFilters((prev) => {
      const current = prev.damageTypes;
      const updated = current.includes(type)
        ? current.filter((t) => t !== type)
        : [...current, type];
      return { ...prev, damageTypes: updated };
    });
  };

  const resetFilters = () => {
    setAttackFilters({
      attackTypes: [],
      damageTypes: [],
    });
  };

  const hasActiveFilters =
    attackFilters.attackTypes.length > 0 ||
    attackFilters.damageTypes.length > 0;

  return (
    <div className="bg-gray-800 rounded-lg p-4">
      {/* Timeline title, filters & clear button */}
      <div className="flex justify-between items-center mb-3">
        <h2 className="text-xl font-semibold">
          Boss Timeline - {timeline.name}{" "}
          <span className="text-sm text-gray-400">
            (Ctrl+Scroll to zoom, scroll or drag to pan)
          </span>
        </h2>

        <div className="flex items-center gap-2">
          {/* Filter button */}
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-2 px-3 py-1 rounded text-sm transition-colors ${
              hasActiveFilters
                ? "bg-blue-600 hover:bg-blue-700"
                : "bg-gray-700 hover:bg-gray-600"
            }`}
          >
            <Filter size={14} />
            Filter Attacks
            {hasActiveFilters && (
              <span className="text-xs bg-blue-800 px-1.5 py-0.5 rounded">
                {attackFilters.attackTypes.length +
                  attackFilters.damageTypes.length}
              </span>
            )}
          </button>

          <button
            onClick={onClearAll}
            className="flex items-center gap-2 px-3 py-1 bg-red-600 hover:bg-red-700 rounded text-sm"
          >
            <RotateCcw size={14} />
            Clear Timeline
          </button>
        </div>
      </div>

      {/* Filter panel */}
      {showFilters && (
        <div className="bg-gray-700 rounded-lg p-4 mb-4">
          <div className="grid grid-cols-2 gap-6">
            {/* Attack Type Filters */}
            <div>
              <h3 className="text-sm font-semibold mb-2 text-gray-300">
                Attack Type
              </h3>
              <div className="flex flex-col gap-2">
                {["tankbuster", "raidwide", "nondamaging"].map((type) => (
                  <label
                    key={type}
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={attackFilters.attackTypes.includes(type)}
                      onChange={() => toggleAttackType(type)}
                      className="w-4 h-4 cursor-pointer"
                    />
                    <span className="text-sm capitalize">
                      {type === "nondamaging" ? "Non-Damaging" : type}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Damage Type Filters */}
            <div>
              <h3 className="text-sm font-semibold mb-2 text-gray-300">
                Damage Type
              </h3>
              <div className="flex flex-col gap-2">
                {[
                  { id: "physical", label: "Physical", color: "#ff8800" },
                  { id: "magical", label: "Magical", color: "#4488ff" },
                  { id: "shadow", label: "Shadow", color: "#aa44ff" },
                ].map((type) => (
                  <label
                    key={type.id}
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={attackFilters.damageTypes.includes(type.id)}
                      onChange={() => toggleDamageType(type.id)}
                      className="w-4 h-4 cursor-pointer"
                    />
                    <div
                      className="w-3 h-3 rounded-sm"
                      style={{ backgroundColor: type.color }}
                    />
                    <span className="text-sm">{type.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Reset button */}
          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="mt-3 text-sm text-gray-400 hover:text-white transition-colors"
            >
              Reset Filters
            </button>
          )}
        </div>
      )}

      <div className="relative" ref={timelineWrapperRef}>
        <div
          ref={timelineContainerRef}
          className="overflow-x-auto timeline-scroll-area"
          style={{
            cursor: isPanning ? "grabbing" : "grab",
            scrollbarWidth: "none",
            msOverflowStyle: "none",
            overflowY: "hidden",
          }}
          onMouseDown={handleMouseDown}
        >
          <style>{`
            .timeline-scroll-area::-webkit-scrollbar {
              display: none;
            }
          `}</style>

          {/* Header row */}
          <TimeMarkers
            timeline={timeline}
            timeMarkers={timeMarkers}
            pixelsPerSecond={pixelsPerSecond}
            labelWidth={labelWidth}
            timelineWidth={timelineWidth}
            attackFilters={attackFilters}
          />

          {/* Timeline rows */}
          <div className="relative">
            {PARTY_SLOTS.filter((slot) => partyComp[slot] !== null).map(
              (slot) => {
                const slotPlacements = placements.filter(
                  (p) => p.slot === slot
                );

                const placementsWithLanes =
                  calculateAbilityLanes(slotPlacements);

                return (
                  <div
                    key={slot}
                    className="relative mb-1"
                    style={{ height: `${ROW_HEIGHT}px` }}
                  >
                    {/* Drop zone */}
                    <div
                      className="relative bg-gray-700 rounded overflow-hidden"
                      style={{
                        width: `${timelineWidth}px`,
                        height: `${ROW_HEIGHT}px`,
                        marginLeft: `${labelWidth}px`,
                        backgroundImage: `repeating-linear-gradient(90deg, #4a5568 0px, #4a5568 1px, transparent 1px, transparent ${
                          pixelsPerSecond * 5
                        }px)`,
                        clipPath: `inset(0 0 0 0)`,
                      }}
                      onDragOver={onDragOver}
                      onDragLeave={onDragLeave}
                      onDrop={(e) => onDropOnRow(e, slot)}
                    >
                      {/* Valid drop zones overlay */}
                      <ValidDropZones
                        validZones={validDropZones}
                        pixelsPerSecond={pixelsPerSecond}
                        timelineDuration={timeline.duration}
                        slot={slot}
                        draggedAbility={draggedAbility}
                      />

                      {/* Boss attack vertical lines */}
                      {timeline.attacks
                        .filter((attack) => {
                          const attackTypeMatch =
                            attackFilters.attackTypes.length === 0 ||
                            attackFilters.attackTypes.includes(
                              attack.attackType
                            );

                          const damageTypeMatch =
                            attackFilters.damageTypes.length === 0 ||
                            attackFilters.damageTypes.includes(
                              attack.damageType
                            );

                          return attackTypeMatch && damageTypeMatch;
                        })
                        .map((attack, idx) => {
                          const color = !attack.damageType
                            ? "#dc2626" // Red for non-damaging
                            : attack.damageType === "physical"
                            ? "#ff8800"
                            : attack.damageType === "magical"
                            ? "#4488ff"
                            : attack.damageType === "shadow"
                            ? "#aa44ff"
                            : "#dc2626";

                          return (
                            <div
                              key={idx}
                              className="absolute w-1 opacity-30"
                              style={{
                                left: `${attack.time * pixelsPerSecond}px`,
                                top: 0,
                                height: "100%",
                                backgroundColor: color,
                              }}
                            />
                          );
                        })}

                      {/* Click and drag preview */}
                      <DragPreview
                        dragPreview={snappedDragPreview}
                        slot={slot}
                        draggedAbility={draggedAbility}
                        draggedFrom={draggedFrom}
                        pixelsPerSecond={pixelsPerSecond}
                        placements={slotPlacements}
                        showTooltip={false}
                      />

                      {/* Placed abilities */}
                      <TimelineRow
                        slot={slot}
                        placementsWithLanes={placementsWithLanes}
                        pixelsPerSecond={pixelsPerSecond}
                        onDragStart={onDragStart}
                        onRemovePlacement={onRemovePlacement}
                        setHoveredAbility={setHoveredAbility}
                        setTooltipPosition={setTooltipPosition}
                        placements={placements}
                        draggedAbility={draggedAbility}
                        draggedFrom={draggedFrom}
                        timelineDuration={timeline.duration}
                      />
                    </div>

                    {/* Drag timestamp tooltip */}
                    {snappedDragPreview &&
                      snappedDragPreview.slot === slot &&
                      draggedAbility && (
                        <DragTooltip
                          dragPreview={snappedDragPreview}
                          draggedAbility={draggedAbility}
                          pixelsPerSecond={pixelsPerSecond}
                          labelWidth={labelWidth}
                          placements={slotPlacements}
                          draggedFrom={draggedFrom}
                        />
                      )}
                  </div>
                );
              }
            )}
          </div>
        </div>

        {/* Party comp column */}
        <PartyList partyComp={partyComp} labelWidth={labelWidth} />
      </div>

      {/* Tooltip */}
      <AbilityTooltip
        hoveredAbility={hoveredAbility}
        tooltipPosition={tooltipPosition}
        timelineDuration={timeline.duration}
      />
    </div>
  );
}
