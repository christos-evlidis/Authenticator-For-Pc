import { DATA_KEY_PENDING_OPERATIONS } from "@/js/const/const.data.js";

async function vaultStorageOperationsGet() {
  const stored = await chrome.storage.local.get([DATA_KEY_PENDING_OPERATIONS]);
  return Array.isArray(stored[DATA_KEY_PENDING_OPERATIONS]) ? stored[DATA_KEY_PENDING_OPERATIONS] : [];
}

async function vaultStorageOperationsAppend(operation) {
  const operations = await vaultStorageOperationsGet();
  await chrome.storage.local.set({ [DATA_KEY_PENDING_OPERATIONS]: [...operations, operation] });
}

async function vaultStorageOperationsRemove(operationIds) {
  const ids = new Set(operationIds);
  const operations = await vaultStorageOperationsGet();
  const remaining = operations.filter((operation) => !ids.has(operation.id));
  if (remaining.length) await chrome.storage.local.set({ [DATA_KEY_PENDING_OPERATIONS]: remaining });
  else await chrome.storage.local.remove([DATA_KEY_PENDING_OPERATIONS]);
}

async function vaultStorageOperationsClear() {
  await chrome.storage.local.remove([DATA_KEY_PENDING_OPERATIONS]);
}

export { vaultStorageOperationsAppend, vaultStorageOperationsClear, vaultStorageOperationsGet, vaultStorageOperationsRemove };
