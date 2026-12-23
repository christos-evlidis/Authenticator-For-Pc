import { authInit } from "./auth/auth.index.js";
import { headerInit } from "./header/header.index.js";
import { overviewInit } from "./overview/overview.index.js";
import { trafficInit } from "./traffic/traffic.index.js";

function sectionsInit() {
  authInit();
  headerInit();
  overviewInit();
  trafficInit();
}

export { sectionsInit };
