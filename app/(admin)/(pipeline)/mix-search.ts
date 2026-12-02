export function matchesMixStyle(style: { name: string; slug: string }, query: string) {
  const search = query.trim().toLowerCase();
  return style.name.toLowerCase().includes(search) || style.slug.toLowerCase().includes(search);
}
