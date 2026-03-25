import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

const ActionFeedbackContext = createContext(null);

let nextFeedbackId = 1;

export function ActionFeedbackProvider({ children }) {
  const [items, setItems] = useState([]);
  const timersRef = useRef(new Map());
  const removalTimersRef = useRef(new Map());

  const dismissFeedback = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }

    setItems((current) => current.map((item) => (item.id === id ? { ...item, leaving: true } : item)));

    if (typeof window !== "undefined") {
      const removalTimer = window.setTimeout(() => {
        setItems((current) => current.filter((item) => item.id !== id));
        removalTimersRef.current.delete(id);
      }, 180);
      removalTimersRef.current.set(id, removalTimer);
    }
  }, []);

  const showFeedback = useCallback((message, options = {}) => {
    const id = nextFeedbackId += 1;
    const tone = options.tone ?? "info";
    const duration = options.duration ?? 1800;

    setItems((current) => [...current.slice(-2), { id, message, tone, leaving: false }]);

    if (typeof window !== "undefined" && duration > 0) {
      const timer = window.setTimeout(() => {
        dismissFeedback(id);
      }, duration);
      timersRef.current.set(id, timer);
    }

    return id;
  }, [dismissFeedback]);

  useEffect(() => {
    function handlePointerFeedback(event) {
      const target = event.target instanceof Element
        ? event.target.closest("button, a.primary-button, a.ghost-button, .submission-row-link, .nav-tab, .problem-submit-tool-button, .problem-sample-copy")
        : null;

      if (!target) {
        return;
      }

      if ("disabled" in target && target.disabled) {
        return;
      }

      if (target.getAttribute("aria-disabled") === "true") {
        return;
      }

      target.classList.remove("button-feedback-flash");
      window.requestAnimationFrame(() => {
        target.classList.add("button-feedback-flash");
        window.setTimeout(() => {
          target.classList.remove("button-feedback-flash");
        }, 220);
      });
    }

    document.addEventListener("click", handlePointerFeedback);
    return () => {
      document.removeEventListener("click", handlePointerFeedback);
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current.clear();
      removalTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      removalTimersRef.current.clear();
    };
  }, []);

  const contextValue = useMemo(
    () => ({
      showFeedback,
      dismissFeedback,
    }),
    [dismissFeedback, showFeedback],
  );

  return (
    <ActionFeedbackContext.Provider value={contextValue}>
      {children}
      <div className="action-feedback-stack" aria-live="polite" aria-atomic="true">
        {items.map((item) => (
          <div
            key={item.id}
            className={`action-feedback-pill action-feedback-pill-${item.tone}${item.leaving ? " action-feedback-pill-leaving" : ""}`}
          >
            {item.message}
          </div>
        ))}
      </div>
    </ActionFeedbackContext.Provider>
  );
}

export function useActionFeedback() {
  const context = useContext(ActionFeedbackContext);

  if (!context) {
    throw new Error("useActionFeedback must be used inside ActionFeedbackProvider.");
  }

  return context;
}
