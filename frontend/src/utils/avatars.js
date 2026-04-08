const LEGACY_AVATAR_KEYS = new Set([
  "aurora",
  "ocean",
  "rose",
  "creeper",
  "enderman",
  "slime",
  "blaze",
  "villager",
  "piglin",
  "snow_golem",
  "prismarine",
  "random",
]);

const RANDOM_MINECRAFT_NAMES = [
  "Notch",
  "jeb_",
  "Dinnerbone",
  "Dream",
  "Technoblade",
  "Etho",
  "MumboJumbo",
  "Grian",
  "Ph1LzA",
  "CaptainSparklez",
];

const DEFAULT_MINECRAFT_AVATAR_NAME = "Steve";

export function sanitizeAvatarName(value) {
  const trimmed = String(value ?? "").trim();
  return /^[A-Za-z0-9_]{1,16}$/.test(trimmed) ? trimmed : "";
}

export function getRandomAvatarName() {
  return RANDOM_MINECRAFT_NAMES[Math.floor(Math.random() * RANDOM_MINECRAFT_NAMES.length)];
}

export function resolveAvatarName(avatarKey, username) {
  const normalizedUsername = sanitizeAvatarName(username);
  if (!normalizedUsername) {
    return DEFAULT_MINECRAFT_AVATAR_NAME;
  }

  const direct = sanitizeAvatarName(avatarKey);
  if (direct) {
    return direct;
  }
  if (LEGACY_AVATAR_KEYS.has(String(avatarKey ?? ""))) {
    return normalizedUsername;
  }
  return normalizedUsername;
}

function buildDefaultAvatarSvg(seed) {
  const normalizedSeed = String(seed ?? "").trim() || "OJ";
  const label = normalizedSeed.slice(0, 2).toUpperCase();
  const hue = [...normalizedSeed].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
  const accent = (hue + 28) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="hsl(${hue} 78% 48%)"/>
      <stop offset="100%" stop-color="hsl(${accent} 74% 34%)"/>
    </linearGradient>
  </defs>
  <rect width="256" height="256" rx="64" fill="url(#bg)"/>
  <circle cx="196" cy="60" r="22" fill="rgba(255,255,255,0.72)"/>
  <rect x="66" y="74" width="124" height="124" rx="36" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="5"/>
  <text x="128" y="146" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="72" font-weight="700" fill="white">${label}</text>
</svg>`;
}

function buildDefaultAvatarDataUrl(seed) {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(buildDefaultAvatarSvg(seed))}`;
}

function resolveAvatarBaseOrigin() {
  const uploadBase = String(import.meta.env.VITE_PUBLIC_UPLOAD_BASE_URL ?? "");
  if (/^https?:\/\//i.test(uploadBase)) {
    return uploadBase.replace(/\/+$/, "");
  }
  const apiBase = String(import.meta.env.VITE_API_BASE_URL ?? "/api");
  if (/^https?:\/\//i.test(apiBase)) {
    return new URL(apiBase).origin;
  }
  return "";
}

function resolveApiBaseUrl() {
  const raw = String(import.meta.env.VITE_API_BASE_URL ?? "/api");
  const normalized = raw.endsWith("/") ? raw.slice(0, -1) : raw;
  if (/^https?:\/\//i.test(normalized)) {
    return normalized.endsWith("/api") ? normalized : `${normalized}/api`;
  }
  return normalized === "/api" ? "/api" : (normalized.endsWith("/api") ? normalized : `${normalized}/api`);
}

export function buildAvatarUrl(avatarKey, username) {
  if (String(avatarKey ?? "").startsWith("/public/upload/")) {
    return `${resolveAvatarBaseOrigin()}${avatarKey}`;
  }
  if (/^https?:\/\//i.test(String(avatarKey ?? ""))) {
    return avatarKey;
  }
  const avatarName = resolveAvatarName(avatarKey, username);
  return `${resolveApiBaseUrl()}/avatars/minecraft/${encodeURIComponent(avatarName)}.png`;
}
