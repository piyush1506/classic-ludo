/**
 * Instant tap helper for Android WebView.
 * Fires on pointerup (when finger hasn't dragged > 14px) to bypass Chromium's
 * synthetic `click` delay (~40-80ms), while keeping `onClick` as a keyboard/a11y fallback.
 */
export function fastTap(handler, { disabled = false } = {}) {
  if (!handler || disabled) return {};

  let down = null;
  let lastPointerUpAt = 0;

  return {
    onPointerDown: (e) => {
      if (e.button && e.button !== 0) return;
      down = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerUp: (e) => {
      if (!down || down.id !== e.pointerId) return;
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      down = null;
      if (dx * dx + dy * dy <= 196) {
        lastPointerUpAt = performance.now();
        handler(e);
      }
    },
    onPointerCancel: () => {
      down = null;
    },
    onClick: (e) => {
      // Skip the trailing synthetic click if pointerUp already handled this tap
      if (performance.now() - lastPointerUpAt < 450) return;
      handler(e);
    }
  };
}
