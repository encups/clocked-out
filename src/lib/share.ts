/** Native share sheet where there is one, clipboard everywhere else. */
export async function shareText(text: string, url?: string): Promise<"shared" | "copied" | "failed"> {
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share({ text, url }); return "shared"; }
    catch (e) { if ((e as Error).name === "AbortError") return "shared"; }
  }
  try { await navigator.clipboard.writeText(url ? `${text}\n${url}` : text); return "copied"; }
  catch { return "failed"; }
}
