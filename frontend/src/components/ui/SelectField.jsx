import { useEffect, useMemo, useRef, useState } from "react";

export function SelectField({
  options,
  value,
  onChange,
  className = "",
  buttonClassName = "",
  menuClassName = "",
  disabled = false,
  placeholder = "",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef(null);
  const selectedOption = useMemo(
    () => options.find((option) => String(option.value) === String(value)),
    [options, value],
  );
  const currentLabel = selectedOption?.label ?? placeholder ?? "";

  useEffect(() => {
    function handlePointerDown(event) {
      if (!rootRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  function handleSelect(nextValue) {
    onChange(nextValue);
    setIsOpen(false);
  }

  return (
    <div ref={rootRef} className={["select-field", className].filter(Boolean).join(" ")}>
      <button
        className={["input-field select-field-trigger", buttonClassName].filter(Boolean).join(" ")}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((current) => !current)}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selectedOption?.tone ? <span className={["select-field-dot", `select-field-dot-${selectedOption.tone}`].join(" ")} aria-hidden="true" /> : null}
          <span className="truncate">{currentLabel}</span>
        </span>
        <svg className={["select-field-chevron", isOpen ? "select-field-chevron-open" : ""].join(" ")} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M5 7.5L10 12.5L15 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {isOpen ? (
        <div className={["select-field-menu", menuClassName].filter(Boolean).join(" ")} role="listbox">
          {options.map((option) => {
            const isActive = String(option.value) === String(value);
            return (
              <button
                key={`${option.value}-${option.label}`}
                className={["select-field-option", isActive ? "select-field-option-active" : ""].join(" ")}
                type="button"
                role="option"
                aria-selected={isActive}
                onClick={() => handleSelect(option.value)}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {option.tone ? <span className={["select-field-dot", `select-field-dot-${option.tone}`].join(" ")} aria-hidden="true" /> : null}
                  <span className="truncate">{option.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
