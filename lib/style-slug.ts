export function suggestStyleSlug(name: string, reservedSlugs: readonly string[]) {
  if (!name.trim()) return "";
  const base = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replaceAll("&", " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "style";
  const reserved = new Set(reservedSlugs);
  for (let number = 1; ; number++) {
    const suffix = number === 1 ? "" : `-${number}`;
    const candidate = base.slice(0, 80 - suffix.length).replace(/-+$/, "") + suffix;
    if (!reserved.has(candidate)) return candidate;
  }
}
