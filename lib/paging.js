// חלוקה לעמודים: עד 15 שורות בכל עמוד, בלי גלילה אינסופית
export const PAGE_SIZE = 15;

export function paginate(list, raw, size = PAGE_SIZE) {
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, parseInt(raw, 10) || 1));
  return { items: list.slice((page - 1) * size, page * size), page, pages, total, size };
}
