import { z } from "zod";
import {
  Certificate,
  Metric,
  Pillar,
  Profile,
  Project,
  PsgcAddress,
  SectionHeaders,
  SkillCategory,
} from "@/types/portfolio";
import {
  ValidationResult,
  validateBirthDate,
  validateCursorAssetUrl,
  validateEmail,
  validateMessage,
  validateName,
  validateNumber,
  validateSubject,
  validateUrl,
} from "@/lib/inputValidation";

export * from "@/lib/inputValidation";

export const passwordChangeSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Current password is required.")
      .max(128, "Current password is too long."),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(128, "New password cannot exceed 128 characters.")
      .refine((v) => !/\s/.test(v), "New password cannot contain spaces.")
      .refine(
        (v) => /[A-Za-z]/.test(v) && /[^A-Za-z\s]/.test(v),
        "Include at least one letter and one number or symbol."
      ),
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Confirmation password does not match the new password.",
    path: ["confirmPassword"],
  });

/**
 * Shared Zod Schema for Contact API & Client Form
 */
export const contactFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(80, "Name cannot exceed 80 characters.")
    .refine((val) => validateName(val).valid, {
      message: "Please enter a valid name (letters only).",
    }),
  email: z
    .string()
    .trim()
    .max(254, "Email address cannot exceed 254 characters.")
    .toLowerCase()
    .refine((val) => validateEmail(val).valid, {
      message: "Please enter a valid email address.",
    }),
  subject: z
    .string()
    .trim()
    .min(3, "Subject must be at least 3 characters.")
    .max(120, "Subject cannot exceed 120 characters.")
    .refine((val) => validateSubject(val).valid, {
      message: "Please enter a clear subject line.",
    }),
  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters.")
    .max(2000, "Message cannot exceed 2000 characters.")
    .refine((val) => validateMessage(val).valid, {
      message: "Please provide a clear, descriptive message.",
    }),
});

export type ContactFormValues = z.infer<typeof contactFormSchema>;

/**
 * Zod schema for replying to a contact inquiry directly from /admin Inbox.
 */
export const contactReplySchema = z.object({
  id: z.string().trim().min(1, "Message ID is required.").max(120),
  subject: z
    .string()
    .trim()
    .min(3, "Reply subject must be at least 3 characters.")
    .max(160, "Reply subject cannot exceed 160 characters."),
  replyBody: z
    .string()
    .trim()
    .min(5, "Reply message must be at least 5 characters.")
    .max(5000, "Reply message cannot exceed 5000 characters."),
});

export type ContactReplyValues = z.infer<typeof contactReplySchema>;

function validatePsgcAddress(
  address?: PsgcAddress,
  options?: { requiresProvince?: boolean }
): ValidationResult {
  if (!address || (!address.regionCode && !address.cityCode)) {
    return { valid: true };
  }
  if (!address.regionCode) {
    return { valid: false, error: "Please select a PSGC Region." };
  }
  if (options?.requiresProvince && !address.provinceCode) {
    return { valid: false, error: "Please select a PSGC Province." };
  }
  if (!address.cityCode) {
    return { valid: false, error: "Please select a City / Municipality." };
  }
  return { valid: true };
}

