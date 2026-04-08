import { buildAvatarUrl } from "../../utils/avatars";

export function AvatarBadge({ avatarKey, username, size = 44, className = "" }) {
  return (
    <img
      alt={`${username ?? "user"} avatar`}
      src={buildAvatarUrl(avatarKey, username)}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={(event) => {
        const fallbackSrc = buildAvatarUrl("Steve", username);
        if (event.currentTarget.src === fallbackSrc) {
          event.currentTarget.onerror = null;
          event.currentTarget.removeAttribute("src");
          return;
        }
        event.currentTarget.src = fallbackSrc;
      }}
      width={size}
      height={size}
      style={{ width: size, height: size, minWidth: size, aspectRatio: "1 / 1" }}
      className={[
        "shrink-0 rounded-2xl border border-[color:var(--theme-panel-border)] object-cover shadow-sm",
        className,
      ].join(" ")}
    />
  );
}
