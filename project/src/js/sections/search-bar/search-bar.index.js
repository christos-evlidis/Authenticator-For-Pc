import { appStateGet, appStateSubscribe } from "@/js/app/app.state.js";
import {
  SEARCH_HIDDEN_CLASS,
  SEARCH_INPUT_SELECTOR,
  SEARCH_ROOT_SELECTOR,
} from "@/js/const/const.search-bar.js";
import { codesFilter } from "@/js/sections/codes/codes.index.js";
import { searchBarFadeIn } from "@/js/sections/search-bar/search-bar.animations.js";
import { vaultStorageReadyGet } from "@/js/services/vault/storage/ready.js";
import { vaultRecordSanitizeList } from "@/js/services/vault/record/sanitize/list.js";

/** Updates search bar visibility based on auth state and whether accounts exist. */
async function searchBarRender(state = appStateGet()) {
  const searchBar = document.querySelector(SEARCH_ROOT_SELECTOR);
  const input = document.querySelector(SEARCH_INPUT_SELECTOR);

  if (!state.authState) {
    if (input) {
      input.value = "";
    }
    searchBar?.classList.add(SEARCH_HIDDEN_CLASS);
    return;
  }

  const accounts = vaultRecordSanitizeList(await vaultStorageReadyGet());
  if (accounts.length > 0) {
    void searchBarFadeIn();
  } else {
    searchBar?.classList.add(SEARCH_HIDDEN_CLASS);
  }
}


/** Initializes search bar and subscribes to state changes. */
function searchBarInit() {
  const input = document.querySelector(SEARCH_INPUT_SELECTOR);
  if (input && input.dataset.searchBound !== "true") {
    input.dataset.searchBound = "true";
    const handleInput = () => {
      codesFilter(input.value);
    };
    input.addEventListener("input", handleInput);
    input.addEventListener("search", handleInput);
  }

  searchBarRender();
  appStateSubscribe(searchBarRender);
}

export { searchBarInit, searchBarRender };
export { searchBarCollapse, searchBarExpand, searchBarFadeIn, searchBarFadeOut } from "@/js/sections/search-bar/search-bar.animations.js";

