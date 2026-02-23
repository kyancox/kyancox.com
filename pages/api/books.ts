import type { NextApiRequest, NextApiResponse } from "next";
import { ResolvedBook } from "@/lib/books/types";
import { resolveSingleBook } from "@/lib/books/resolve";

type BooksApiSuccess = { book: ResolvedBook };
type BooksApiError = { error: string };

const ISBN13_REGEX = /^\d{13}$/;

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<BooksApiSuccess | BooksApiError>,
) {
  const isbnQuery = req.query.isbn;
  const isbn = Array.isArray(isbnQuery) ? isbnQuery[0] : isbnQuery;

  if (!isbn || !ISBN13_REGEX.test(isbn)) {
    return res
      .status(400)
      .json({ error: "Invalid ISBN. Please provide an ISBN-13." });
  }

  const book = await resolveSingleBook(isbn);
  res.setHeader(
    "Cache-Control",
    "public, s-maxage=3600, stale-while-revalidate=86400",
  );
  return res.status(200).json({ book });
}
