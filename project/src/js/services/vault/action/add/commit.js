import { vaultActionCommit } from "@/js/services/vault/action/commit.js";

export async function vaultActionAddCommit(account, authNumber) {
  const saved = await vaultActionCommit((accounts) => [account, ...accounts], authNumber);
  return saved ? account : null;
}
