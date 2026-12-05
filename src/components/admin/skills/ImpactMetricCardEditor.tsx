"use client";

import React from "react";
import type {
  Metric,
  MetricCardType,
  MetricLiveSource,
} from "@/types/portfolio";
import {
  ActionMenuButton,
  buildReorderMenuItems,
} from "@/components/ui/ActionMenuButton";
import { DropdownPopover } from "@/components/ui/DropdownPopover";
import { AnimatedCounter } from "@/components/motion/AdminMotion";
import {
  FieldWrapper,
  MessageField,
  TextField,
} from "@/components/ui/fields";
import {
  validateMetricAffix,
  validateMetricValue,
} from "@/lib/validation";
import {
  Activity,
  Check,
  ChevronDown,
  Hash,
  Type,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const METRIC_CARD_TYPES: readonly {
  id: MetricCardType;
  label: string;
  shortLabel: string;
  hint: string;
}[] = [
  {
    id: "counter",
    label: "Animated Number",
    shortLabel: "Number",
    hint: "Counts up smoothly from 0 to a numeric value.",
  },
  {
    id: "text",
    label: "Text / Range",
    shortLabel: "Text / Range",
    hint: "Displays freeform text, ranges, or ratios directly.",
  },
  {
    id: "live",
    label: "Live Auto-Sync",
    shortLabel: "Live Data",
    hint: "Automatically pulls a live count from your portfolio or GitHub.",
  },
];

export const METRIC_LIVE_SOURCES: readonly {
  id: MetricLiveSource;
  label: string;
  hint: string;
}[] = [
  {
    id: "projects",
    label: "Published Projects",
    hint: "Live count of published projects in your CMS",
  },
  {
    id: "certificates",
    label: "Published Certificates",
    hint: "Live count of published credentials & honors",
  },
  {
    id: "skills",
    label: "Total Technical Skills",
    hint: "Total skills across all Bento layers",
  },
  {
    id: "github_repos",
    label: "GitHub Public Repos",
    hint: "Live public repository count via /api/github",
  },
  {
    id: "github_stars",
    label: "GitHub Total Stars",
    hint: "Live combined star count across non-fork repos",
  },
  {
    id: "github_followers",
    label: "GitHub Followers",
    hint: "Live follower count from your GitHub profile",
  },
];

export function resolveMetricCardType(metric: Metric): MetricCardType {
  if (metric.cardType) return metric.cardType;
  const trimmed = (metric.value || "").trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) return "counter";
  return trimmed ? "text" : "counter";
}

export interface ImpactMetricCardEditorProps {
  metric: Metric;
  metricKey: string;
  index: number;
  totalCount: number;
  isDuplicateLabel: boolean;
  forceTouched: boolean;
  livePreviewCounts?: Partial<Record<MetricLiveSource, number>>;
  onChange: (nextMetric: Metric) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}

