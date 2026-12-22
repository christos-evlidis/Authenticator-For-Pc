import {
  QR_MENU_BACKDROP_SELECTOR,
  QR_MENU_CLOSE_BTN_SELECTOR,
  QR_MENU_OPEN_BTN_SELECTOR,
  QR_MENU_PANEL_OPEN_CLASS,
  QR_MENU_ROOT_SELECTOR,
} from "@/js/const/const.qr-menu.js";
import { manualMenuClose } from "@/js/sections/manual-menu/manual-menu.animations.js";
import { qrMenuClose, qrMenuOpen } from "@/js/sections/qr-menu/qr-menu.animations.js";
import { userMenuClose } from "@/js/sections/user-menu/user-menu.animations.js";
import { errorOverlayShow } from "@/js/sections/overlays/overlays.index.js";
import { scanActionCancel, scanActionStart } from "@/js/services/scan/action.js";
import { MESSAGES, UNSUPPORTED_PAGE_ERROR } from "@/js/const/const.scan.js";

/** Initializes QR menu section behavior. */
function qrMenuInit() {
  const root = document.querySelector(QR_MENU_ROOT_SELECTOR);
  const backdrop = document.querySelector(QR_MENU_BACKDROP_SELECTOR);
  const closeButton = document.querySelector(QR_MENU_CLOSE_BTN_SELECTOR);
  const openButtons = document.querySelectorAll(QR_MENU_OPEN_BTN_SELECTOR);

  chrome.runtime?.onMessage?.addListener((message) => {
    if (message?.action === MESSAGES.CANCELLED_EVENT) {
      void qrMenuClose();
    }
  });

  openButtons.forEach((button) => {
    button.addEventListener("click", async () => {
      if (root?.classList.contains(QR_MENU_PANEL_OPEN_CLASS)) {
        await scanActionCancel().catch(() => {});
        void qrMenuClose();
        return;
      }

      void userMenuClose();
      void manualMenuClose();
      await qrMenuOpen();

      try {
        const response = await scanActionStart();
        if (!response?.success) {
          console.warn("[qr-menu] scanActionStart returned unsuccessful:", response?.error);
          await qrMenuClose();
          errorOverlayShow(response?.error || UNSUPPORTED_PAGE_ERROR);
        }
      } catch (error) {
        console.warn("[qr-menu] scanActionStart failed:", error);
        await qrMenuClose();
        errorOverlayShow(error instanceof Error ? error.message : UNSUPPORTED_PAGE_ERROR);
      }
    });
  });

  closeButton?.addEventListener("click", () => {
    void scanActionCancel().catch(() => {});
    void qrMenuClose();
  });

  backdrop?.addEventListener("click", () => {
    void scanActionCancel().catch(() => {});
    void qrMenuClose();
  });

  root?.addEventListener("click", (event) => {
    if (event.target !== root) {
      return;
    }

    void scanActionCancel().catch(() => {});
    void qrMenuClose();
  });
}

export { qrMenuInit };
export { qrMenuClose, qrMenuOpen, qrMenuMountOpen } from "@/js/sections/qr-menu/qr-menu.animations.js";

