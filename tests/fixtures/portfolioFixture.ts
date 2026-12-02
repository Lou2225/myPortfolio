import { DEFAULT_APPEARANCE } from "@/data/appearance";
import type { PortfolioDatabase } from "@/types/portfolio";

/**
 * Isolated test-only portfolio fixture used by unit & E2E suites so production
 * `src/data/*` stays completely free of hardcoded sample/seed content.
 */
export function createTestPortfolioFixture(): PortfolioDatabase {
  return {
    profile: {
      name: "Lou Diamond",
      lastName: "Valdellon",
      middleName: "Lava",
      fullName: "Lou Diamond Lava Valdellon",
      monogram: "LDV",
      monogramImageUrl: "",
      birthDate: "2004-05-12",
      age: 22,
      avatarUrl: "/assets/hero/avatar.webp",
      resumeUrl: "",
      education: {
        degree: "Bachelor of Science in Information Technology",
        major: "Business Analytics",
        graduationYear: 2026,
        status: "Graduating Student",
      },
      headline: "Full-Stack Developer & Business Analytics Specialist",
      roles: [
        "Full-Stack Developer",
        "Analytics Engineer",
        "Systems Architect",
        "Problem Solver",
      ],
      bio: "Graduating BSIT in Business Analytics bridging data intelligence with end-to-end software engineering.",
      heroCtaPrimary: "View Systems",
      heroCtaSecondary: "Contact Me",
      heroScrollCue: "Scroll to enter the story",
      storyHeading: "From Curiosity to Complete Full-Stack Ownership.",
      storyBody: [
        "Built end-to-end systems spanning database schemas, backend APIs, and responsive user interfaces.",
        "Focused on measurable outcomes, clean data flow, and reliable execution across the stack.",
      ],
      contact: {
        email: "loudiamond.valdellon@gmail.com",
        github: "https://github.com/Lou2225",
        linkedin: "https://linkedin.com",
        location: "Philippines",
        status: "Available for Software Engineering Roles",
      },
    },
    sectionHeaders: {
      storyEyebrow: "CH // 01 · The Origin Story",
      skillsEyebrow: "CH // 02 · Full-Stack Capabilities",
      skillsHeading: "THE FOUR SYSTEM LAYERS.",
      skillsSubtitle:
        "Bridging database infrastructure with modern frontend engineering and business analytics.",
      certificatesEyebrow: "CH // 03 · Certified Competence",
      certificatesHeading: "CREDENTIALS & RECOGNITIONS.",
      certificatesSubtitle:
        "Academic honors, business analytics credentials, and engineering certifications.",
      projectsEyebrow: "CH // 04 · Selected Work",
      projectsHeading: "SYSTEMS ENGINEERED END-TO-END.",
      projectsCounterLabel: "Featured Systems",
      impactEyebrow: "CH // 05 · By The Numbers",
      impactHeading: "MEASURED COMMITMENT.",
      contactEyebrow: "CH // 06 · Initiate Collaboration",
      contactHeading: "HAVE A SYSTEM TO BUILD OR A TEAM TO GROW?",
      contactSubtitle:
        "Open to software engineering, full-stack, and backend developer opportunities.",
      contactFormTitle: "Direct In-Site Dispatch",
      contactFormSubtitle:
        "Send a message directly through this form.",
      footerTagline: "Full-Stack Developer · BSIT Business Analytics",
    },
    marqueePrinciples: [
      "Architect The Database",
      "Build End-To-End",
      "Data-Driven Decisions",
      "Relentless Execution",
    ],
    pillars: [
      {
        number: "01",
        title: "100% Full-Stack Ownership",
        description:
          "From relational schemas to backend routes and polished UI, owning every layer cleanly.",
      },
      {
        number: "02",
        title: "Analytics-Powered Engineering",
        description:
          "Engineering software with quantitative clarity, low latency, and measurable impact.",
      },
    ],
    skills: [
      {
        id: "database",
        title: "Database & Data Architecture",
        eyebrow: "Layer 01 / Foundation",
        description:
          "Normalized relational schemas, query optimization, and transaction pipelines.",
        skills: [
          { name: "PostgreSQL", level: "Proficient", highlight: true },
          { name: "MySQL", level: "Advanced", highlight: true },
        ],
      },
      {
        id: "frontend",
        title: "Frontend Engineering & UI",
        eyebrow: "Layer 02 / Interface",
        description:
          "Hardware-accelerated, responsive React & Next.js interfaces.",
        skills: [
          { name: "Next.js", level: "Advanced", highlight: true },
          { name: "TypeScript", level: "Advanced", highlight: true },
        ],
      },
    ],
    certificates: [
      {
        id: "test-cert-academic",
        title: "Academic Excellence Credential",
        issuer: "Laguna University (LU)",
        issueDate: "2026-03",
        credentialId: "LU-TEST-001",
        category: "academic",
        skills: ["Business Analytics", "Full-Stack"],
        fileUrl: "/images/projects/capstone.webp",
        fileType: "image",
        featured: true,
        published: true,
        order: 0,
      },
    ],
    projects: [
      {
        id: "capstone-system",
        title: "Enterprise Group Capstone System",
        category: "Full-Stack System",
        year: "2025-2026",
        role: "Lead Full-Stack Developer",
        outcome: "Production Capstone System",
        description:
          "End-to-end web platform automating operational workflows, authentication, and records management.",
        problem:
          "Manual spreadsheets caused high error rates and slow processing across departments.",
        solution:
          "Engineered normalized relational schemas, role-based APIs, and a responsive operational dashboard.",
        stack: ["PostgreSQL", "Next.js", "TypeScript", "Tailwind CSS"],
        image: "/images/projects/capstone.webp",
        metrics: "Reduced record processing time by 65% with full integrity.",
        githubUrl: "https://github.com/Lou2225",
        liveUrl: "",
        featured: true,
        published: true,
      },
      {
        id: "business-analytics-dashboard",
        title: "Predictive Business Analytics Intelligence Hub",
        category: "Business Analytics",
        year: "2025",
        role: "Data & Analytics Developer",
        outcome: "Academic Excellence Showcase",
        description:
          "Interactive statistical analytics platform translating high-volume raw records into executive KPIs.",
        problem:
          "Decision-makers lacked real-time visibility into historical trends and seasonal demand.",
        solution:
          "Built SQL aggregation pipelines and interactive forecast visualizations with dynamic filters.",
        stack: ["Python", "PostgreSQL", "Next.js", "TypeScript"],
        image: "/images/projects/analytics.webp",
        metrics: "Aggregated 10,000+ records with sub-second dashboard rendering.",
        githubUrl: "https://github.com/Lou2225",
        liveUrl: "",
        featured: true,
        published: true,
      },
    ],
    impactMetrics: [
      {
        value: "100",
        suffix: "%",
        label: "Full-Stack Ownership",
        description: "Database, API, and UI engineered end-to-end.",
      },
      {
        value: "60-120",
        suffix: " FPS",
        label: "Fluid Motion Target",
        description: "GPU-composited animations across all viewports.",
      },
    ],
    appearance: DEFAULT_APPEARANCE,
    messages: [],
    analytics: [],
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}
