import { vaultRecordSanitizeText } from "@/js/services/vault/record/sanitize/text.js";

function operationId() {
  if (typeof crypto?.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function vaultOperationCreate(type, accountId, value = null) {
  return { id: operationId(), type, accountId: String(accountId), value };
}

function vaultOperationApply(accounts, operation) {
  const current = Array.isArray(accounts) ? accounts.map((account) => ({ ...account })) : [];
  if (!operation || typeof operation !== "object") {
    return current;
  }
  const targetId = String(operation.accountId);
  const index = current.findIndex((account) => String(account.id) === targetId);
  if (operation.type === "add") {
    return index < 0 && operation.value ? [{ ...operation.value }, ...current] : current;
  }
  if (operation.type === "delete") {
    return current.filter((account) => String(account.id) !== targetId);
  }
  if (operation.type === "update" && index >= 0) {
    const patch = operation.value ?? {};
    for (const field of ["name", "email", "username"]) {
      if (patch[field] !== undefined) {
        current[index][field] = vaultRecordSanitizeText(patch[field]);
      }
    }
  }
  if (operation.type === "increment" && index >= 0) {
    const currentCounter = Math.max(0, Number(current[index].counter) || 0);
    if (
      operation.value &&
      typeof operation.value === "object" &&
      Number.isFinite(Number(operation.value.minCounter))
    ) {
      current[index].counter = Math.max(currentCounter, Math.floor(Number(operation.value.minCounter)));
    } else {
      const amount = Number(operation.value) || 1;
      current[index].counter = currentCounter + amount;
    }
  }
  if (operation.type === "upsert" && operation.value) {
    if (index >= 0) current[index] = { ...operation.value };
    else current.push({ ...operation.value });
  }
  return current;
}

function vaultOperationsApply(accounts, operations) {
  return (Array.isArray(operations) ? operations : []).reduce(vaultOperationApply, accounts);
}

export { vaultOperationApply, vaultOperationCreate, vaultOperationsApply };
