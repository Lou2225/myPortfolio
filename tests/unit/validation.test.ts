import { describe, expect, it } from "vitest";
import { isSafeUploadStoragePath } from "@/lib/backups";
import { createTestPortfolioFixture } from "../fixtures/portfolioFixture";
import {
  contactFormSchema,
  contactReplySchema,
  portfolioRestoreSchema,
  restoreSectionHeadersSchema,
  validateProjectsDraft,
  validateSkillsImpactDraft,
  validateStoryDraft,
} from "@/lib/validation";

describe("Validation & Path Traversal Guards", () => {
  it("validates public contact form submissions and normalizes email casing", () => {
    const valid = contactFormSchema.safeParse({
      name: "  Alex Rivera ",
      email: "  Alex.Rivera@Example.COM ",
      subject: "Full-Stack Role Inquiry",
      message: "Hello Lou, we would love to schedule a technical conversation.",
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe("alex.rivera@example.com");
      expect(valid.data.name).toBe("Alex Rivera");
    }

    const badEmail = contactFormSchema.safeParse({
      name: "Alex Rivera",
      email: "not-an-email",
      subject: "Role Inquiry",
      message: "Hello Lou, this has enough characters to pass message length.",
    });
    expect(badEmail.success).toBe(false);

    const shortMessage = contactFormSchema.safeParse({
      name: "Alex Rivera",
      email: "alex@example.com",
      subject: "Hi",
      message: "Too short",
    });
    expect(shortMessage.success).toBe(false);
  });

  it("validates admin inbox reply payloads via contactReplySchema", () => {
    expect(
      contactReplySchema.safeParse({
        id: "msg_123",
        subject: "Re: Architecture Call",
        replyBody: "Thanks for reaching out — happy to connect on Thursday.",
      }).success
    ).toBe(true);

    expect(
      contactReplySchema.safeParse({
        id: "",
        subject: "Re:",
        replyBody: "Thanks for reaching out — happy to connect.",
      }).success
    ).toBe(false);

    expect(
      contactReplySchema.safeParse({
        id: "msg_123",
        subject: "Ok",
        replyBody: "Hey",
      }).success
    ).toBe(false);
  });

  it("validates backup/restore payloads including extended reply fields and analytics", () => {
    const seed = createTestPortfolioFixture();
    const parsed = portfolioRestoreSchema.safeParse({
      profile: seed.profile,
      projects: seed.projects,
      messages: [
        {
          id: "msg_1",
          name: "Hiring Manager",
          email: "hiring@example.com",
          subject: "Interview",
          message: "Can we talk this week about a senior role?",
          createdAt: "2026-11-15T10:00:00.000Z",
          isRead: true,
          isStarred: false,
          emailDispatchStatus: "sent",
          repliedAt: "2026-11-15T11:00:00.000Z",
          replyCount: 1,
          lastReplySubject: "Re: Interview",
        },
      ],
      analytics: seed.analytics,
    });

    expect(parsed.success).toBe(true);
  });

  it("allows only constrained two-segment upload storage paths", () => {
    expect(isSafeUploadStoragePath("projects/demo-1234.webp")).toBe(true);
    expect(isSafeUploadStoragePath("resume/lou-cv-2026.pdf")).toBe(true);
    expect(isSafeUploadStoragePath("hero/avatar_1.png")).toBe(true);

    expect(isSafeUploadStoragePath("../secret.json")).toBe(false);
    expect(isSafeUploadStoragePath("projects/../secret.png")).toBe(false);
    expect(isSafeUploadStoragePath("projects\\windows.png")).toBe(false);
    expect(isSafeUploadStoragePath("projects/nested/deep.png")).toBe(false);
    expect(isSafeUploadStoragePath("otherfolder/avatar.png")).toBe(false);
    expect(isSafeUploadStoragePath("projects/query?v=1.png")).toBe(false);
  });

  it("validates optional project websiteUrl alongside githubUrl and liveUrl", () => {
    const seed = createTestPortfolioFixture();
    const baseProject = seed.projects[0];

    expect(
      validateProjectsDraft([
        { ...baseProject, websiteUrl: "https://example.com/app" },
      ]).valid
    ).toBe(true);

    const invalidWebsite = validateProjectsDraft([
      { ...baseProject, websiteUrl: "javascript:alert(1)" },
    ]);
    expect(invalidWebsite.valid).toBe(false);
    expect(invalidWebsite.errors.some((e) => /website/i.test(e))).toBe(true);

    const restoreCheck = portfolioRestoreSchema.safeParse({
      projects: [{ ...baseProject, websiteUrl: "https://example.com/site" }],
    });
    expect(restoreCheck.success).toBe(true);
  });

  it("validates optional Story Quick-Facts fields in Story draft and restore schema", () => {
    const seed = createTestPortfolioFixture();
    expect(
      validateStoryDraft({
        storyEyebrow: seed.sectionHeaders.storyEyebrow,
        storyHeading: seed.profile.storyHeading,
        storyBody: seed.profile.storyBody,
        storyGraduationLabel: "Graduating",
        storyFocusValue: "Full-Stack & AI",
        storyFocusLabel: "Core Focus",
        pillars: seed.pillars,
        marqueePrinciples: seed.marqueePrinciples,
      }).valid
    ).toBe(true);

    const tooLong = validateStoryDraft({
      storyEyebrow: seed.sectionHeaders.storyEyebrow,
      storyHeading: seed.profile.storyHeading,
      storyBody: seed.profile.storyBody,
      storyFocusValue: "A".repeat(45),
      pillars: seed.pillars,
      marqueePrinciples: seed.marqueePrinciples,
    });
    expect(tooLong.valid).toBe(false);

    expect(
      portfolioRestoreSchema.safeParse({
        profile: {
          ...seed.profile,
          storyGraduationLabel: "Graduated",
          storyFocusValue: "Analytics",
          storyFocusLabel: "Focus",
        },
      }).success
    ).toBe(true);
  });

  it("supports counter, text, and live Impact Metric card types and preserves all SectionHeaders fields", () => {
    const seed = createTestPortfolioFixture();
    const draftCheck = validateSkillsImpactDraft({
      skills: seed.skills,
      sectionHeaders: {
        ...seed.sectionHeaders,
        certificatesEyebrow: "CH // 03 · Verified Credentials",
        certificatesHeading: "CERTIFICATES & HONORS.",
        certificatesSubtitle: "Official academic honors and technical certifications.",
        githubActivityTitle: "GitHub Engineering Pulse",
        githubProfileButtonLabel: "Open GitHub",
        contactFormTitle: "Send a Direct Message",
        contactFormSubtitle: "Reach out directly for engineering opportunities and collaborations.",
        contactLocationNote: "Remote & Hybrid",
      },
      impactMetrics: [
        {
          cardType: "counter",
          value: "100",
          suffix: "%",
          label: "End-to-End Ownership",
          description: "Full database, backend, and frontend ownership across systems.",
        },
        {
          cardType: "text",
          value: "End-to-End",
          label: "Delivery Model",
          description: "Architecture from relational schema design through deployment.",
        },
        {
          cardType: "live",
          liveSource: "projects",
          value: "",
          suffix: "+",
          label: "Shipped Systems",
          description: "Automatically synced with published portfolio case studies.",
        },
      ],
    });
    expect(draftCheck.valid).toBe(true);

    const parsedHeaders = restoreSectionHeadersSchema.parse({
      ...seed.sectionHeaders,
      certificatesEyebrow: "CH // 03 · Verified Credentials",
      certificatesHeading: "CERTIFICATES & HONORS.",
      certificatesSubtitle: "Official academic honors and technical certifications.",
      githubActivityTitle: "GitHub Engineering Pulse",
      githubProfileButtonLabel: "Open GitHub",
      contactFormTitle: "Send a Direct Message",
      contactFormSubtitle: "Reach out directly for engineering opportunities.",
      contactLocationNote: "Remote & Hybrid",
    });

    expect(parsedHeaders.certificatesEyebrow).toBe("CH // 03 · Verified Credentials");
    expect(parsedHeaders.githubActivityTitle).toBe("GitHub Engineering Pulse");
    expect(parsedHeaders.contactFormTitle).toBe("Send a Direct Message");
    expect(parsedHeaders.contactLocationNote).toBe("Remote & Hybrid");
  });
});
