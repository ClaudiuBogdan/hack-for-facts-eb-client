import { STUDY_INDEX } from "./src/features/studies/registry/study-index";
import { defineConfig } from "@lingui/cli";

// Tests may call i18n._() with throwaway ids; they never belong in a catalogue (and the parts generator
// rejects origins it cannot place in a section).
const TESTS = "<rootDir>/src/**/*.test.{ts,tsx}";

const PROPOSAL = [
  "<rootDir>/src/routes/national-budget.2027.proiect*.tsx",
  "<rootDir>/src/features/national-budget/proposal/**",
];

const config = defineConfig({
  sourceLocale: "en",
  locales: ["en", "ro"],
  catalogs: [
    {
      path: "<rootDir>/src/locales/{locale}/messages",
      include: ["<rootDir>/src"],
      exclude: [
        TESTS,
        ...PROPOSAL,
        "<rootDir>/src/routes/admin/**",
        "<rootDir>/src/routes/pnrr.tsx",
        "<rootDir>/src/routes/pnrr.lazy.tsx",
        "<rootDir>/src/routes/pnrr_*.tsx",
        "<rootDir>/src/features/campaigns/buget/admin/**",
        "<rootDir>/src/features/pnrr/**",
        // Local-only prototyping surface. Prototypes may use t/<Trans>; the
        // source message renders under `vite dev`. Strings enter the catalogs
        // on promotion, keeping messages.po out of every prototype commit.
        "<rootDir>/src/development/**",
        ...STUDY_INDEX.filter(({ status }) => status === "draft").map(
          ({ slug }) => `<rootDir>/src/features/studies/content/${slug}/**`,
        ),
      ],
    },
    {
      path: "<rootDir>/src/locales/{locale}/admin",
      include: [
        "<rootDir>/src/routes/admin/**",
        "<rootDir>/src/features/campaigns/buget/admin/**",
      ],
      exclude: [TESTS],
    },
    {
      path: "<rootDir>/src/locales/{locale}/pnrr",
      include: [
        "<rootDir>/src/routes/pnrr.tsx",
        "<rootDir>/src/routes/pnrr.lazy.tsx",
        "<rootDir>/src/routes/pnrr_*.tsx",
        "<rootDir>/src/features/pnrr/**",
      ],
      exclude: [TESTS],
    },
    {
      path: "<rootDir>/src/locales/{locale}/proposal",
      include: PROPOSAL,
      exclude: [TESTS],
    },
  ],
});

export default config;
