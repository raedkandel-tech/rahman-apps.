import { get, run } from "./db";
export function storeSetting(key: string, def = ""): string {
  return get<{ value: string }>("SELECT value FROM app_settings WHERE key = ?", key)?.value ?? def;
}
export function setStoreSetting(key: string, value: string) {
  run("INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, value);
}
