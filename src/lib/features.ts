/**
 * Feature visibility flags for the active deployment.
 * Set VITE_SHOW_ALL_FEATURES=true to re-enable Care, Gifts, Timeline,
 * Garden, Surprise Studio, Activities, and Dashboard relationship widgets.
 */
export const showAllFeatures =
  import.meta.env.VITE_SHOW_ALL_FEATURES === "true";

export const features = {
  care: showAllFeatures,
  gifts: showAllFeatures,
  timeline: showAllFeatures,
  garden: showAllFeatures,
  studio: showAllFeatures,
  activities: showAllFeatures,
  dailyMoments: showAllFeatures,
  relationshipShortcuts: showAllFeatures,
} as const;
