import fs from "fs";
import path from "path";
import { spawn, spawnSync } from "child_process";

const projectRoot = process.cwd();
const dataDir =
  process.env.PORTFOLIO_DATA_DIR ||
  path.resolve(projectRoot, "test-results", ".e2e-data");

// Start every E2E suite with an isolated JSON test fixture so live `data/` is untouched
// and production code stays completely free of hardcoded seed data.
fs.rmSync(dataDir, { recursive: true, force: true });
fs.mkdirSync(dataDir, { recursive: true });

const e2ePortfolioFixture = {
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
      "Built end-to-end systems spanning database schemas, backend APIs, and responsive interfaces.",
      "Focused on clean data flow, resilient architecture, and measurable business outcomes.",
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
      "Bridging database infrastructure with modern frontend engineering and quantitative business analytics.",
    certificatesEyebrow: "CH // 03 · Certified Competence",
    certificatesHeading: "CREDENTIALS & RECOGNITIONS.",
    certificatesSubtitle:
      "Academic honors, applied business analytics credentials, and engineering certifications.",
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
    contactFormSubtitle: "Send a message directly through this form.",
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
        "Owning database schemas, server routes, and frontend delivery completely end-to-end.",
    },
    {
      number: "02",
      title: "Analytics-Powered Engineering",
      description:
        "Combining software architecture with data clarity and measurable outcomes.",
    },
  ],
  skills: [
    {
      id: "database",
      title: "Database & Data Architecture",
      eyebrow: "Layer 01 / Foundation",
      description:
        "Designing normalized relational schemas and reliable query pipelines.",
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
        "Crafting hardware-accelerated, responsive React and Next.js applications.",
      skills: [
        { name: "Next.js", level: "Advanced", highlight: true },
        { name: "TypeScript", level: "Advanced", highlight: true },
      ],
    },
  ],
  certificates: [],
  projects: [
    {
      id: "capstone-system",
      title: "Enterprise Group Capstone System",
      category: "Full-Stack System",
      year: "2025-2026",
      role: "Lead Full-Stack Developer",
      outcome: "Production Capstone System",
      description:
        "An end-to-end web system architected to automate operational workflows and records management.",
      problem:
        "Manual spreadsheets caused high error rates and severe delays in record processing.",
      solution:
        "Engineered a normalized relational schema, secured RESTful APIs, and a responsive operational dashboard.",
      stack: ["PostgreSQL", "Next.js", "TypeScript", "Tailwind CSS"],
      image: "/images/projects/capstone.webp",
      metrics: "Reduced record processing time by 65% with 100% data integrity.",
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
        "Interactive data visualization and statistical analytics platform translating high-volume records into executive KPIs.",
      problem:
        "Decision-makers lacked real-time visibility into historical trends and seasonal metrics.",
      solution:
        "Built SQL query engines and interactive forecast charts with dynamic filters.",
      stack: ["Python", "PostgreSQL", "Next.js", "TypeScript"],
      image: "/images/projects/analytics.webp",
      metrics: "Aggregated 10,000+ rows with sub-second chart rendering.",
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
      description: "Database, API, and UI built completely end-to-end.",
    },
    {
      value: "60-120",
      suffix: " FPS",
      label: "Fluid Motion Target",
      description: "GPU-composited animations across all viewports.",
    },
  ],
  messages: [],
  analytics: [],
  updatedAt: "2026-01-01T00:00:00.000Z",
};

fs.writeFileSync(
  path.join(dataDir, "portfolio-db.json"),
  JSON.stringify(e2ePortfolioFixture, null, 2),
  "utf-8"
);

const nextBin = path.resolve(
  projectRoot,
  "node_modules",
  "next",
  "dist",
  "bin",
  "next"
);

const buildIdPath = path.join(projectRoot, ".next", "BUILD_ID");
if (!fs.existsSync(buildIdPath)) {
  const buildResult = spawnSync(
    process.execPath,
    [nextBin, "build", "--webpack"],
    {
      cwd: projectRoot,
      env: process.env,
      stdio: "inherit",
    }
  );
  if (buildResult.status !== 0) {
    process.exit(buildResult.status ?? 1);
  }
}

const child = spawn(
  process.execPath,
  [nextBin, "start", "-p", "3100", "-H", "127.0.0.1"],
  {
    cwd: projectRoot,
    env: process.env,
    stdio: "inherit",
  }
);

const forwardSignal = (signal) => {
  if (!child.killed) {
    child.kill(signal);
  }
};

process.on("SIGINT", () => forwardSignal("SIGINT"));
process.on("SIGTERM", () => forwardSignal("SIGTERM"));

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
