import type { NextApiRequest, NextApiResponse } from "next";
import { READING_LIST } from "@/lib/books/reading-list";
import { BookMetadata, ReadingStatus, ResolvedBook } from "@/lib/books/types";

type BooksApiSuccess =
  | { books: ResolvedBook[] }
  | {
      book: ResolvedBook;
    };

type BooksApiError = {
  error: string;
};

const ISBN13_REGEX = /^\d{13}$/;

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
        const authorResponse = await fetch(`https://openlibrary.org${key}.json`);
        if (!authorResponse.ok) {
          return null;
        }

        const authorJson = (await authorResponse.json()) as { name?: string };
        return authorJson.name ?? null;
      } catch {
        return null;
      }
    })
  );

  return names.filter((name): name is string => Boolean(name));
}

async function resolveBookMetadata(isbn13: string): Promise<BookMetadata> {
  try {
    const response = await fetch(`https://openlibrary.org/isbn/${isbn13}.json`);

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

async function resolveSingleBook(isbn13: string): Promise<ResolvedBook> {
  const metadata = await resolveBookMetadata(isbn13);

  return {
    ...metadata,
    status: "want-to-read" satisfies ReadingStatus,
    startDate: null,
    finishDate: null,
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<BooksApiSuccess | BooksApiError>
) {
  const isbnQuery = req.query.isbn;
  const isbn = Array.isArray(isbnQuery) ? isbnQuery[0] : isbnQuery;

  if (isbn) {
    if (!ISBN13_REGEX.test(isbn)) {
      return res
        .status(400)
        .json({ error: "Invalid ISBN. Please provide an ISBN-13." });
    }

    const book = await resolveSingleBook(isbn);
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    return res.status(200).json({ book });
  }

  const books = await Promise.all(
    READING_LIST.map(async (entry) => {
      const metadata = await resolveBookMetadata(entry.isbn13);
      return {
        ...entry,
        ...metadata,
      };
    })
  );

  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  return res.status(200).json({ books });
}
