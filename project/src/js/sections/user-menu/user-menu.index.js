import { appStateGet, appStateSet, appStateSubscribe } from "@/js/app/app.state.js";
import { USER_MENU_ACCOUNT_COPY_BTN_SELECTOR, USER_MENU_ACCOUNT_DOWNLOAD_BTN_SELECTOR, USER_MENU_ACCOUNT_FIELD_SIGNED_IN_SELECTOR, USER_MENU_ACCOUNT_FIELD_SIGNED_OUT_SELECTOR, USER_MENU_ACCOUNT_ACTION_FADE_MS, USER_MENU_ACCOUNT_ACTION_SUCCESS_CLASS, USER_MENU_ACCOUNT_ACTION_SUCCESS_HOLD_MS, USER_MENU_AUTH_BAR_SELECTOR, USER_MENU_AUTH_BTN_SELECTOR, USER_MENU_AUTH_SIGN_IN_CLASS, USER_MENU_AUTH_SIGN_UP_CLASS, USER_MENU_AUTH_TRACK_SELECTOR, USER_MENU_AUTH_VIEW_SIGN_IN, USER_MENU_AUTH_VIEW_SIGN_UP, USER_MENU_BACKDROP_SELECTOR, USER_MENU_CLOSE_BTN_SELECTOR, USER_MENU_HIDDEN_CLASS, USER_MENU_LOGOUT_BTN_SELECTOR, USER_MENU_OPEN_BTN_SELECTOR, USER_MENU_PANEL_OPEN_CLASS, USER_MENU_ROOT_SELECTOR, USER_MENU_SIGN_IN_FORM_SELECTOR, USER_MENU_SIGN_UP_BTN_SELECTOR, USER_MENU_SIGNED_IN_VIEW_SELECTOR, USER_MENU_SIGNED_OUT_VIEW_SELECTOR, USER_MENU_SIGN_IN_VIEW_SELECTOR, USER_MENU_SIGN_UP_VIEW_SELECTOR, USER_MENU_VIEW_ACTIVE_AUTH } from "@/js/const/const.user-menu.js";
import { manualMenuClose } from "@/js/sections/manual-menu/manual-menu.animations.js";
import { qrMenuClose } from "@/js/sections/qr-menu/qr-menu.animations.js";
import { userMenuAuthAnimation, userMenuClose, userMenuOpen } from "@/js/sections/user-menu/user-menu.animations.js";
import { accountActionSignIn, accountActionSignOut, accountActionSignUp, accountStorageGet } from "@/js/services/account/account.index.js";
import { errorOverlayShow } from "@/js/sections/overlays/overlays.index.js";

let userMenuAuthView = USER_MENU_AUTH_VIEW_SIGN_IN;

