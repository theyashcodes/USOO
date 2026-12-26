import { db } from "./data";

export interface ChatThemeTokens {
  bg: string;
  pattern: "dots" | "clouds" | "garden" | "picnic" | "stars" | "lavender";
  incomingBg: string;
  incomingText: string;
  outgoingBg: string;
  outgoingText: string;
  composerBg: string;
  composerInputBg: string;
  composerText: string;
  headerBg: string;
  headerText: string;
  accent: string;
  accentText: string;
  muted: string;
  border: string;
  isDark: boolean;
}

export interface ChatTheme {
  id: string;
  name: string;
  icon: string;
  description: string;
  version: number;
  seasonal?: string | null;
  tokens: ChatThemeTokens;
}

export const BUILTIN_CHAT_THEMES: ChatTheme[] = [
  {
    id: "cotton-candy",
    name: "Cotton Candy",
    icon: "🍬",
    description: "Pastel pink and baby blue",
    version: 1,
    tokens: {
      bg: "#FDF3F7",
      pattern: "dots",
      incomingBg: "#D5E8F7",
      incomingText: "#39323C",
      outgoingBg: "#F5D4DF",
      outgoingText: "#39323C",
      composerBg: "#FFFCF7",
      composerInputBg: "#F7EFF3",
      composerText: "#39323C",
      headerBg: "#FFFCF7",
      headerText: "#39323C",
      accent: "#9C6B82",
      accentText: "#FFFCF7",
      muted: "#817681",
      border: "#EEDFE5",
      isDark: false,
    },
  },
  {
    id: "cloud-nine",
    name: "Cloud Nine",
    icon: "☁️",
    description: "Soft blue and white clouds",
    version: 1,
    tokens: {
      bg: "#EEF6FC",
      pattern: "clouds",
      incomingBg: "#FFFFFF",
      incomingText: "#323A45",
      outgoingBg: "#CFE6F9",
      outgoingText: "#283546",
      composerBg: "#FFFFFF",
      composerInputBg: "#F1F7FC",
      composerText: "#323A45",
      headerBg: "#FFFFFF",
      headerText: "#323A45",
      accent: "#5A86AE",
      accentText: "#FFFFFF",
      muted: "#6F7F90",
      border: "#DCE9F4",
      isDark: false,
    },
  },
  {
    id: "little-garden",
    name: "Little Garden",
    icon: "🌷",
    description: "Sage green and tiny flowers",
    version: 1,
    tokens: {
      bg: "#F2F7EE",
      pattern: "garden",
      incomingBg: "#FFFCF7",
      incomingText: "#343D33",
      outgoingBg: "#D3E6C8",
      outgoingText: "#2B3829",
      composerBg: "#FFFCF7",
      composerInputBg: "#EFF5EB",
      composerText: "#343D33",
      headerBg: "#FFFCF7",
      headerText: "#343D33",
      accent: "#608156",
      accentText: "#FFFCF7",
      muted: "#6E7B6A",
      border: "#DCE6D5",
      isDark: false,
    },
  },
  {
    id: "peach-picnic",
    name: "Peach Picnic",
    icon: "🍑",
    description: "Peach and warm cream",
    version: 1,
    tokens: {
      bg: "#FFF6EC",
      pattern: "picnic",
      incomingBg: "#FFFFFF",
      incomingText: "#3D332D",
      outgoingBg: "#F8DEC5",
      outgoingText: "#403128",
      composerBg: "#FFFCF7",
      composerInputBg: "#FAF0E5",
      composerText: "#3D332D",
      headerBg: "#FFFCF7",
      headerText: "#3D332D",
      accent: "#B06D4A",
      accentText: "#FFFCF7",
      muted: "#87766C",
      border: "#F0E0D0",
      isDark: false,
    },
  },
  {
    id: "midnight-stars",
    name: "Midnight Stars",
    icon: "🌙",
    description: "Deep navy and subtle stars",
    version: 1,
    tokens: {
      bg: "#1D2033",
      pattern: "stars",
      incomingBg: "#2B2F48",
      incomingText: "#F2EFF9",
      outgoingBg: "#494770",
      outgoingText: "#F8F6FF",
      composerBg: "#23273D",
      composerInputBg: "#2F344F",
      composerText: "#F2EFF9",
      headerBg: "#23273D",
      headerText: "#F2EFF9",
      accent: "#B8A6E8",
      accentText: "#1D2033",
      muted: "#A6A3BE",
      border: "#343954",
      isDark: true,
    },
  },
  {
    id: "lavender-dreams",
    name: "Lavender Dreams",
    icon: "🪻",
    description: "Lavender and soft purple",
    version: 1,
    tokens: {
      bg: "#F4F0FA",
      pattern: "lavender",
      incomingBg: "#FFFFFF",
      incomingText: "#39323C",
      outgoingBg: "#E2D5F3",
      outgoingText: "#362C44",
      composerBg: "#FFFCF7",
      composerInputBg: "#F2ECF9",
      composerText: "#39323C",
      headerBg: "#FFFCF7",
      headerText: "#39323C",
      accent: "#7A5D9E",
      accentText: "#FFFCF7",
      muted: "#7D7387",
      border: "#E6DCF2",
      isDark: false,
    },
  },
];

export async function loadAvailableThemes(): Promise<ChatTheme[]> {
  if (!db) return BUILTIN_CHAT_THEMES;
  try {
    const { data, error } = await db
      .from("chat_themes")
      .select("id,name,version,tokens,seasonal_tag")
      .eq("active", true);
    if (error || !data?.length) return BUILTIN_CHAT_THEMES;
    const byId = new Map(BUILTIN_CHAT_THEMES.map((t) => [t.id, t]));
    for (const row of data as {
      id: string;
      name: string;
      version: number;
      tokens: ChatThemeTokens;
      seasonal_tag?: string | null;
    }[]) {
      const base = byId.get(row.id);
      byId.set(row.id, {
        id: row.id,
        name: row.name,
        icon: base?.icon ?? "✨",
        description: base?.description ?? "Seasonal collection",
        version: row.version,
        seasonal: row.seasonal_tag ?? null,
        tokens: { ...(base?.tokens ?? BUILTIN_CHAT_THEMES[0].tokens), ...row.tokens },
      });
    }
    return Array.from(byId.values());
  } catch {
    return BUILTIN_CHAT_THEMES;
  }
}

export function themeStyleVars(theme: ChatTheme): React.CSSProperties {
  const t = theme.tokens;
  return {
    "--chat-bg": t.bg,
    "--chat-in-bg": t.incomingBg,
    "--chat-in-text": t.incomingText,
    "--chat-out-bg": t.outgoingBg,
    "--chat-out-text": t.outgoingText,
    "--chat-composer-bg": t.composerBg,
    "--chat-input-bg": t.composerInputBg,
    "--chat-composer-text": t.composerText,
    "--chat-header-bg": t.headerBg,
    "--chat-header-text": t.headerText,
    "--chat-accent": t.accent,
    "--chat-accent-text": t.accentText,
    "--chat-muted": t.muted,
    "--chat-border": t.border,
  } as React.CSSProperties;
}
