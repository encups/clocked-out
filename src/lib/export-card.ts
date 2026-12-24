/** Renders the on-screen badge SVG to a 960×1440 PNG with its fonts embedded. */
const FONTS = [["Anton", 400, "anton"], ["Barlow Condensed", 700, "barlow-condensed-700"]] as const;

async function dataUrl(path: string): Promise<string> {
  const blob = await (await fetch(path)).blob();
  return new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
}

export async function cardToPng(svg: SVGSVGElement): Promise<Blob> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.removeAttribute("class");
  copy.setAttribute("width", "960"); copy.setAttribute("height", "1440");
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = (await Promise.all(FONTS.map(async ([f, w, file]) =>
    `@font-face{font-family:"${f}";font-weight:${w};src:url(${await dataUrl(`/fonts/${file}.woff2`)}) format("woff2")}`))).join("");
  copy.prepend(style);
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 960; canvas.height = 1440;
  const ctx = canvas.getContext("2d")!;
  // Safari can paint an SVG once before its embedded fonts are ready.
  ctx.drawImage(img, 0, 0); await new Promise((r) => setTimeout(r, 60));
  ctx.clearRect(0, 0, 960, 1440); ctx.drawImage(img, 0, 0);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("export failed"))), "image/png"));
}
