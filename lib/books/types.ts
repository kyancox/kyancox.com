export type ReadingStatus = "want-to-read" | "reading" | "finished";

export interface ReadingListEntry {
  isbn13: string;
  status: ReadingStatus;
  startDate: string | null;
  finishDate: string | null;
}

export interface BookMetadata {
  isbn13: string;
  title: string | null;
  authors: string[];
  publishYear: string | null;
  coverUrl: string | null;
  openLibraryUrl: string | null;
}

export interface ResolvedBook extends ReadingListEntry, BookMetadata {}
