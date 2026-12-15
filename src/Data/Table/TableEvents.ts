export enum TableEvents {
    CellClicked = "cell-clicked",
    RowSelected = "row-selected",
    // "The user chose this row" — independent of which cell they hit, and
    // fired by Enter/Space as well as by a click, so a consumer that navigates
    // on a row (rather than reacting to a particular column) works for
    // keyboard users too. cell-clicked stays mouse-only by nature.
    RowActivated = "row-activated",
    // The sort changed from a header click: { field, direction }, both null
    // when the table went back to unsorted.
    SortChanged = "sort-changed",
    // An editable table's grid changed (a cell typed, a row or column added
    // or removed, cells pasted): { value: string[][] }, a new grid each time.
    ValueChanged = "value-changed",
    // An editable table's picture cell was chosen (a click, Enter or Space): { row, column, value },
    // `row` a grid row (1 is the first body row). The page opens its own picture picker and answers
    // with setCellValue(row, column, path); cancelling changes nothing.
    PictureRequested = "picture-requested"
}
