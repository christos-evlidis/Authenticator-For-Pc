import {
  COPY_OVERLAY_DEFAULT_MESSAGE,
  COPY_OVERLAY_HOLD_MS,
  COPY_OVERLAY_MESSAGE_SELECTOR,
  COPY_OVERLAY_ROOT_SELECTOR,
  ERROR_OVERLAY_HOLD_MS,
  ERROR_OVERLAY_MESSAGE_SELECTOR,
  ERROR_OVERLAY_OFFLINE_MESSAGE,
  ERROR_OVERLAY_ROOT_SELECTOR,
  OVERLAY_BLOCKING_CLASS,
  OVERLAY_OPEN_CLASS,
} from "@/js/const/const.overlays.js";

let copyOverlayTimer = null;
let errorOverlayTimer = null;
let errorOverlayIsBlocking = false;

/** Shows the "Successfully Copied" overlay and auto-dismisses it. */
function copyOverlayShow(message = COPY_OVERLAY_DEFAULT_MESSAGE) {
  const root = document.querySelector(COPY_OVERLAY_ROOT_SELECTOR);
  if (!root) {
    return;
  }

  const messageEl = root.querySelector(COPY_OVERLAY_MESSAGE_SELECTOR);
  if (messageEl) {
    messageEl.textContent = message;
  }

  clearTimeout(copyOverlayTimer);
  root.setAttribute("aria-hidden", "false");
  root.classList.add(OVERLAY_OPEN_CLASS);

  copyOverlayTimer = setTimeout(() => {
    copyOverlayHide();
  }, COPY_OVERLAY_HOLD_MS);
}

/** Hides the copy overlay. */
function copyOverlayHide() {
  const root = document.querySelector(COPY_OVERLAY_ROOT_SELECTOR);
  if (!root) {
    return;
  }

  clearTimeout(copyOverlayTimer);
  copyOverlayTimer = null;
  root.classList.remove(OVERLAY_OPEN_CLASS);
  root.setAttribute("aria-hidden", "true");
}

/**
 * Shows the error overlay with the given message.
 * When `blocking: true` is passed (e.g. for offline state), it stays open until `errorOverlayHide()` is called.
 */
function errorOverlayShow(message = ERROR_OVERLAY_OFFLINE_MESSAGE, options = {}) {
  const root = document.querySelector(ERROR_OVERLAY_ROOT_SELECTOR);
  if (!root) {
    return;
  }

  const blocking = Boolean(options.blocking);
  errorOverlayIsBlocking = blocking;

  const messageEl = root.querySelector(ERROR_OVERLAY_MESSAGE_SELECTOR);
  if (messageEl) {
    messageEl.textContent = message;
  }

  clearTimeout(errorOverlayTimer);
  errorOverlayTimer = null;

  root.setAttribute("aria-hidden", "false");
  root.classList.toggle(OVERLAY_BLOCKING_CLASS, blocking);
  root.classList.add(OVERLAY_OPEN_CLASS);

  if (!blocking) {
    errorOverlayTimer = setTimeout(() => {
      errorOverlayHide();
    }, options.durationMs ?? ERROR_OVERLAY_HOLD_MS);
  }
}

/** Hides the error overlay. */
function errorOverlayHide() {
  const root = document.querySelector(ERROR_OVERLAY_ROOT_SELECTOR);
  if (!root) {
    return;
  }

  clearTimeout(errorOverlayTimer);
  errorOverlayTimer = null;
  errorOverlayIsBlocking = false;
  root.classList.remove(OVERLAY_OPEN_CLASS, OVERLAY_BLOCKING_CLASS);
  root.setAttribute("aria-hidden", "true");
}

/** Initializes click-to-dismiss behavior for non-blocking overlays. */
function overlaysInit() {
  const copyRoot = document.querySelector(COPY_OVERLAY_ROOT_SELECTOR);
  const errorRoot = document.querySelector(ERROR_OVERLAY_ROOT_SELECTOR);

  copyRoot?.addEventListener("click", () => {
    copyOverlayHide();
  });

  errorRoot?.addEventListener("click", () => {
    if (!errorOverlayIsBlocking) {
      errorOverlayHide();
    }
  });
}

export {
  copyOverlayHide,
  copyOverlayShow,
  errorOverlayHide,
  errorOverlayShow,
  overlaysInit,
};