/** Initializes user menu section behavior. */
function userMenuInit() {
  const root = document.querySelector(USER_MENU_ROOT_SELECTOR);
  const backdrop = document.querySelector(USER_MENU_BACKDROP_SELECTOR);
  const closeButton = document.querySelector(USER_MENU_CLOSE_BTN_SELECTOR);
  const openButtons = document.querySelectorAll(USER_MENU_OPEN_BTN_SELECTOR);
  const authButtons = document.querySelectorAll(USER_MENU_AUTH_BTN_SELECTOR);
  const signedOutView = document.querySelector(USER_MENU_SIGNED_OUT_VIEW_SELECTOR);
  const signedInView = document.querySelector(USER_MENU_SIGNED_IN_VIEW_SELECTOR);
  const authBar = document.querySelector(USER_MENU_AUTH_BAR_SELECTOR);
  const authTrack = document.querySelector(USER_MENU_AUTH_TRACK_SELECTOR);
  const signInView = document.querySelector(USER_MENU_SIGN_IN_VIEW_SELECTOR);
  const signUpView = document.querySelector(USER_MENU_SIGN_UP_VIEW_SELECTOR);
  const signInForm = document.querySelector(USER_MENU_SIGN_IN_FORM_SELECTOR);
  const signInInput = document.querySelector(USER_MENU_ACCOUNT_FIELD_SIGNED_OUT_SELECTOR);
  const signUpButton = document.querySelector(USER_MENU_SIGN_UP_BTN_SELECTOR);
  const logoutButton = document.querySelector(USER_MENU_LOGOUT_BTN_SELECTOR);
  const copyButton = document.querySelector(USER_MENU_ACCOUNT_COPY_BTN_SELECTOR);
  const downloadButton = document.querySelector(USER_MENU_ACCOUNT_DOWNLOAD_BTN_SELECTOR);
  const accountInput = document.querySelector(USER_MENU_ACCOUNT_FIELD_SIGNED_IN_SELECTOR);
  const syncAuthView = ({ authState, authKey }) => {
    if (authState) {
      signedOutView?.classList.add(USER_MENU_HIDDEN_CLASS);
      signedInView?.classList.remove(USER_MENU_HIDDEN_CLASS);
      authBar?.classList.add(USER_MENU_HIDDEN_CLASS);
      if (accountInput) {
        accountInput.value = authKey ?? "";
      }
    } else {
      signedInView?.classList.add(USER_MENU_HIDDEN_CLASS);
      signedOutView?.classList.remove(USER_MENU_HIDDEN_CLASS);
      authBar?.classList.remove(USER_MENU_HIDDEN_CLASS);
      if (accountInput) {
        accountInput.value = "";
      }

      authTrack?.classList.toggle(USER_MENU_AUTH_SIGN_IN_CLASS, userMenuAuthView === USER_MENU_AUTH_VIEW_SIGN_IN);
      authTrack?.classList.toggle(USER_MENU_AUTH_SIGN_UP_CLASS, userMenuAuthView === USER_MENU_AUTH_VIEW_SIGN_UP);

      signInView?.classList.toggle(USER_MENU_HIDDEN_CLASS, userMenuAuthView !== USER_MENU_AUTH_VIEW_SIGN_IN);
      signUpView?.classList.toggle(USER_MENU_HIDDEN_CLASS, userMenuAuthView !== USER_MENU_AUTH_VIEW_SIGN_UP);

      authButtons.forEach((button) => {
        button.classList.toggle(USER_MENU_VIEW_ACTIVE_AUTH, button.dataset.view === userMenuAuthView);
      });
    }
  };

  syncAuthView(appStateGet());
  appStateSubscribe(syncAuthView);

  signInForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    await userMenuAuthAnimation(() => accountActionSignIn(signInInput?.value ?? ""), async () => {
      const signedInKey = await accountStorageGet();
      appStateSet({ authState: true, authKey: signedInKey });

      signedOutView?.classList.add(USER_MENU_HIDDEN_CLASS);
      signedInView?.classList.remove(USER_MENU_HIDDEN_CLASS);
      authBar?.classList.add(USER_MENU_HIDDEN_CLASS);
      if (accountInput) {
        accountInput.value = signedInKey ?? "";
      }
    });
  });

  signUpButton?.addEventListener("click", async () => {
    let signUpResult = null;
    await userMenuAuthAnimation(
      async () => {
        signUpResult = await accountActionSignUp();
        return signUpResult?.ok === true;
      },
      async () => {
        const signedUpKey = await accountStorageGet();
        appStateSet({ authState: true, authKey: signedUpKey });

        signedOutView?.classList.add(USER_MENU_HIDDEN_CLASS);
        signedInView?.classList.remove(USER_MENU_HIDDEN_CLASS);
        authBar?.classList.add(USER_MENU_HIDDEN_CLASS);
        if (accountInput) {
          accountInput.value = signedUpKey ?? "";
        }
      },
    );
    if (signUpResult?.authKey && !signUpResult.persisted) {
      const signInButton = [...authButtons].find((button) => button.dataset.view === USER_MENU_AUTH_VIEW_SIGN_IN);
      signInButton?.click();
      if (signInInput) signInInput.value = signUpResult.authKey;
      errorOverlayShow(`Account created but could not be saved. Copy this number: ${signUpResult.authKey}`, { durationMs: 10000 });
    }
  });

  logoutButton?.addEventListener("click", async () => {
    await userMenuAuthAnimation(() => accountActionSignOut(), async () => {
      appStateSet({ authState: false, authKey: null });

      signedInView?.classList.add(USER_MENU_HIDDEN_CLASS);
      signedOutView?.classList.remove(USER_MENU_HIDDEN_CLASS);
      authBar?.classList.remove(USER_MENU_HIDDEN_CLASS);

      authTrack?.classList.toggle(USER_MENU_AUTH_SIGN_IN_CLASS, userMenuAuthView === USER_MENU_AUTH_VIEW_SIGN_IN);
      authTrack?.classList.toggle(USER_MENU_AUTH_SIGN_UP_CLASS, userMenuAuthView === USER_MENU_AUTH_VIEW_SIGN_UP);

      signInView?.classList.toggle(USER_MENU_HIDDEN_CLASS, userMenuAuthView !== USER_MENU_AUTH_VIEW_SIGN_IN);
      signUpView?.classList.toggle(USER_MENU_HIDDEN_CLASS, userMenuAuthView !== USER_MENU_AUTH_VIEW_SIGN_UP);

      authButtons.forEach((button) => {
        button.classList.toggle(USER_MENU_VIEW_ACTIVE_AUTH, button.dataset.view === userMenuAuthView);
      });
    });
  });

  copyButton?.addEventListener("click", async () => {
    const accountNumber = accountInput?.value ?? "";
    if (!accountNumber) {
      return;
    }

    try {
      await navigator.clipboard.writeText(accountNumber);
    } catch {
      return;
    }

    if (copyButton.classList.contains(USER_MENU_ACCOUNT_ACTION_SUCCESS_CLASS)) {
      return;
    }

    copyButton.classList.add(USER_MENU_ACCOUNT_ACTION_SUCCESS_CLASS);
    await new Promise((resolve) => setTimeout(resolve, USER_MENU_ACCOUNT_ACTION_SUCCESS_HOLD_MS));
    copyButton.classList.remove(USER_MENU_ACCOUNT_ACTION_SUCCESS_CLASS);
    await new Promise((resolve) => setTimeout(resolve, USER_MENU_ACCOUNT_ACTION_FADE_MS));
  });

  downloadButton?.addEventListener("click", async () => {
    const accountNumber = accountInput?.value ?? "";
    if (!accountNumber) {
      return;
    }

    const blob = new Blob([accountNumber], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "pc-authenticator-account.txt";
    link.click();
    URL.revokeObjectURL(url);

    if (downloadButton.classList.contains(USER_MENU_ACCOUNT_ACTION_SUCCESS_CLASS)) {
      return;
    }

    downloadButton.classList.add(USER_MENU_ACCOUNT_ACTION_SUCCESS_CLASS);
    await new Promise((resolve) => setTimeout(resolve, USER_MENU_ACCOUNT_ACTION_SUCCESS_HOLD_MS));
    downloadButton.classList.remove(USER_MENU_ACCOUNT_ACTION_SUCCESS_CLASS);
    await new Promise((resolve) => setTimeout(resolve, USER_MENU_ACCOUNT_ACTION_FADE_MS));
  });

  authButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const view = button.dataset.view;
      if (view !== USER_MENU_AUTH_VIEW_SIGN_IN && view !== USER_MENU_AUTH_VIEW_SIGN_UP) {
        return;
      }

      userMenuAuthView = view;

      authTrack?.classList.toggle(USER_MENU_AUTH_SIGN_IN_CLASS, userMenuAuthView === USER_MENU_AUTH_VIEW_SIGN_IN);
      authTrack?.classList.toggle(USER_MENU_AUTH_SIGN_UP_CLASS, userMenuAuthView === USER_MENU_AUTH_VIEW_SIGN_UP);

      signInView?.classList.toggle(USER_MENU_HIDDEN_CLASS, userMenuAuthView !== USER_MENU_AUTH_VIEW_SIGN_IN);
      signUpView?.classList.toggle(USER_MENU_HIDDEN_CLASS, userMenuAuthView !== USER_MENU_AUTH_VIEW_SIGN_UP);

      authButtons.forEach((authButton) => {
        authButton.classList.toggle(USER_MENU_VIEW_ACTIVE_AUTH, authButton.dataset.view === userMenuAuthView);
      });
    });
  });

  openButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (root?.classList.contains(USER_MENU_PANEL_OPEN_CLASS)) {
        void userMenuClose();
        return;
      }

      void manualMenuClose();
      void qrMenuClose();
      void userMenuOpen();
    });
  });

  closeButton?.addEventListener("click", () => {
    void userMenuClose();
  });

  backdrop?.addEventListener("click", () => {
    void userMenuClose();
  });

  root?.addEventListener("click", (event) => {
    if (event.target !== root) {
      return;
    }

    void userMenuClose();
  });
}

export { userMenuInit };
export { userMenuAuthAnimation, userMenuClose, userMenuOpen } from "@/js/sections/user-menu/user-menu.animations.js";
