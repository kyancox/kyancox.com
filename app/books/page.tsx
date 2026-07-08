import { resolveAllBooks } from "@/lib/books/resolve";
import BooksShowcase from "@/components/books/BooksShowcase";

export default async function BooksPage() {
  const books = await resolveAllBooks();

  return <BooksShowcase books={books} />;
}