export function validateProfileDraft(
  profile: Profile,
  options?: { requiresProvince?: boolean }
): { valid: boolean; errors: string[] } {
  const checks: ValidationResult[] = [
    validateName(profile.name, {
      label: "First / Given Name",
      minLength: 2,
      maxLength: 40,
      required: true,
    }),
    validateName(profile.lastName, {
      label: "Surname",
      minLength: 2,
      maxLength: 40,
      required: true,
    }),
    validateName(profile.middleName || "", {
      label: "Middle Name",
      minLength: 1,
      maxLength: 40,
      required: false,
    }),
    validateName(profile.fullName, {
      label: "Full Legal Name",
      minLength: 4,
      maxLength: 80,
      required: true,
    }),
    validateSubject(profile.monogram, {
      label: "Monogram Badge",
      minLength: 2,
      maxLength: 5,
      required: true,
    }),
    validateUrl(profile.monogramImageUrl || "", {
      label: "Monogram / Favicon Image",
      required: false,
      allowRelativePath: true,
    }),
    validateBirthDate(profile.birthDate, {
      label: "Birth Date",
      minAge: 15,
      maxAge: 100,
      required: true,
    }),
    validateSubject(profile.headline, {
      label: "Primary Headline",
      minLength: 4,
      maxLength: 120,
      required: true,
    }),
    validateMessage(profile.bio, {
      label: "Hero Bio Pitch",
      minLength: 20,
      maxLength: 420,
      required: true,
    }),
    validateSubject(profile.heroCtaPrimary, {
      label: "Primary CTA Text",
      minLength: 2,
      maxLength: 32,
      required: true,
    }),
    validateSubject(profile.heroCtaSecondary, {
      label: "Secondary CTA Text",
      minLength: 2,
      maxLength: 32,
      required: true,
    }),
    validateSubject(profile.heroScrollCue, {
      label: "Bottom Scroll Cue Label",
      minLength: 3,
      maxLength: 60,
      required: true,
    }),
    validateUrl(profile.avatarUrl, {
      label: "Portrait Image",
      required: true,
      allowRelativePath: true,
    }),
    validateUrl(profile.resumeUrl || "", {
      label: "Resume PDF",
      required: false,
      allowRelativePath: true,
    }),
    validateSubject(profile.education.degree, {
      label: "Degree Program",
      minLength: 3,
      maxLength: 100,
      required: true,
    }),
    validateSubject(profile.education.major, {
      label: "Specialization / Major",
      minLength: 2,
      maxLength: 80,
      required: true,
    }),
    validateNumber(profile.education.graduationYear, {
      label: "Graduation Year",
      min: 2000,
      max: 2035,
      required: true,
    }),
    validateSubject(profile.education.status, {
      label: "Academic Status Label",
      minLength: 3,
      maxLength: 80,
      required: true,
    }),
    validateEmail(profile.contact.email, {
      label: "Direct Email Address",
      required: true,
    }),
    validateUrl(profile.contact.github, {
      label: "GitHub Profile URL",
      required: true,
      allowRelativePath: false,
    }),
    validateUrl(profile.contact.linkedin, {
      label: "LinkedIn Profile URL",
      required: true,
      allowRelativePath: false,
    }),
    validatePsgcAddress(profile.contact.address, options),
    validateSubject(profile.contact.location, {
      label: "Location",
      minLength: 2,
      maxLength: 160,
      required: true,
    }),
    validateSubject(profile.contact.status, {
      label: "Availability Status Badge",
      minLength: 3,
      maxLength: 80,
      required: true,
    }),
    validateSubject(profile.storyGraduationLabel || "", {
      label: "Graduation Stat Label",
      minLength: 2,
      maxLength: 32,
      required: false,
    }),
    validateSubject(profile.storyFocusValue || "", {
      label: "Focus Stat Value",
      minLength: 2,
      maxLength: 32,
      required: false,
    }),
    validateSubject(profile.storyFocusLabel || "", {
      label: "Focus Stat Label",
      minLength: 2,
      maxLength: 32,
      required: false,
    }),
    validateSubject(profile.heroEyebrow || "", {
      label: "Hero Top Eyebrow",
      minLength: 2,
      maxLength: 90,
      required: false,
    }),
  ];

  const errors: string[] = [];
  for (const check of checks) {
    if (!check.valid && check.error) {
      errors.push(check.error);
    }
  }

  if (!Array.isArray(profile.roles) || profile.roles.length === 0) {
    errors.push("At least one Hero Role Title is required.");
  } else {
    const seen = new Set<string>();
    profile.roles.forEach((role, idx) => {
      const check = validateSubject(role, {
        label: `Hero Role #${idx + 1}`,
        minLength: 2,
        maxLength: 60,
        required: true,
      });
      if (!check.valid && check.error) {
        errors.push(check.error);
      }
      const norm = role.trim().toLowerCase();
      if (norm && seen.has(norm)) {
        errors.push(`Hero Role "${role.trim()}" is duplicated.`);
      }
      if (norm) seen.add(norm);
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export interface StoryDraftInput {
  storyEyebrow: string;
  storyHeading: string;
  storyBody: string[];
  storyGraduationLabel?: string;
  storyFocusValue?: string;
  storyFocusLabel?: string;
  pillars: Pillar[];
  marqueePrinciples: string[];
}

export function validateStoryDraft(draft: StoryDraftInput): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  const eyebrowCheck = validateSubject(draft.storyEyebrow, {
    label: "Section Eyebrow Label",
    minLength: 3,
    maxLength: 80,
    required: true,
  });
  if (!eyebrowCheck.valid && eyebrowCheck.error) {
    errors.push(eyebrowCheck.error);
  }

  const headingCheck = validateSubject(draft.storyHeading, {
    label: "Story Main Display Heading",
    minLength: 6,
    maxLength: 120,
    required: true,
  });
  if (!headingCheck.valid && headingCheck.error) {
    errors.push(headingCheck.error);
  }

  for (const [val, label] of [
    [draft.storyGraduationLabel || "", "Graduation Stat Label"],
    [draft.storyFocusValue || "", "Focus Stat Value"],
    [draft.storyFocusLabel || "", "Focus Stat Label"],
  ] as const) {
    const statCheck = validateSubject(val, {
      label,
      minLength: 2,
      maxLength: 32,
      required: false,
    });
    if (!statCheck.valid && statCheck.error) {
      errors.push(statCheck.error);
    }
  }

  if (!Array.isArray(draft.storyBody) || draft.storyBody.length === 0) {
    errors.push("At least one Origin Narrative paragraph is required.");
  } else {
    draft.storyBody.forEach((paragraph, idx) => {
      const check = validateMessage(paragraph, {
        label: `Paragraph ${String(idx + 1).padStart(2, "0")}`,
        minLength: 20,
        maxLength: 900,
        required: true,
      });
      if (!check.valid && check.error) {
        errors.push(check.error);
      }
    });
  }

  if (!Array.isArray(draft.pillars) || draft.pillars.length === 0) {
    errors.push("At least one Core Pillar card is required.");
  } else {
    const seenCodes = new Set<string>();
    const seenTitles = new Set<string>();

    draft.pillars.forEach((pillar, idx) => {
      const code = pillar.number.trim();
      const codeCheck = validateSubject(code, {
        label: `Pillar #${idx + 1} Code`,
        minLength: 2,
        maxLength: 4,
        required: true,
      });
      if (!codeCheck.valid && codeCheck.error) {
        errors.push(codeCheck.error);
      } else {
        const normCode = code.toLowerCase();
        if (normCode && seenCodes.has(normCode)) {
          errors.push(`Pillar code "${code}" is duplicated.`);
        }
        if (normCode) seenCodes.add(normCode);
      }

      const titleCheck = validateSubject(pillar.title, {
        label: `Pillar #${idx + 1} Title`,
        minLength: 3,
        maxLength: 80,
        required: true,
      });
      if (!titleCheck.valid && titleCheck.error) {
        errors.push(titleCheck.error);
      } else {
        const normTitle = pillar.title.trim().toLowerCase();
        if (normTitle && seenTitles.has(normTitle)) {
          errors.push(`Pillar title "${pillar.title.trim()}" is duplicated.`);
        }
        if (normTitle) seenTitles.add(normTitle);
      }

      const descCheck = validateMessage(pillar.description, {
        label: `Pillar #${idx + 1} Description`,
        minLength: 15,
        maxLength: 360,
        required: true,
      });
      if (!descCheck.valid && descCheck.error) {
        errors.push(descCheck.error);
      }
    });
  }

  if (
    !Array.isArray(draft.marqueePrinciples) ||
    draft.marqueePrinciples.length === 0
  ) {
    errors.push("At least one Infinite Marquee statement is required.");
  } else {
    const seenStatements = new Set<string>();
    draft.marqueePrinciples.forEach((statement, idx) => {
      const check = validateSubject(statement, {
        label: `Statement ${String(idx + 1).padStart(2, "0")}`,
        minLength: 3,
        maxLength: 60,
        required: true,
      });
      if (!check.valid && check.error) {
        errors.push(check.error);
      } else {
        const norm = statement.trim().toLowerCase();
        if (norm && seenStatements.has(norm)) {
          errors.push(`Marquee statement "${statement.trim()}" is duplicated.`);
        }
        if (norm) seenStatements.add(norm);
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateSkillName(
  value: string,
  label = "Skill Name"
): ValidationResult {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, error: `${label} is required.` };
  }
  if (trimmed.length > 60) {
    return { valid: false, error: `${label} must be 60 characters or fewer.` };
  }
  if (!/[\p{L}\p{N}]/u.test(trimmed)) {
    return {
      valid: false,
      error: `${label} must include at least one letter or number.`,
    };
  }
  return { valid: true };
}

export function validateMetricValue(
  value: string,
  label = "Metric Value",
  cardType?: Metric["cardType"]
): ValidationResult {
  if (cardType === "live") {
    return { valid: true };
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, error: `${label} is required.` };
  }
  if (cardType === "text") {
    if (trimmed.length > 24) {
      return {
        valid: false,
        error: `${label} must be 24 characters or fewer.`,
      };
    }
    return { valid: true };
  }
  if (trimmed.length > 16) {
    return { valid: false, error: `${label} must be 16 characters or fewer.` };
  }
  if (!/\d/.test(trimmed) || !/^[\d.,\-–/\s]+$/.test(trimmed)) {
    return {
      valid: false,
      error: `${label} must be a number, range, or ratio (or switch card type to Text / Range).`,
    };
  }
  return { valid: true };
}

export function validateMetricAffix(
  value: string,
  label = "Affix"
): ValidationResult {
  if (!value.trim()) {
    return { valid: true };
  }
  if (value.length > 12) {
    return { valid: false, error: `${label} must be 12 characters or fewer.` };
  }
  return { valid: true };
}

export type SectionHeaderGroupId =
  | "skills"
  | "certificates"
  | "projects"
  | "impact"
  | "contact"
  | "footer";

export interface SectionHeaderFieldRule {
  key: keyof SectionHeaders;
  group: SectionHeaderGroupId;
  label: string;
  minLength: number;
  maxLength: number;
  required?: boolean;
  multiline?: boolean;
  mono?: boolean;
  hint?: string;
}

export const SECTION_HEADER_FIELD_RULES: readonly SectionHeaderFieldRule[] = [
  // CH // 02 · Skills
  {
    key: "skillsEyebrow",
    group: "skills",
    label: "Skills Section Eyebrow",
    minLength: 3,
    maxLength: 80,
    required: true,
    mono: true,
  },
  {
    key: "skillsHeading",
    group: "skills",
    label: "Skills Main Heading",
    minLength: 4,
    maxLength: 120,
    required: true,
  },
  {
    key: "skillsSubtitle",
    group: "skills",
    label: "Skills Subtitle",
    minLength: 10,
    maxLength: 260,
    required: true,
    multiline: true,
  },
  // CH // 03 · Certificates
  {
    key: "certificatesEyebrow",
    group: "certificates",
    label: "Certificates Section Eyebrow",
    minLength: 3,
    maxLength: 80,
    required: false,
    mono: true,
  },
  {
    key: "certificatesHeading",
    group: "certificates",
    label: "Certificates Main Heading",
    minLength: 4,
    maxLength: 120,
    required: false,
  },
  {
    key: "certificatesSubtitle",
    group: "certificates",
    label: "Certificates Subtitle",
    minLength: 10,
    maxLength: 260,
    required: false,
    multiline: true,
  },
  // CH // 04 · Projects
  {
    key: "projectsEyebrow",
    group: "projects",
    label: "Projects Section Eyebrow",
    minLength: 3,
    maxLength: 80,
    required: true,
    mono: true,
  },
  {
    key: "projectsHeading",
    group: "projects",
    label: "Projects Main Heading",
    minLength: 4,
    maxLength: 120,
    required: true,
  },
  {
    key: "projectsCounterLabel",
    group: "projects",
    label: "Projects Counter Label",
    minLength: 3,
    maxLength: 60,
    required: true,
  },
  // CH // 05 · Impact & Live GitHub Activity
  {
    key: "impactEyebrow",
    group: "impact",
    label: "Impact Section Eyebrow",
    minLength: 3,
    maxLength: 80,
    required: true,
    mono: true,
  },
  {
    key: "impactHeading",
    group: "impact",
    label: "Impact Main Heading",
    minLength: 4,
    maxLength: 120,
    required: true,
  },
  {
    key: "githubActivityTitle",
    group: "impact",
    label: "Live GitHub Activity Label",
    minLength: 2,
    maxLength: 80,
    required: false,
    mono: true,
    hint: "Caption above your @username in the GitHub Activity bar.",
  },
  {
    key: "githubProfileButtonLabel",
    group: "impact",
    label: "GitHub Profile Button Text",
    minLength: 2,
    maxLength: 40,
    required: false,
    hint: "Button label linking out to your GitHub profile.",
  },
  // CH // 06 · Contact & Direct Form
  {
    key: "contactEyebrow",
    group: "contact",
    label: "Contact Section Eyebrow",
    minLength: 3,
    maxLength: 80,
    required: true,
    mono: true,
  },
  {
    key: "contactHeading",
    group: "contact",
    label: "Contact Main Heading",
    minLength: 6,
    maxLength: 140,
    required: true,
  },
  {
    key: "contactSubtitle",
    group: "contact",
    label: "Contact Subtitle",
    minLength: 15,
    maxLength: 360,
    required: true,
    multiline: true,
  },
  {
    key: "contactFormTitle",
    group: "contact",
    label: "Contact Form Heading",
    minLength: 3,
    maxLength: 120,
    required: false,
    hint: "Title beside the contact form (replaces Direct In-Site Dispatch).",
  },
  {
    key: "contactFormSubtitle",
    group: "contact",
    label: "Contact Form Description",
    minLength: 10,
    maxLength: 360,
    required: false,
    multiline: true,
    hint: "Description displayed directly under the Contact Form Heading.",
  },
  {
    key: "contactLocationNote",
    group: "contact",
    label: "Location Work-Mode Note (Optional)",
    minLength: 2,
    maxLength: 80,
    required: false,
    hint: "Optional note appended after your city/location (leave blank to show only your location).",
  },
  // Footer
  {
    key: "footerTagline",
    group: "footer",
    label: "Footer Tagline",
    minLength: 6,
    maxLength: 140,
    required: true,
  },
  {
    key: "footerCopyrightNote",
    group: "footer",
    label: "Footer Copyright Suffix (Optional)",
    minLength: 2,
    maxLength: 80,
    required: false,
    hint: "Shown on the bottom-right footer bar (defaults to All Rights Reserved).",
  },
] as const;

export interface SkillsImpactDraftInput {
  skills: SkillCategory[];
  impactMetrics: Metric[];
  sectionHeaders: SectionHeaders;
}

export function validateSkillsImpactDraft(draft: SkillsImpactDraftInput): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!Array.isArray(draft.skills) || draft.skills.length === 0) {
    errors.push("At least one Skills Bento category is required.");
  } else {
    const seenCategories = new Set<string>();

    draft.skills.forEach((category, catIdx) => {
      const catLabel = category.title.trim() || `Category #${catIdx + 1}`;

      const eyebrowCheck = validateSubject(category.eyebrow, {
        label: `${catLabel} Eyebrow Tag`,
        minLength: 3,
        maxLength: 50,
        required: true,
      });
      if (!eyebrowCheck.valid && eyebrowCheck.error) {
        errors.push(eyebrowCheck.error);
      }

      const titleCheck = validateSubject(category.title, {
        label: `Category #${catIdx + 1} Title`,
        minLength: 3,
        maxLength: 60,
        required: true,
      });
      if (!titleCheck.valid && titleCheck.error) {
        errors.push(titleCheck.error);
      } else {
        const normTitle = category.title.trim().toLowerCase();
        if (normTitle && seenCategories.has(normTitle)) {
          errors.push(`Category title "${category.title.trim()}" is duplicated.`);
        }
        if (normTitle) seenCategories.add(normTitle);
      }

      const descCheck = validateMessage(category.description, {
        label: `${catLabel} Description`,
        minLength: 10,
        maxLength: 240,
        required: true,
      });
      if (!descCheck.valid && descCheck.error) {
        errors.push(descCheck.error);
      }

      if (!Array.isArray(category.skills) || category.skills.length === 0) {
        errors.push(`"${catLabel}" requires at least one skill entry.`);
      } else {
        const seenSkills = new Set<string>();
        category.skills.forEach((skill, skillIdx) => {
          const skillCheck = validateSkillName(
            skill.name,
            `${catLabel} · Skill ${String(skillIdx + 1).padStart(2, "0")}`
          );
          if (!skillCheck.valid && skillCheck.error) {
            errors.push(skillCheck.error);
          } else {
            const normSkill = skill.name.trim().toLowerCase();
            if (normSkill && seenSkills.has(normSkill)) {
              errors.push(
                `Skill "${skill.name.trim()}" is duplicated in "${catLabel}".`
              );
            }
            if (normSkill) seenSkills.add(normSkill);
          }
        });
      }
    });
  }

  if (!Array.isArray(draft.impactMetrics) || draft.impactMetrics.length === 0) {
    errors.push("At least one Impact Metric counter is required.");
  } else {
    const seenMetrics = new Set<string>();

    draft.impactMetrics.forEach((metric, idx) => {
      const prefixCheck = validateMetricAffix(
        metric.prefix || "",
        `Counter #${idx + 1} Prefix`
      );
      if (!prefixCheck.valid && prefixCheck.error) {
        errors.push(prefixCheck.error);
      }

      const valueCheck = validateMetricValue(
        metric.value,
        `Counter #${idx + 1} Value`,
        metric.cardType
      );
      if (!valueCheck.valid && valueCheck.error) {
        errors.push(valueCheck.error);
      }

      const suffixCheck = validateMetricAffix(
        metric.suffix || "",
        `Counter #${idx + 1} Suffix`
      );
      if (!suffixCheck.valid && suffixCheck.error) {
        errors.push(suffixCheck.error);
      }

      const labelCheck = validateSubject(metric.label, {
        label: `Counter #${idx + 1} Title`,
        minLength: 3,
        maxLength: 60,
        required: true,
      });
      if (!labelCheck.valid && labelCheck.error) {
        errors.push(labelCheck.error);
      } else {
        const normLabel = metric.label.trim().toLowerCase();
        if (normLabel && seenMetrics.has(normLabel)) {
          errors.push(`Metric title "${metric.label.trim()}" is duplicated.`);
        }
        if (normLabel) seenMetrics.add(normLabel);
      }

      const descCheck = validateMessage(metric.description, {
        label: `Counter #${idx + 1} Description`,
        minLength: 10,
        maxLength: 220,
        required: true,
      });
      if (!descCheck.valid && descCheck.error) {
        errors.push(descCheck.error);
      }
    });
  }

  for (const rule of SECTION_HEADER_FIELD_RULES) {
    const val = draft.sectionHeaders[rule.key] || "";
    const opts = {
      label: rule.label,
      minLength: rule.minLength,
      maxLength: rule.maxLength,
      required: rule.required !== false,
    };
    const check = rule.multiline
      ? validateMessage(val, opts)
      : validateSubject(val, opts);
    if (!check.valid && check.error) {
      errors.push(check.error);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateProjectYear(
  value: string,
  label = "Year"
): ValidationResult {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, error: `${label} is required.` };
  }
  if (trimmed.length < 2 || trimmed.length > 20) {
    return {
      valid: false,
      error: `${label} must be between 2 and 20 characters.`,
    };
  }
  if (!/\d{2}/.test(trimmed) || !/^[\p{L}\p{N}\s\-–/]+$/u.test(trimmed)) {
    return {
      valid: false,
      error: `${label} must include a valid year or range (e.g. 2026 or 2025–2026).`,
    };
  }
  return { valid: true };
}

function validateProjectItem(
  project: Project,
  index: number,
  options?: {
    hasPendingImage?: boolean;
  }
): string[] {
  const errors: string[] = [];
  const prefix = `Project #${index + 1}`;

  const textChecks: ValidationResult[] = [
    validateSubject(project.title, {
      label: `${prefix} Title`,
      minLength: 3,
      maxLength: 100,
      required: true,
    }),
    validateSubject(project.category, {
      label: `${prefix} Category`,
      minLength: 2,
      maxLength: 50,
      required: true,
    }),
    validateProjectYear(project.year, `${prefix} Year`),
    validateSubject(project.role, {
      label: `${prefix} Role`,
      minLength: 3,
      maxLength: 90,
      required: true,
    }),
    validateSubject(project.outcome, {
      label: `${prefix} Outcome`,
      minLength: 3,
      maxLength: 90,
      required: true,
    }),
    validateSubject(project.metrics, {
      label: `${prefix} Metrics Banner`,
      minLength: 5,
      maxLength: 140,
      required: true,
    }),
    validateMessage(project.description, {
      label: `${prefix} Summary`,
      minLength: 15,
      maxLength: 500,
      required: true,
    }),
    validateMessage(project.problem, {
      label: `${prefix} Problem`,
      minLength: 15,
      maxLength: 400,
      required: true,
    }),
    validateMessage(project.solution, {
      label: `${prefix} Solution`,
      minLength: 15,
      maxLength: 400,
      required: true,
    }),
    validateUrl(project.websiteUrl || "", {
      label: `${prefix} Project Website URL`,
      required: false,
      allowRelativePath: false,
    }),
    validateUrl(project.githubUrl || "", {
      label: `${prefix} GitHub Repository URL`,
      required: false,
      allowRelativePath: false,
    }),
    validateUrl(project.liveUrl || "", {
      label: `${prefix} Live Demo URL`,
      required: false,
      allowRelativePath: false,
    }),
  ];

  if (!options?.hasPendingImage) {
    textChecks.push(
      validateUrl(project.image || "", {
        label: `${prefix} Preview Image`,
        required: true,
        allowRelativePath: true,
      })
    );
  }

  for (const check of textChecks) {
    if (!check.valid && check.error) {
      errors.push(check.error);
    }
  }

  if (!Array.isArray(project.stack) || project.stack.length === 0) {
    errors.push(`${prefix} requires at least one tech stack badge.`);
  } else {
    const seenTech = new Set<string>();
    project.stack.forEach((tech, techIdx) => {
      const techCheck = validateSkillName(
        tech,
        `${prefix} · Tech Badge #${techIdx + 1}`
      );
      if (!techCheck.valid && techCheck.error) {
        errors.push(techCheck.error);
      } else {
        const norm = tech.trim().toLowerCase();
        if (norm && seenTech.has(norm)) {
          errors.push(
            `Tech badge "${tech.trim()}" is duplicated in ${prefix}.`
          );
        }
        if (norm) seenTech.add(norm);
      }
    });
  }

  return errors;
}

export function validateProjectsDraft(
  projects: Project[],
  pendingImageIds?: ReadonlySet<string>
): {
  valid: boolean;
  errors: string[];
  errorsByProject: Record<string, string[]>;
} {
  const errors: string[] = [];
  const errorsByProject: Record<string, string[]> = {};

  if (!Array.isArray(projects) || projects.length === 0) {
    errors.push("At least one project case study is required.");
    return { valid: false, errors, errorsByProject };
  }

  const seenTitles = new Map<string, number>();
  for (const p of projects) {
    const norm = p.title.trim().toLowerCase();
    if (norm) {
      seenTitles.set(norm, (seenTitles.get(norm) ?? 0) + 1);
    }
  }

  projects.forEach((project, idx) => {
    const itemErrors = validateProjectItem(project, idx, {
      hasPendingImage: pendingImageIds?.has(project.id),
    });

    const normTitle = project.title.trim().toLowerCase();
    if (normTitle && (seenTitles.get(normTitle) ?? 0) > 1) {
      itemErrors.push(
        `Project title "${project.title.trim()}" is duplicated across cards.`
      );
    }

    if (itemErrors.length > 0) {
      errorsByProject[project.id] = itemErrors;
      errors.push(...itemErrors);
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    errorsByProject,
  };
}

export function validateCertificate(
  cert: Certificate,
  options?: { index?: number; hasPendingFile?: boolean }
): string[] {
  const errors: string[] = [];
  const prefix =
    typeof options?.index === "number"
      ? `Certificate #${options.index + 1}`
      : `Certificate "${cert.title.trim() || "Untitled"}"`;

  const textChecks = [
    validateSubject(cert.title, {
      label: `${prefix} Title`,
      minLength: 3,
      maxLength: 120,
      required: true,
    }),
    validateSubject(cert.issuer, {
      label: `${prefix} Issuer`,
      minLength: 2,
      maxLength: 100,
      required: true,
    }),
    validateProjectYear(cert.issueDate, `${prefix} Issue Date`),
  ];

  if (!options?.hasPendingFile) {
    textChecks.push(
      validateUrl(cert.fileUrl || "", {
        label: `${prefix} File/Preview URL`,
        required: true,
        allowRelativePath: true,
      })
    );
  }

  for (const check of textChecks) {
    if (!check.valid && check.error) {
      errors.push(check.error);
    }
  }

  return errors;
}

export function validateCertificatesDraft(
  certificates: Certificate[],
  pendingFileIds?: ReadonlySet<string>
): {
  valid: boolean;
  errors: string[];
  errorsByCert: Record<string, string[]>;
} {
  const errors: string[] = [];
  const errorsByCert: Record<string, string[]> = {};

  if (!Array.isArray(certificates)) {
    return { valid: true, errors: [], errorsByCert: {} };
  }

  certificates.forEach((cert, idx) => {
    const certErrors = validateCertificate(cert, {
      index: idx,
      hasPendingFile: pendingFileIds?.has(cert.id),
    });
    if (certErrors.length > 0) {
      errorsByCert[cert.id] = certErrors;
      errors.push(...certErrors);
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    errorsByCert,
  };
}

export const vaultDocumentMetadataSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Document title must be at least 2 characters.")
    .max(120, "Document title must be 120 characters or fewer."),
  category: z.enum([
    "academic",
    "government",
    "career",
    "legal",
    "personal",
  ]),
  tags: z.array(z.string().trim().max(40)).default([]),
  notes: z.string().max(1000).optional(),
  pinned: z.boolean().default(false),
});

export function sanitizeDeviceLabel(raw: string, maxLength = 60): string {
  return raw
    .replace(/[\r\n\t\x00-\x1f]/g, " ")
    .replace(/\s{2,}/g, " ")
    .trimStart()
    .slice(0, maxLength);
}

export const clientTelemetrySchema = z.object({
  suggestedName: z.string().trim().max(80).default("Registered Device"),
  model: z.string().trim().max(80).default("Browser"),
  platform: z.string().trim().max(48).default("Unknown OS"),
  osVersion: z.string().trim().max(32).default(""),
  browser: z.string().trim().max(48).default("Unknown Browser"),
  architecture: z.string().trim().max(32).nullable().optional().default(null),
  cpuCores: z.number().int().min(1).max(256).nullable().optional().default(null),
  gpuRenderer: z.string().trim().max(80).nullable().optional().default(null),
  screenMetrics: z.string().trim().max(32).nullable().optional().default(null),
  timezone: z.string().trim().max(64).nullable().optional().default(null),
  deviceType: z.enum(["desktop", "mobile", "tablet"]).default("desktop"),
  keyThumbprint: z.string().trim().max(48).nullable().optional().default(null),
  publicKeySpki: z.string().trim().max(512).nullable().optional().default(null),
  secureContext: z.boolean().default(false),
});

export const deviceMetadataSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Device name must be at least 2 characters.")
    .max(60, "Device name must not exceed 60 characters."),
});

export const pairVerifySchema = z.object({
  challengeId: z.string().trim().min(16).max(128),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Please enter the exact 6-digit verification code."),
  deviceName: z
    .string()
    .trim()
    .min(2, "Device name must be at least 2 characters.")
    .max(60, "Device name must not exceed 60 characters."),
  telemetry: clientTelemetrySchema,
});

const restoreImageTransformSchema = z
  .object({
    zoom: z.number().min(0.4).max(3).optional(),
    offsetXPercent: z.number().min(-120).max(120).optional(),
    offsetYPercent: z.number().min(-120).max(120).optional(),
    rotation: z.number().min(-360).max(360).optional(),
    fit: z.enum(["cover", "contain"]).optional(),
    aspect: z.enum(["1:1", "3:4", "4:3", "16:9", "original"]).optional(),
    clipCircle: z.boolean().optional(),
  })
  .optional();

const fullImageTransformSchema = z
  .object({
    zoom: z.number().min(0.4).max(3).default(1),
    offsetXPercent: z.number().min(-120).max(120).default(0),
    offsetYPercent: z.number().min(-120).max(120).default(0),
    rotation: z.number().min(-360).max(360).default(0),
    fit: z.enum(["cover", "contain"]).default("contain"),
    aspect: z
      .enum(["1:1", "3:4", "4:3", "16:9", "original"])
      .default("original"),
    clipCircle: z.boolean().default(false),
  })
  .optional();

const restorePsgcAddressSchema = z
  .object({
    regionCode: z.string().max(32),
    regionName: z.string().max(120),
    provinceCode: z.string().max(32).optional(),
    provinceName: z.string().max(120).optional(),
    cityCode: z.string().max(32),
    cityName: z.string().max(120),
    barangayCode: z.string().max(32).optional(),
    barangayName: z.string().max(120).optional(),
  })
  .optional();

const safeRelativeOrHttpUrl = (maxLen: number) =>
  z
    .string()
    .max(maxLen)
    .refine(
      (v) => !v.trim() || validateUrl(v, { allowRelativePath: true }).valid,
      { message: "URL must use https://, http://, or a safe relative path." }
    );

const safeHttpOnlyUrl = (maxLen: number) =>
  z
    .string()
    .max(maxLen)
    .refine(
      (v) => !v.trim() || validateUrl(v, { allowRelativePath: false }).valid,
      { message: "URL must start with https:// or http://." }
    );

const validIsoTimestampString = z
  .string()
  .max(64)
  .refine((v) => !Number.isNaN(Date.parse(v)), {
    message: "Invalid ISO timestamp.",
  });

const restoreProfileSchema = z.object({
  name: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  middleName: z.string().max(80).default(""),
  fullName: z.string().min(2).max(140),
  monogram: z.string().min(1).max(8),
  monogramImageUrl: safeRelativeOrHttpUrl(600).optional(),
  monogramTransform: restoreImageTransformSchema,
  birthDate: z.string().max(24).optional().default("2003-09-12"),
  age: z.number().int().min(15).max(120).optional(),
  avatarUrl: safeRelativeOrHttpUrl(600),
  avatarTransform: restoreImageTransformSchema,
  resumeUrl: safeRelativeOrHttpUrl(600).default(""),
  education: z.object({
    degree: z.string().max(160),
    major: z.string().max(160),
    graduationYear: z.number().int().min(1980).max(2060),
    status: z.string().max(120),
  }),
  headline: z.string().min(2).max(200),
  heroEyebrow: z.string().max(120).optional(),
  roles: z.array(z.string().max(100)).min(1).max(20),
  bio: z.string().min(2).max(2000),
  heroCtaPrimary: z.string().max(80),
  heroCtaSecondary: z.string().max(80),
  heroScrollCue: z.string().max(80),
  storyHeading: z.string().max(200),
  storyBody: z.array(z.string().max(2000)).max(20),
  storyGraduationLabel: z.string().max(40).optional(),
  storyFocusValue: z.string().max(40).optional(),
  storyFocusLabel: z.string().max(40).optional(),
  contact: z.object({
    email: z.string().max(254),
    github: safeHttpOnlyUrl(300),
    linkedin: safeHttpOnlyUrl(300),
    location: z.string().max(200),
    address: restorePsgcAddressSchema,
    status: z.string().max(120),
  }),
});

export const restoreSectionHeadersSchema = z.object({
  storyEyebrow: z.string().max(200),
  skillsEyebrow: z.string().max(200),
  skillsHeading: z.string().max(240),
  skillsSubtitle: z.string().max(500),
  certificatesEyebrow: z.string().max(200).optional(),
  certificatesHeading: z.string().max(240).optional(),
  certificatesSubtitle: z.string().max(500).optional(),
  projectsEyebrow: z.string().max(200),
  projectsHeading: z.string().max(240),
  projectsCounterLabel: z.string().max(160),
  impactEyebrow: z.string().max(200),
  impactHeading: z.string().max(240),
  githubActivityTitle: z.string().max(120).optional(),
  githubProfileButtonLabel: z.string().max(80).optional(),
  contactEyebrow: z.string().max(200),
  contactHeading: z.string().max(240),
  contactSubtitle: z.string().max(600),
  contactFormTitle: z.string().max(200),
  contactFormSubtitle: z.string().max(500),
  contactLocationNote: z.string().max(120).optional(),
  footerTagline: z.string().max(300),
  footerCopyrightNote: z.string().max(120).optional(),
});

export const restoreMarqueePrinciplesSchema = z.array(z.string().max(160)).max(40);

export const restorePillarsSchema = z
  .array(
    z.object({
      number: z.string().max(16),
      title: z.string().max(140),
      description: z.string().max(600),
    })
  )
  .max(20);

export const restoreSkillsSchema = z
  .array(
    z.object({
      id: z.string().max(80),
      title: z.string().max(120),
      eyebrow: z.string().max(120),
      description: z.string().max(400),
      skills: z
        .array(
          z.object({
            name: z.string().max(100),
            level: z.string().max(60).optional().default(""),
            highlight: z.boolean().optional(),
          })
        )
        .max(50),
    })
  )
  .max(20);

export const restoreProjectsSchema = z
  .array(
    z.object({
      id: z.string().max(100),
      title: z.string().max(160),
      category: z.string().max(100),
      year: z.string().max(32),
      role: z.string().max(160),
      outcome: z.string().max(400),
      description: z.string().max(2000),
      problem: z.string().max(2000),
      solution: z.string().max(2000),
      stack: z.array(z.string().max(80)).max(30),
      image: safeRelativeOrHttpUrl(600),
      metrics: z.string().max(300),
      websiteUrl: safeHttpOnlyUrl(400).optional(),
      githubUrl: safeHttpOnlyUrl(400).optional(),
      liveUrl: safeHttpOnlyUrl(400).optional(),
      featured: z.boolean(),
      published: z.boolean().optional(),
    })
  )
  .max(60);

export const restoreImpactMetricsSchema = z
  .array(
    z.object({
      cardType: z.enum(["counter", "text", "live"]).optional(),
      liveSource: z
        .enum([
          "projects",
          "certificates",
          "skills",
          "github_repos",
          "github_stars",
          "github_followers",
        ])
        .optional(),
      value: z.string().max(32),
      prefix: z.string().max(24).optional(),
      suffix: z.string().max(24).optional(),
      label: z.string().max(140),
      description: z.string().max(500),
    })
  )
  .max(24);

export const portfolioRestoreSchema = z.object({
  profile: restoreProfileSchema.optional(),
  sectionHeaders: restoreSectionHeadersSchema.optional(),
  marqueePrinciples: restoreMarqueePrinciplesSchema.optional(),
  pillars: restorePillarsSchema.optional(),
  skills: restoreSkillsSchema.optional(),
  projects: restoreProjectsSchema.optional(),
  impactMetrics: restoreImpactMetricsSchema.optional(),
  messages: z
    .array(
      z.object({
        id: z.string().max(120),
        name: z.string().max(140),
        email: z.string().max(254),
        subject: z.string().max(240),
        message: z.string().max(4000),
        isRead: z.boolean(),
        isStarred: z.boolean(),
        emailDispatchStatus: z.enum(["sent", "skipped", "failed"]).optional(),
        repliedAt: validIsoTimestampString.nullable().optional(),
        replyCount: z.number().int().min(0).max(1000).optional(),
        lastReplySubject: z.string().max(240).nullable().optional(),
        createdAt: validIsoTimestampString,
      })
    )
    .max(5000)
    .optional(),
  analytics: z
    .array(
      z.object({
        id: z.string().max(120),
        type: z.enum([
          "page_view",
          "chapter_view",
          "project_click",
          "contact_click",
          "cv_download",
        ]),
        target: z.string().max(240),
        createdAt: validIsoTimestampString,
        sessionId: z.string().max(64).optional(),
        device: z.enum(["desktop", "tablet", "mobile"]).optional(),
        referrer: z.string().max(120).optional(),
      })
    )
    .max(25000)
    .optional(),
  appearance: z
    .object({
      defaultTheme: z.enum(["dark", "light", "system"]).optional(),
      accentPreset: z
        .enum([
          "vermilion",
          "ember",
          "cobalt",
          "emerald",
          "violet",
          "crimson",
          "custom",
        ])
        .optional(),
      customAccentHex: z
        .string()
        .trim()
        .regex(/^#[0-9a-fA-F]{6}$/, "Custom accent must be a #RRGGBB hex color.")
        .optional(),
      fontPairing: z.enum(["editorial", "geometric", "monolith"]).optional(),
      displayScale: z.enum(["compact", "standard", "large"]).optional(),
      surfaceRadius: z.enum(["sharp", "balanced", "soft"]).optional(),
      canvasTexture: z.enum(["clean", "grid", "dots"]).optional(),
      navbarStyle: z.enum(["glass", "solid"]).optional(),
      motionMode: z.enum(["system", "full", "reduced"]).optional(),
      smoothScroll: z.boolean().optional(),
      preloaderMode: z.enum(["always", "once-per-session", "off"]).optional(),
      marqueeSpeed: z.enum(["slow", "normal", "fast"]).optional(),
      magneticCursor: z.boolean().optional(),
      liquidDistortion: z.boolean().optional(),
      imageColorMode: z.enum(["grayscale-hover", "always-color"]).optional(),
      heroRimGlow: z.boolean().optional(),
      ambientStarfield: z.boolean().optional(),
      projectsLayout: z.enum(["staggered", "aligned"]).optional(),
      customCursorEnabled: z.boolean().optional(),
      customCursorDefaultUrl: z
        .string()
        .trim()
        .max(500)
        .refine((v) => validateCursorAssetUrl(v).valid, {
          message: "Cursor URL must be a valid /uploads/ path, /assets/ path, or https:// URL.",
        })
        .optional(),
      customCursorDefaultTransform: restoreImageTransformSchema,
      customCursorDefaultSourceSize: z.number().int().min(16).max(512).optional(),
      customCursorPointerUrl: z
        .string()
        .trim()
        .max(500)
        .refine((v) => validateCursorAssetUrl(v).valid, {
          message: "Pointer cursor URL must be a valid /uploads/ path, /assets/ path, or https:// URL.",
        })
        .optional(),
      customCursorPointerTransform: restoreImageTransformSchema,
      customCursorPointerSourceSize: z.number().int().min(16).max(512).optional(),
      customCursorSize: z
        .union([z.literal(32), z.literal(48), z.literal(64), z.literal(96)])
        .optional(),
      customCursorHotspotX: z.number().int().min(0).max(128).optional(),
      customCursorHotspotY: z.number().int().min(0).max(128).optional(),
      jumpscareEnabled: z.boolean().optional(),
      jumpscareTrigger: z
        .enum(["secret-taps", "get-in-touch", "prank-link", "first-click"])
        .optional(),
      jumpscareImageUrl: z
        .string()
        .trim()
        .max(500)
        .refine((v) => validateCursorAssetUrl(v).valid, {
          message: "Jumpscare image URL must be a valid /uploads/ path, /assets/ path, or https:// URL.",
        })
        .optional(),
      jumpscareImageTransform: restoreImageTransformSchema,
      jumpscareAudioUrl: z
        .string()
        .trim()
        .max(500)
        .refine((v) => validateCursorAssetUrl(v).valid, {
          message: "Jumpscare audio URL must be a valid /uploads/ path, /assets/ path, or https:// URL.",
        })
        .optional(),
      jumpscareVolume: z.number().min(0).max(1).optional(),
      jumpscareCaption: z.string().trim().max(80).optional(),
    })
    .optional(),
});

export const appearanceConfigSchema = z.object({
  defaultTheme: z.enum(["dark", "light", "system"]),
  accentPreset: z.enum([
    "vermilion",
    "ember",
    "cobalt",
    "emerald",
    "violet",
    "crimson",
    "custom",
  ]),
  customAccentHex: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Custom accent must be a valid #RRGGBB hex color."),
  fontPairing: z.enum(["editorial", "geometric", "monolith"]),
  displayScale: z.enum(["compact", "standard", "large"]),
  surfaceRadius: z.enum(["sharp", "balanced", "soft"]),
  canvasTexture: z.enum(["clean", "grid", "dots"]),
  navbarStyle: z.enum(["glass", "solid"]),
  motionMode: z.enum(["system", "full", "reduced"]),
  smoothScroll: z.boolean(),
  preloaderMode: z.enum(["always", "once-per-session", "off"]),
  marqueeSpeed: z.enum(["slow", "normal", "fast"]),
  magneticCursor: z.boolean(),
  liquidDistortion: z.boolean(),
  imageColorMode: z.enum(["grayscale-hover", "always-color"]),
  heroRimGlow: z.boolean(),
  ambientStarfield: z.boolean().optional().default(true),
  projectsLayout: z.enum(["staggered", "aligned"]),
  customCursorEnabled: z.boolean().optional().default(false),
  customCursorDefaultUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => validateCursorAssetUrl(v).valid, {
      message: "Cursor URL must be a valid /uploads/ path, /assets/ path, or https:// URL.",
    })
    .optional()
    .default(""),
  customCursorDefaultTransform: fullImageTransformSchema,
  customCursorDefaultSourceSize: z.number().int().min(16).max(512).optional(),
  customCursorPointerUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => validateCursorAssetUrl(v).valid, {
      message: "Pointer cursor URL must be a valid /uploads/ path, /assets/ path, or https:// URL.",
    })
    .optional()
    .default(""),
  customCursorPointerTransform: fullImageTransformSchema,
  customCursorPointerSourceSize: z.number().int().min(16).max(512).optional(),
  customCursorSize: z
    .union([z.literal(32), z.literal(48), z.literal(64), z.literal(96)])
    .optional()
    .default(48),
  customCursorHotspotX: z.number().int().min(0).max(128).optional().default(4),
  customCursorHotspotY: z.number().int().min(0).max(128).optional().default(4),
  jumpscareEnabled: z.boolean().optional().default(false),
  jumpscareTrigger: z
    .enum(["secret-taps", "get-in-touch", "prank-link", "first-click"])
    .optional()
    .default("secret-taps"),
  jumpscareImageUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => validateCursorAssetUrl(v).valid, {
      message: "Jumpscare image URL must be a valid /uploads/ path, /assets/ path, or https:// URL.",
    })
    .optional()
    .default(""),
  jumpscareImageTransform: fullImageTransformSchema,
  jumpscareAudioUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => validateCursorAssetUrl(v).valid, {
      message: "Jumpscare audio URL must be a valid /uploads/ path, /assets/ path, or https:// URL.",
    })
    .optional()
    .default(""),
  jumpscareVolume: z.number().min(0).max(1).optional().default(0.65),
  jumpscareCaption: z.string().trim().max(80).optional().default("GOTCHA."),
});

export const restoreSectionsSchema = z.object({
  profile: z.boolean().default(true),
  narrative: z.boolean().default(true),
  skills: z.boolean().default(true),
  projects: z.boolean().default(true),
  appearance: z.boolean().default(true),
  messages: z.boolean().default(false),
  analytics: z.boolean().default(false),
});

export type RestoreSectionFlags = z.infer<typeof restoreSectionsSchema>;


