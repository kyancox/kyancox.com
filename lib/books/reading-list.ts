import { ReadingListEntry } from "./types";

// Keep this list as the single local source of truth for your books.
export const READING_LIST: ReadingListEntry[] = [
  {
    isbn13: "9780132350884",
    status: "finished",
    startDate: "2025-01-02",
    finishDate: "2025-01-29",
  },
  {
    isbn13: "9781491950296",
    status: "reading",
    startDate: "2026-01-11",
    finishDate: null,
  },
  {
    isbn13: "9780062315007",
    status: "want-to-read",
    startDate: null,
    finishDate: null,
  },
];
