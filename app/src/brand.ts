export const BRAND = {
  name: "Orbit",
  description: "Twój dzień i wspólne rachunki ekipy w jednym miejscu",
  background: "#0b0d13",
  backgroundLight: "#eef0f4",
} as const;

export const START_URL = "/";

export const STORAGE = {
  session: "orbit.session",
  theme: "orbit.theme",
  sound: "orbit.sound",
  intro: "orbit.intro",
  seenComments: "orbit.seen-comments",
  seenGroups: "orbit.seen-groups",
  lastGroup: "orbit.last-group",
  lastGame: "orbit.last-game",
} as const;

export const LEGACY_STORAGE = ["orbit.section", "orbit.no-ledger"] as const;
