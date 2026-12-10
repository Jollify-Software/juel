/**
 * The options of a `juel-select` that match a search: an option matches when its text holds the search, ignoring
 * case. A group matches whole when its own text does; otherwise it keeps the options of it that match, and is left
 * out when none do. Only the text is searched: other fields (the value, a `style-field`'s CSS) are not words she
 * reads. An empty search keeps everything. `data` is not changed.
 */
export function filterOptions<T extends Record<string, any>>(data: readonly T[], search: string, textField = 'text', childrenField = 'children'): T[] {
    const term = search.trim().toLowerCase();
    if (!term) return [...data];
    const has = (item: T) => String(item[textField] ?? '').toLowerCase().includes(term);
    const out: T[] = [];
    for (const item of data) {
        const children = item[childrenField];
        if (Array.isArray(children)) {
            if (has(item)) { out.push(item); continue; }
            const kept = filterOptions(children, term, textField, childrenField);
            if (kept.length) out.push({ ...item, [childrenField]: kept });
        } else if (has(item)) out.push(item);
    }
    return out;
}
