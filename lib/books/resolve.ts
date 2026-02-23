import { READING_LIST } from "./reading-list";
import { BookMetadata, ReadingStatus, ResolvedBook } from "./types";

function extractPublishYear(publishDate: unknown): string | null {
  if (typeof publishDate !== "string") {
    return null;
  }

  const match = publishDate.match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  return match?.[0] ?? null;
}

async function resolveAuthors(authorRefs: unknown): Promise<string[]> {
  if (!Array.isArray(authorRefs)) {
    return [];
  }

  const names = await Promise.all(
    authorRefs.slice(0, 5).map(async (authorRef) => {
      const key =
        typeof authorRef === "object" && authorRef !== null
          ? (authorRef as { key?: string; author?: { key?: string } }).key ??
            (authorRef as { key?: string; author?: { key?: string } }).author
              ?.key
          : undefined;

      if (!key) {
        return null;
      }

      try {
        const authorResponse = await fetch(
          `https://openlibrary.org${key}.json`,
        );
        if (!authorResponse.ok) {
          return null;
        }

        const authorJson = (await authorResponse.json()) as { name?: string };
        return authorJson.name ?? null;
      } catch {
        return null;
      }
    }),
  );

  return names.filter((name): name is string => Boolean(name));
}

export async function resolveBookMetadata(
  isbn13: string,
): Promise<BookMetadata> {
  try {
    const response = await fetch(
      `https://openlibrary.org/isbn/${isbn13}.json`,
    );

    if (!response.ok) {
      return {
        isbn13,
        title: null,
        authors: [],
        publishYear: null,
        coverUrl: `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg`,
        openLibraryUrl: null,
      };
    }

    const json = (await response.json()) as {
      key?: string;
      title?: string;
      publish_date?: string;
      authors?: unknown;
    };

    const authors = await resolveAuthors(json.authors);
    const publishYear = extractPublishYear(json.publish_date);

    return {
      isbn13,
      title: json.title ?? null,
      authors,
      publishYear,
      coverUrl: `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg`,
      openLibraryUrl: json.key ? `https://openlibrary.org${json.key}` : null,
    };
  } catch {
    return {
      isbn13,
      title: null,
      authors: [],
      publishYear: null,
      coverUrl: `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg`,
      openLibraryUrl: null,
    };
  }
}

export async function resolveSingleBook(
  isbn13: string,
): Promise<ResolvedBook> {
  const metadata = await resolveBookMetadata(isbn13);

  return {
    ...metadata,
    status: "want-to-read" satisfies ReadingStatus,
    startDate: null,
    finishDate: null,
  };
}

export async function resolveAllBooks(): Promise<ResolvedBook[]> {
  return Promise.all(
    READING_LIST.map(async (entry) => {
      const metadata = await resolveBookMetadata(entry.isbn13);
      return { ...entry, ...metadata };
    }),
  );
}
