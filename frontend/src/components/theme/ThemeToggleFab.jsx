import { useEffect, useRef, useState } from "react";

import { useTheme } from "./ThemeProvider";

const STORAGE_KEY = "oj-theme-fab-position";
const BUTTON_SIZE = 52;
const EDGE_GAP = 16;
const DRAG_THRESHOLD = 6;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function getViewportPosition(x, y) {
  if (typeof window === "undefined") {
    return { x: EDGE_GAP, y: EDGE_GAP };
  }

  return {
    x: clamp(x, EDGE_GAP, window.innerWidth - BUTTON_SIZE - EDGE_GAP),
    y: clamp(y, EDGE_GAP, window.innerHeight - BUTTON_SIZE - EDGE_GAP),
  };
}

function readInitialPosition() {
  if (typeof window === "undefined") {
    return { x: EDGE_GAP, y: EDGE_GAP };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return getViewportPosition(window.innerWidth - BUTTON_SIZE - 28, window.innerHeight - BUTTON_SIZE - 28);
    }

    const parsed = JSON.parse(raw);
    if (typeof parsed?.x !== "number" || typeof parsed?.y !== "number") {
      return getViewportPosition(window.innerWidth - BUTTON_SIZE - 28, window.innerHeight - BUTTON_SIZE - 28);
    }

    return getViewportPosition(parsed.x, parsed.y);
  } catch (_) {
    return getViewportPosition(window.innerWidth - BUTTON_SIZE - 28, window.innerHeight - BUTTON_SIZE - 28);
  }
}

export function ThemeToggleFab() {
  const { theme, toggleTheme } = useTheme();
  const [position, setPosition] = useState(readInitialPosition);
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef({
    pointerId: null,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  useEffect(() => {
    function handleResize() {
      setPosition((current) => getViewportPosition(current.x, current.y));
    }

    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(position));
  }, [position]);

  function handlePointerDown(event) {
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: position.x,
      originY: position.y,
      moved: false,
    };
    setIsDragging(false);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event) {
    if (dragStateRef.current.pointerId !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - dragStateRef.current.startX;
    const deltaY = event.clientY - dragStateRef.current.startY;
    const movedDistance = Math.abs(deltaX) + Math.abs(deltaY);
    if (movedDistance >= DRAG_THRESHOLD) {
      dragStateRef.current.moved = true;
      setIsDragging(true);
    }

    if (!dragStateRef.current.moved) {
      return;
    }

    setPosition(
      getViewportPosition(
        dragStateRef.current.originX + deltaX,
        dragStateRef.current.originY + deltaY,
      ),
    );
  }

  function handlePointerUp(event) {
    if (dragStateRef.current.pointerId !== event.pointerId) {
      return;
    }

    const moved = dragStateRef.current.moved;
    dragStateRef.current.pointerId = null;
    setIsDragging(false);

    if (!moved) {
      toggleTheme();
    }
  }

  return (
    <button
      type="button"
      className={[
        "theme-fab",
        theme === "light" ? "theme-fab-light" : "theme-fab-dark",
        isDragging ? "scale-105 shadow-2xl" : "",
      ].join(" ")}
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      aria-label={`切换到${theme === "light" ? "深色" : "浅色"}模式`}
      title={`拖动移动，点击切换到${theme === "light" ? "深色" : "浅色"}模式`}
    >
      <span className={["theme-fab-core", theme === "light" ? "theme-fab-core-light" : "theme-fab-core-dark"].join(" ")} />
    </button>
  );
}
