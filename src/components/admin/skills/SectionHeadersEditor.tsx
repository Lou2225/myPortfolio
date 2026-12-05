"use client";

import React from "react";
import type { SectionHeaders } from "@/types/portfolio";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { InfoTooltip } from "@/components/ui/Tooltip";
import { MessageField, TextField } from "@/components/ui/fields";
import {
  SECTION_HEADER_FIELD_RULES,
  type SectionHeaderGroupId,
} from "@/lib/validation";

const HEADER_GROUPS: readonly {
  id: SectionHeaderGroupId;
  chapter: string;
  title: string;
}[] = [
  { id: "skills", chapter: "CH // 02", title: "Skills Section" },
  { id: "certificates", chapter: "CH // 03", title: "Certificates Section" },
  { id: "projects", chapter: "CH // 04", title: "Projects Section" },
  {
    id: "impact",
    chapter: "CH // 05",
    title: "Impact & Live GitHub Activity",
  },
  { id: "contact", chapter: "CH // 06", title: "Contact & Direct Form" },
  { id: "footer", chapter: "FOOTER", title: "Sitewide Footer Copy" },
];

export interface SectionHeadersEditorProps {
  headers: SectionHeaders;
  forceTouched: boolean;
  onChangeHeader: (key: keyof SectionHeaders, value: string) => void;
}

export function SectionHeadersEditor({
  headers,
  forceTouched,
  onChangeHeader,
}: SectionHeadersEditorProps) {
  return (
    <div className="bg-(--bg-surface) border border-(--border-subtle) rounded-(--radius-card) p-3.5 sm:p-6 space-y-5 sm:space-y-6 min-w-0">
      <SectionHeader
        eyebrow="Global Copy"
        title="3. Section Headings, Subtitles & Footer Copy"
        size="sm"
        withDivider
        rightSlot={
          <InfoTooltip
            label="Global section headings & footer labels"
            content="Mirrors Chapters 02–06 and Footer copy on your public portfolio, including Contact Form dispatch copy and Live GitHub Activity labels."
          />
        }
      />

      <div className="space-y-5">
        {HEADER_GROUPS.map((group) => {
          const rules = SECTION_HEADER_FIELD_RULES.filter(
            (r) => r.group === group.id
          );
          if (rules.length === 0) return null;

          return (
            <div
              key={group.id}
              className="rounded-(--radius-control) bg-(--bg-surface-2)/45 border border-(--border-subtle) p-3.5 sm:p-4 space-y-3.5"
            >
              <div className="flex items-center gap-2 pb-2 border-b border-(--border-subtle)/70">
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-(--text-accent) font-semibold">
                  {group.chapter}
                </span>
                <span className="text-(--border-strong)" aria-hidden="true">
                  ·
                </span>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-(--text-primary)">
                  {group.title}
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                {rules.map((rule) => {
                  const isRequired = rule.required !== false;
                  const val = headers[rule.key] || "";

                  if (rule.multiline) {
                    return (
                      <MessageField
                        key={rule.key}
                        id={`section-header-${rule.key}`}
                        className="md:col-span-2"
                        label={rule.label}
                        value={val}
                        onChange={(nextVal) => onChangeHeader(rule.key, nextVal)}
                        rows={2}
                        required={isRequired}
                        minLength={rule.minLength}
                        maxLength={rule.maxLength}
                        showCounter
                        expandableOnMobile
                        hint={rule.hint}
                        forceTouched={forceTouched}
                      />
                    );
                  }

                  return (
                    <TextField
                      key={rule.key}
                      id={`section-header-${rule.key}`}
                      className={rules.length === 1 ? "md:col-span-2" : undefined}
                      label={rule.label}
                      value={val}
                      onChange={(nextVal) => onChangeHeader(rule.key, nextVal)}
                      required={isRequired}
                      minLength={rule.minLength}
                      maxLength={rule.maxLength}
                      showCounter
                      mono={Boolean(rule.mono)}
                      hint={rule.hint}
                      forceTouched={forceTouched}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
