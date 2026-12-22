import {
  MESSAGES,
  OVERLAY_CLASS,
  OVERLAY_CSS_PATH,
  OVERLAY_DIMMED_CLASS,
  OVERLAY_HOST_CLASS,
  OVERLAY_INSTRUCTION_CLASS,
  OVERLAY_INSTRUCTION_TEXT,
  OVERLAY_SELECTING_CLASS,
  OVERLAY_SELECTION_CLASS,
  UNSUPPORTED_PAGE_ERROR,
} from "../../../const/const.scan.js";
import { contentScreenshotCapture } from "./screenshot.js";

const SCAN_SEL_LEFT_VAR = "--scan-sel-left";
const SCAN_SEL_TOP_VAR = "--scan-sel-top";
const SCAN_SEL_WIDTH_VAR = "--scan-sel-width";
const SCAN_SEL_HEIGHT_VAR = "--scan-sel-height";
const SCAN_CLIP_PATH_VAR = "--scan-clip-path";

let overlayTeardown = null;

/** Creates and mounts the QR scan overlay in the page DOM. */
function contentOverlayCreate() {
  const bodyStyle = getComputedStyle(document.body);
  const mountParent =
    bodyStyle.transform !== "none" ||
    bodyStyle.filter !== "none" ||
    bodyStyle.perspective !== "none" ||
    bodyStyle.isolation === "isolate" ||
    bodyStyle.willChange.includes("transform") ||
    bodyStyle.willChange.includes("filter")
      ? document.documentElement
      : document.body;

  const host = document.createElement("div");
  host.className = OVERLAY_HOST_CLASS;
  Object.assign(host.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    zIndex: "2147483647",
    pointerEvents: "none",
    margin: "0",
    padding: "0",
    border: "none",
    background: "transparent",
  });

  const shadow = host.attachShadow({ mode: "closed" });
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = chrome.runtime.getURL(OVERLAY_CSS_PATH);
  shadow.append(stylesheet);

  const overlay = document.createElement("div");
  overlay.className = OVERLAY_CLASS;

  const selectionBox = document.createElement("div");
  selectionBox.className = OVERLAY_SELECTION_CLASS;

  const instruction = document.createElement("div");
  instruction.className = OVERLAY_INSTRUCTION_CLASS;
  instruction.textContent = OVERLAY_INSTRUCTION_TEXT;

  overlay.append(selectionBox, instruction);
  shadow.append(overlay);
  mountParent.append(host);

  return { host, shadow, overlay, selectionBox };
}

/** Removes the QR scan overlay and optionally notifies cancellation. */
function contentOverlayRemove({ notifyCancel = false } = {}) {
  overlayTeardown?.();
  overlayTeardown = null;
  document.querySelector(`.${OVERLAY_HOST_CLASS}`)?.remove();

  if (notifyCancel) {
    chrome.runtime.sendMessage({ action: MESSAGES.CANCELLED_EVENT, reopenPopup: true });
  }
}