export function ImpactMetricCardEditor({
  metric,
  metricKey,
  index,
  totalCount,
  isDuplicateLabel,
  forceTouched,
  livePreviewCounts,
  onChange,
  onMove,
  onRemove,
}: ImpactMetricCardEditorProps) {
  const effectiveType = resolveMetricCardType(metric);
  const selectedLiveSource: MetricLiveSource =
    metric.liveSource || "projects";
  const currentLiveSourceMeta =
    METRIC_LIVE_SOURCES.find((src) => src.id === selectedLiveSource) ??
    METRIC_LIVE_SOURCES[0];

  const liveResolvedNumber =
    effectiveType === "live"
      ? livePreviewCounts?.[selectedLiveSource]
      : undefined;

  const trimmedValue = metric.value.trim();
  const isPureNumber = /^\d+(\.\d+)?$/.test(trimmedValue);

  const handleSelectCardType = (nextType: MetricCardType) => {
    if (nextType === effectiveType) return;
    if (nextType === "live") {
      onChange({
        ...metric,
        cardType: "live",
        liveSource: metric.liveSource || "projects",
      });
      return;
    }
    onChange({
      ...metric,
      cardType: nextType,
      liveSource: undefined,
    });
  };

  return (
    <div className="bg-(--bg-surface-2) border border-(--border-subtle) rounded-(--radius-control) p-3.5 sm:p-4 space-y-3.5">
      {/* Card Header + Live Value Preview + Reorder Menu */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-(--border-subtle)">
        <div className="flex items-baseline gap-3 min-w-0">
          <span className="text-[10px] font-mono uppercase tracking-widest text-(--text-muted) shrink-0">
            Counter #{index + 1}
          </span>
          <span className="font-display text-2xl text-(--text-accent) truncate">
            {effectiveType === "live" ? (
              typeof liveResolvedNumber === "number" ? (
                <AnimatedCounter
                  value={liveResolvedNumber}
                  prefix={metric.prefix || ""}
                  suffix={metric.suffix || ""}
                  durationMs={850 + index * 80}
                />
              ) : (
                <span className="text-xs font-mono uppercase tracking-wider text-(--text-accent)">
                  {metric.prefix || ""}Live{metric.suffix || ""}
                </span>
              )
            ) : effectiveType === "counter" && isPureNumber ? (
              <AnimatedCounter
                value={Number(trimmedValue)}
                prefix={metric.prefix || ""}
                suffix={metric.suffix || ""}
                durationMs={900 + index * 80}
              />
            ) : (
              <>
                {metric.prefix || ""}
                {metric.value || "—"}
                {metric.suffix || ""}
              </>
            )}
          </span>
        </div>

        <ActionMenuButton
          label={`Actions for Counter #${index + 1}`}
          size="compact"
          items={buildReorderMenuItems({
            index,
            total: totalCount,
            onMoveUp: () => onMove(-1),
            onMoveDown: () => onMove(1),
            removeLabel: "Remove Counter",
            canRemove: totalCount > 1,
            onRemove,
          })}
        />
      </div>

      {/* Counter Card Type Selector */}
      <FieldWrapper
        id={`metric-type-${metricKey}`}
        label="Counter Card Type"
        hint={
          METRIC_CARD_TYPES.find((t) => t.id === effectiveType)?.hint
        }
      >
        <div
          role="radiogroup"
          aria-label={`Counter #${index + 1} card type`}
          className="grid grid-cols-3 gap-1.5"
        >
          {METRIC_CARD_TYPES.map((opt) => {
            const selected = opt.id === effectiveType;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => handleSelectCardType(opt.id)}
                className={cn(
                  "h-8.5 px-2 rounded-(--radius-control) border text-[11px] font-mono inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand",
                  selected
                    ? "border-brand bg-(--bg-badge-highlight) text-(--text-accent) font-semibold"
                    : "border-(--border-subtle) bg-(--bg-surface) text-(--text-secondary) hover:border-(--border-strong) hover:text-(--text-primary)"
                )}
              >
                {opt.id === "counter" ? (
                  <Hash className="w-3 h-3 shrink-0" aria-hidden="true" />
                ) : opt.id === "text" ? (
                  <Type className="w-3 h-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Activity className="w-3 h-3 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{opt.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </FieldWrapper>

      {/* Prefix + Value (or Live Source Picker) + Suffix */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
        <TextField
          id={`metric-prefix-${metricKey}`}
          label="Prefix"
          value={metric.prefix || ""}
          onChange={(prefix) =>
            onChange({
              ...metric,
              cardType: effectiveType,
              prefix: prefix === "" ? undefined : prefix,
            })
          }
          validate={(val) =>
            validateMetricAffix(val, `Counter #${index + 1} Prefix`)
          }
          required={false}
          maxLength={12}
          mono
          trimOnBlur={false}
          forceTouched={forceTouched}
        />

        {effectiveType === "live" ? (
          <FieldWrapper
            id={`metric-live-source-${metricKey}`}
            label="Live Source"
            required
          >
            <DropdownPopover
              portal
              align="start"
              className="flex w-full"
              minWidth={220}
              estimatedHeight={240}
              trigger={({ isOpen, toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-label={`Select live data source for counter ${index + 1}`}
                  aria-expanded={isOpen}
                  className={cn(
                    "w-full h-10 px-3 rounded-(--radius-control) border text-xs font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand",
                    isOpen
                      ? "border-brand bg-(--bg-badge-highlight) text-(--text-primary)"
                      : "border-(--border-subtle) bg-(--bg-surface) text-(--text-primary) hover:border-brand/60"
                  )}
                >
                  <span className="truncate font-semibold text-(--text-accent)">
                    {currentLiveSourceMeta.label}
                  </span>
                  <ChevronDown
                    className={cn(
                      "w-3.5 h-3.5 text-(--text-muted) shrink-0 transition-transform duration-200",
                      isOpen && "rotate-180 text-(--text-accent)"
                    )}
                    aria-hidden="true"
                  />
                </button>
              )}
            >
              {({ close }) => (
                <div
                  role="menu"
                  aria-label="Live metric data sources"
                  className="p-1.5 space-y-0.5 bg-(--bg-surface-elevated)"
                >
                  {METRIC_LIVE_SOURCES.map((src) => {
                    const isSelected = src.id === selectedLiveSource;
                    return (
                      <button
                        key={src.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        onClick={() => {
                          onChange({
                            ...metric,
                            cardType: "live",
                            liveSource: src.id,
                          });
                          close();
                        }}
                        className={cn(
                          "w-full px-2.5 py-1.5 rounded-(--radius-control) text-left transition-colors cursor-pointer flex items-center justify-between gap-2",
                          isSelected
                            ? "bg-(--bg-badge-highlight) text-(--text-accent)"
                            : "text-(--text-primary) hover:bg-(--bg-surface-2)"
                        )}
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-mono font-semibold block truncate">
                            {src.label}
                          </span>
                          <span className="text-[10px] text-(--text-muted) block truncate">
                            {src.hint}
                          </span>
                        </div>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </DropdownPopover>
          </FieldWrapper>
        ) : (
          <TextField
            id={`metric-value-${metricKey}`}
            label={effectiveType === "text" ? "Display Value" : "Numeric Value"}
            value={metric.value}
            onChange={(value) =>
              onChange({
                ...metric,
                cardType: effectiveType,
                value,
              })
            }
            validate={(val) =>
              validateMetricValue(
                val,
                `Counter #${index + 1} Value`,
                effectiveType
              )
            }
            required
            minLength={1}
            maxLength={effectiveType === "text" ? 24 : 16}
            mono
            inputClassName="font-bold text-(--text-accent)"
            forceTouched={forceTouched}
          />
        )}

        <TextField
          id={`metric-suffix-${metricKey}`}
          label="Suffix"
          value={metric.suffix || ""}
          onChange={(suffix) =>
            onChange({
              ...metric,
              cardType: effectiveType,
              suffix: suffix === "" ? undefined : suffix,
            })
          }
          validate={(val) =>
            validateMetricAffix(val, `Counter #${index + 1} Suffix`)
          }
          required={false}
          maxLength={12}
          mono
          trimOnBlur={false}
          forceTouched={forceTouched}
        />
      </div>

      <TextField
        id={`metric-label-${metricKey}`}
        label="Metric Title"
        value={metric.label}
        onChange={(label) =>
          onChange({
            ...metric,
            cardType: effectiveType,
            label,
          })
        }
        required
        minLength={3}
        maxLength={60}
        showCounter
        forceTouched={forceTouched}
        hint={
          isDuplicateLabel
            ? "Duplicate metric title — differentiate counter titles."
            : undefined
        }
      />

      <MessageField
        id={`metric-desc-${metricKey}`}
        label={`Counter #${index + 1} Description`}
        value={metric.description}
        onChange={(description) =>
          onChange({
            ...metric,
            cardType: effectiveType,
            description,
          })
        }
        rows={2}
        required
        minLength={10}
        maxLength={220}
        showCounter
        expandableOnMobile
        forceTouched={forceTouched}
      />
    </div>
  );
}
