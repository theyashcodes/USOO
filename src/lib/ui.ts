import { create } from "zustand";
export type Panel =
  | "onboarding"
  | "pair"
  | "profile"
  | "settings"
  | "privacy"
  | "notifications"
  | "question"
  | "garden"
  | "countdown"
  | "memories"
  | "jar"
  | "letter"
  | "bucket"
  | "cycle"
  | "mood"
  | "space"
  | null;
export const usePanel = create<{ panel: Panel; open: (panel: Panel) => void }>(
  (set) => ({ panel: null, open: (panel) => set({ panel }) }),
);
