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

export function sanitizeAvatarName(value) {
  const trimmed = String(value ?? "").trim();
  return /^[A-Za-z0-9_]{1,16}$/.test(trimmed) ? trimmed : "";
}

export function getRandomAvatarName() {
  return RANDOM_MINECRAFT_NAMES[Math.floor(Math.random() * RANDOM_MINECRAFT_NAMES.length)];
}

export function resolveAvatarName(avatarKey, username) {
  const direct = sanitizeAvatarName(avatarKey);
  if (direct) {
    return direct;
  }
  if (LEGACY_AVATAR_KEYS.has(String(avatarKey ?? ""))) {
    return sanitizeAvatarName(username) || "Notch";
  }
  return sanitizeAvatarName(username) || "Notch";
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

export function buildAvatarUrl(avatarKey, username) {
  if (String(avatarKey ?? "").startsWith("/public/upload/")) {
    return `${resolveAvatarBaseOrigin()}${avatarKey}`;
  }
  if (/^https?:\/\//i.test(String(avatarKey ?? ""))) {
    return avatarKey;
  }
  const avatarName = resolveAvatarName(avatarKey, username);
  return `https://www.minecraftpfp.com/api/pfp/${encodeURIComponent(avatarName)}.png`;
}
