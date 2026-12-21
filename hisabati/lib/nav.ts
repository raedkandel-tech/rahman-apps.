// redirect() for the phone version: adds a unique marker to the address so the page
// always re-reads the data after a change, even when the address is otherwise the same.
import { redirect as nextRedirect, RedirectType } from "next/navigation";
export { notFound } from "next/navigation";

export function redirect(url: string): never {
  const sep = url.includes("?") ? "&" : "?";
  return nextRedirect(`${url}${sep}_t=${Date.now().toString(36)}`, RedirectType.replace);
}