/** Starts the QR scan overlay and handles selection pointer events. */
function contentOverlayStart() {
  contentOverlayRemove();

  const { overlay, selectionBox } = contentOverlayCreate();
  let startX = 0;
  let startY = 0;
  let isSelecting = false;

  const onCancel = () => contentOverlayRemove({ notifyCancel: true });

  const onComplete = async (selection) => {
    // Remove overlay before capturing so the dimmed backdrop is never in the screenshot.
    contentOverlayRemove();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    try {
      const cropped = await contentScreenshotCapture(selection);

      await chrome.runtime.sendMessage({
        action: MESSAGES.SCAN_QR_CODE,
        imageData: cropped.imageData,
        width: cropped.width,
        height: cropped.height,
      });
    } catch (error) {
      console.warn("[scan-content] contentOverlayStart capture failed", error);

      const message =
        error instanceof Error ? error.message : UNSUPPORTED_PAGE_ERROR;

      await chrome.runtime.sendMessage({
        action: MESSAGES.SCAN_QR_CODE,
        error: message,
      });
    }
  };

  const onPointerDown = (event) => {
    if (event.button !== 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    isSelecting = true;
    startX = event.clientX;
    startY = event.clientY;

    selectionBox.classList.add(OVERLAY_SELECTING_CLASS);
    selectionBox.style.setProperty(SCAN_SEL_LEFT_VAR, `${startX}px`);
    selectionBox.style.setProperty(SCAN_SEL_TOP_VAR, `${startY}px`);
    selectionBox.style.setProperty(SCAN_SEL_WIDTH_VAR, "0px");
    selectionBox.style.setProperty(SCAN_SEL_HEIGHT_VAR, "0px");
    overlay.classList.remove(OVERLAY_DIMMED_CLASS);
    overlay.style.removeProperty(SCAN_CLIP_PATH_VAR);
    overlay.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event) => {
    if (!isSelecting) {
      return;
    }

    const cursorX = event.clientX;
    const cursorY = event.clientY;
    const width = cursorX - startX;
    const height = cursorY - startY;
    const absWidth = Math.abs(width);
    const absHeight = Math.abs(height);
    const left = width < 0 ? cursorX : startX;
    const top = height < 0 ? cursorY : startY;

    selectionBox.style.setProperty(SCAN_SEL_LEFT_VAR, `${left}px`);
    selectionBox.style.setProperty(SCAN_SEL_TOP_VAR, `${top}px`);
    selectionBox.style.setProperty(SCAN_SEL_WIDTH_VAR, `${absWidth}px`);
    selectionBox.style.setProperty(SCAN_SEL_HEIGHT_VAR, `${absHeight}px`);

    if (absWidth <= 0 || absHeight <= 0) {
      overlay.classList.remove(OVERLAY_DIMMED_CLASS);
      overlay.style.removeProperty(SCAN_CLIP_PATH_VAR);
      return;
    }

    const right = left + absWidth;
    const bottom = top + absHeight;
    const clipPath = `polygon(0% 0%, 0% 100%, ${left}px 100%, ${left}px ${top}px, ${right}px ${top}px, ${right}px ${bottom}px, ${left}px ${bottom}px, ${left}px 100%, 100% 100%, 100% 0%)`;

    overlay.classList.add(OVERLAY_DIMMED_CLASS);
    overlay.style.setProperty(SCAN_CLIP_PATH_VAR, clipPath);
  };

  const onPointerUp = async (event) => {
    if (!isSelecting) {
      return;
    }

    isSelecting = false;

    if (overlay.hasPointerCapture(event.pointerId)) {
      overlay.releasePointerCapture(event.pointerId);
    }

    const endX = event.clientX;
    const endY = event.clientY;
    const absWidth = Math.abs(endX - startX);
    const absHeight = Math.abs(endY - startY);

    if (absWidth < 10 || absHeight < 10) {
      selectionBox.classList.remove(OVERLAY_SELECTING_CLASS);
      overlay.classList.remove(OVERLAY_DIMMED_CLASS);
      overlay.style.removeProperty(SCAN_CLIP_PATH_VAR);
      return;
    }

    await onComplete({
      x: Math.min(startX, endX),
      y: Math.min(startY, endY),
      width: absWidth,
      height: absHeight,
    });
  };

  const onKeyDown = (event) => {
    if (event.key !== "Escape") {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    onCancel();
  };

  overlay.addEventListener("pointerdown", onPointerDown);
  overlay.addEventListener("pointermove", onPointerMove);
  overlay.addEventListener("pointerup", onPointerUp);
  overlay.addEventListener("pointercancel", onCancel);
  window.addEventListener("keydown", onKeyDown, true);

  overlayTeardown = () => {
    overlay.removeEventListener("pointerdown", onPointerDown);
    overlay.removeEventListener("pointermove", onPointerMove);
    overlay.removeEventListener("pointerup", onPointerUp);
    overlay.removeEventListener("pointercancel", onCancel);
    window.removeEventListener("keydown", onKeyDown, true);
    selectionBox.classList.remove(OVERLAY_SELECTING_CLASS);
    selectionBox.style.removeProperty(SCAN_SEL_LEFT_VAR);
    selectionBox.style.removeProperty(SCAN_SEL_TOP_VAR);
    selectionBox.style.removeProperty(SCAN_SEL_WIDTH_VAR);
    selectionBox.style.removeProperty(SCAN_SEL_HEIGHT_VAR);
    overlay.classList.remove(OVERLAY_DIMMED_CLASS);
    overlay.style.removeProperty(SCAN_CLIP_PATH_VAR);
  };
}

export { contentOverlayCreate, contentOverlayRemove, contentOverlayStart };
