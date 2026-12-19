const OPENROUTER_KEY_STORAGE = "socialpulse_openrouter_api_key";

export function getStoredOpenRouterKey(): string {
  try {
    const fromSession = sessionStorage.getItem(OPENROUTER_KEY_STORAGE);
    if (fromSession && fromSession.trim()) return fromSession.trim();
  } catch {
    // ignore storage access issues
  }
  try {
    const fromLocal = localStorage.getItem(OPENROUTER_KEY_STORAGE);
    if (fromLocal && fromLocal.trim()) return fromLocal.trim();
  } catch {
    // ignore storage access issues
  }
  return "";
}

export function isOpenRouterKeyRemembered(): boolean {
  try {
    return Boolean((localStorage.getItem(OPENROUTER_KEY_STORAGE) || "").trim());
  } catch {
    return false;
  }
}

export function saveOpenRouterKey(rawKey: string, rememberOnDevice: boolean): void {
  const cleaned = rawKey.trim();
  if (!cleaned) {
    clearOpenRouterKey();
    return;
  }
  try {
    if (rememberOnDevice) {
      localStorage.setItem(OPENROUTER_KEY_STORAGE, cleaned);
      sessionStorage.removeItem(OPENROUTER_KEY_STORAGE);
    } else {
      sessionStorage.setItem(OPENROUTER_KEY_STORAGE, cleaned);
      localStorage.removeItem(OPENROUTER_KEY_STORAGE);
    }
  } catch {
    // ignore storage quota/privacy errors
  }
}

export function clearOpenRouterKey(): void {
  try {
    sessionStorage.removeItem(OPENROUTER_KEY_STORAGE);
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(OPENROUTER_KEY_STORAGE);
  } catch {
    // ignore
  }
}
