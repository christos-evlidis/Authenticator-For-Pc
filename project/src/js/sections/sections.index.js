import { bodyInit } from "@/js/sections/body/body.index.js";
import { codesInit } from "@/js/sections/codes/codes.index.js";
import { headerInit } from "@/js/sections/header/header.index.js";
import { searchBarInit } from "@/js/sections/search-bar/search-bar.index.js";
import { manualMenuInit } from "@/js/sections/manual-menu/manual-menu.index.js";
import { overlaysInit } from "@/js/sections/overlays/overlays.index.js";
import { qrMenuInit } from "@/js/sections/qr-menu/qr-menu.index.js";
import { userMenuInit } from "@/js/sections/user-menu/user-menu.index.js";

/** Initializes all sections from current app state. */
function sectionsInit() {
  headerInit();
  bodyInit();
  codesInit();
  searchBarInit();
  userMenuInit();
  manualMenuInit();
  qrMenuInit();
  overlaysInit();
}

export { sectionsInit };
