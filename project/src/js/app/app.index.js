import { connectionStateUnavailable } from "@/js/services/connection/state.js";
import { connectionActionProbe, connectionActionWatch } from "@/js/services/connection/action.js";
import "@fortawesome/fontawesome-free/css/fontawesome.min.css";
import "@fortawesome/fontawesome-free/css/solid.min.css";
import { accountApiVerify } from "@/js/services/account/api.js";
import { accountStorageClear, accountStorageGet } from "@/js/services/account/storage.js";
import { appStateGet, appStateSet } from "@/js/app/app.state.js";
import {
  ERROR_OVERLAY_DUPLICATE_ACCOUNT_MESSAGE,
  ERROR_OVERLAY_INVALID_QR_MESSAGE,
} from "@/js/const/const.overlays.js";
import { sectionsInit } from "@/js/sections/sections.index.js";
import { errorOverlayShow } from "@/js/sections/overlays/overlays.index.js";
import { scanActionPendingClear, scanActionPendingGet } from "@/js/services/scan/action.js";
import { vaultActionAddQr, vaultActionPurge, vaultActionSync } from "@/js/services/vault/action.js";

import { qrMenuClose, qrMenuMountOpen } from "@/js/sections/qr-menu/qr-menu.index.js";
import { codesActionAdd, codesRender } from "@/js/sections/codes/codes.index.js";

/** Bootstraps the application: restores auth, applies shell state, and initializes sections. */
async function appInit() {
  const authKey = await accountStorageGet();
  connectionActionWatch(async (verified, currentKey) => {
    if (verified === false) {
      await accountStorageClear();
      await vaultActionPurge();
      appStateSet({ authState: false, authKey: null });
    } else if (currentKey) {
      const accounts = await vaultActionSync();
      await codesRender(appStateGet(), accounts);
    }
  });

  if (!authKey) {
    appStateSet({ authState: false, authKey: null });
    await connectionActionProbe();
  } else {
    const verifyAuth = await accountApiVerify(authKey);

    if (verifyAuth === true) {
      appStateSet({ authState: true, authKey });
    } else if (verifyAuth === false) {
      await accountStorageClear();
      await vaultActionPurge();
      appStateSet({ authState: false, authKey: null });
    } else if (verifyAuth === null) {
      appStateSet({ authState: true, authKey });
    }
  }

  // Check if there is a pending QR scan from the background
  let pendingScan = null;
  try {
    pendingScan = await scanActionPendingGet();
    if (pendingScan) {
      await scanActionPendingClear();
    }
  } catch (error) {
    console.warn("[appInit] Error reading pending QR scan:", error);
  }

  const isAuthenticated = appStateGet().authState === true;

  // If returning from a QR scan while authenticated, immediately show the QR menu in its open state
  if (isAuthenticated && pendingScan && pendingScan.status === "ready" && pendingScan.uri) {
    qrMenuMountOpen();
  }

  // Initialize all DOM sections and render current accounts
  sectionsInit();

  if (isAuthenticated && pendingScan && pendingScan.status === "ready" && pendingScan.uri) {
    // Keep the QR overlay visible for a moment so the user sees it already open
    await new Promise((resolve) => setTimeout(resolve, 600));

    // Smoothly close the QR overlay (panel slides out, backdrop unblurs)
    await qrMenuClose();

    // Brief settle pause after overlay is completely closed
    await new Promise((resolve) => setTimeout(resolve, 150));

    // Save the scanned account to the vault and smoothly slide the card in!
    const added = await vaultActionAddQr(pendingScan.uri);
    if (added?.duplicate) {
      errorOverlayShow(ERROR_OVERLAY_DUPLICATE_ACCOUNT_MESSAGE);
    } else if (added) {
      await codesActionAdd(added);
    } else if (!connectionStateUnavailable()) {
      errorOverlayShow(ERROR_OVERLAY_INVALID_QR_MESSAGE);
    }
  } else if (pendingScan && pendingScan.status === "error") {
    console.warn("[qr-scan] Scan error:", pendingScan.message);
    if (!connectionStateUnavailable()) {
      errorOverlayShow(pendingScan.message || ERROR_OVERLAY_INVALID_QR_MESSAGE);
    }
  }
}

void appInit();
