function buildPageItems(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const items = [1];
  let start = Math.max(2, currentPage - 1);
  let end = Math.min(totalPages - 1, currentPage + 1);

  if (currentPage <= 4) {
    start = 2;
    end = 5;
  } else if (currentPage >= totalPages - 3) {
    start = totalPages - 4;
    end = totalPages - 1;
  }

  if (start > 2) {
    items.push("ellipsis-left");
  }

  for (let page = start; page <= end; page += 1) {
    items.push(page);
  }

  if (end < totalPages - 1) {
    items.push("ellipsis-right");
  }

  items.push(totalPages);
  return items;
}

export function Pagination({ currentPage, totalPages, onPageChange, disabled = false, className = "" }) {
  if (totalPages <= 1) {
    return null;
  }

  const pageItems = buildPageItems(currentPage, totalPages);

  return (
    <div className={["flex items-center justify-center gap-2", className].filter(Boolean).join(" ")}>
      <button
        className="ghost-button"
        type="button"
        disabled={disabled || currentPage <= 1}
        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
      >
        上一页
      </button>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {pageItems.map((item) => {
          if (typeof item !== "number") {
            return (
              <span key={item} className="px-2 text-sm text-[color:var(--theme-text-muted)]">
                ...
              </span>
            );
          }

          const isActive = item === currentPage;
          return (
            <button
              key={item}
              className={[
                "h-10 min-w-10 rounded-full border px-3 text-sm transition",
                isActive
                  ? "border-[color:var(--theme-tab-active-bg)] bg-[color:var(--theme-tab-active-bg)] text-[color:var(--theme-tab-active-text)]"
                  : "border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] text-[color:var(--theme-text)] hover:border-[color:var(--theme-accent-border)] hover:bg-[color:var(--theme-hover-bg)] hover:text-[color:var(--theme-title)]",
              ].join(" ")}
              type="button"
              disabled={disabled}
              onClick={() => onPageChange(item)}
            >
              {item}
            </button>
          );
        })}
      </div>
      <button
        className="ghost-button"
        type="button"
        disabled={disabled || currentPage >= totalPages}
        onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
      >
        下一页
      </button>
    </div>
  );
}
