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

/**
 * The option Enter in the search box chooses: the one whose text is the search (ignoring case), else the first that
 * starts with the search as a whole word ("Garamond" is "Garamond (this computer only)" before "Cormorant Garamond"),
 * else the first option that matches, in the order shown (a group's options in turn). Undefined when nothing matches or the search is empty.
 * Nadia's review (jollify, 2026-12-11): typing a font's name and pressing Enter chose nothing.
 */
export function chosenBySearch<T extends Record<string, any>>(data: readonly T[], search: string, textField = 'text', childrenField = 'children'): T | undefined {
    const term = search.trim().toLowerCase();
    if (!term) return undefined;
    const options: T[] = [];
    const walk = (items: readonly T[]) => {
        for (const item of items) {
            const children = item[childrenField];
            if (Array.isArray(children)) walk(children);
            else options.push(item);
        }
    };
    walk(filterOptions(data, term, textField, childrenField));
    const words = (o: T) => String(o[textField] ?? '').trim().toLowerCase();
    return options.find(o => words(o) === term)
        ?? options.find(o => words(o).startsWith(term) && !/^[\p{L}\p{N}]/u.test(words(o).slice(term.length)))
        ?? options[0];
}

/**
 * The options as a searchable list shows them, in order, a group's options in turn, with the group each is in
 * (undefined at the top level). Only options: a group is a heading, not a choice.
 */
export function flatOptions<T extends Record<string, any>>(data: readonly T[], childrenField = 'children'): Array<{ item: T; group: T | undefined }> {
    const out: Array<{ item: T; group: T | undefined }> = [];
    const walk = (items: readonly T[], group: T | undefined) => {
        for (const item of items ?? []) {
            const children = item?.[childrenField];
            if (Array.isArray(children)) walk(children, item);
            else if (item) out.push({ item, group });
        }
    };
    walk(data, undefined);
    return out;
}

/** The option whose value is `value` (compared as JSON, as the list compares them), or undefined. */
export function optionOfValue<T extends Record<string, any>>(data: readonly T[], value: unknown, valueField = 'value', childrenField = 'children'): T | undefined {
    if (value === null || value === undefined) return undefined;
    const want = JSON.stringify(value);
    return flatOptions(data, childrenField).find(o => JSON.stringify(o.item[valueField]) === want)?.item;
}

/**
 * Where the highlight goes in a list of `count` choices when a key is pressed: Down and Up move one, stopping at the
 * ends (no wrap, so holding a key doesn't jump back to the top); Home and End go to the ends; PageDown and PageUp move
 * ten. From nothing highlighted (-1), Down starts at the first and Up at the last. Undefined: not a moving key.
 */
export function nextActive(active: number, count: number, key: string): number | undefined {
    if (count <= 0) return key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End' || key === 'PageDown' || key === 'PageUp' ? -1 : undefined;
    const last = count - 1;
    switch (key) {
        case 'ArrowDown': return active < 0 ? 0 : Math.min(active + 1, last);
        case 'ArrowUp': return active < 0 ? last : Math.max(active - 1, 0);
        case 'Home': return 0;
        case 'End': return last;
        case 'PageDown': return active < 0 ? Math.min(9, last) : Math.min(active + 10, last);
        case 'PageUp': return active < 0 ? 0 : Math.max(active - 10, 0);
        default: return undefined;
    }
}
