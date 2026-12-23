import { authInit } from "./auth/auth.index.js";
import { headerInit } from "./header/header.index.js";
import { overviewInit } from "./overview/overview.index.js";
import { systemInit } from "./system/system.index.js";
import { trafficInit } from "./traffic/traffic.index.js";
import { usersInit } from "./users/users.index.js";
import { vaultsInit } from "./vaults/vaults.index.js";

function sectionsInit() {
  authInit();
  headerInit();
  overviewInit();
  usersInit();
  vaultsInit();
  trafficInit();
  systemInit();
}

export { sectionsInit };
