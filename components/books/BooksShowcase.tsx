"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Modal, ModalContent } from "@/components/ui/animated-modal";
import { ReadingStatus, ResolvedBook } from "@/lib/books/types";

const BookShelfScene = dynamic(
  () => import("@/components/books/BookShelfScene"),
  { ssr: false },
);

type BooksResponse = { books: ResolvedBook[] };
type SingleBookResponse = { book: ResolvedBook };

const STATUS_LABELS: Record<ReadingStatus, string> = {
  "want-to-read": "Want To Read",
  reading: "Reading",
  finished: "Finished",
};

const STATUS_STYLES: Record<ReadingStatus, string> = {
  "want-to-read": "bg-blue-300/20 text-blue-200",
  reading: "bg-blue-400/20 text-blue-100",
  finished: "bg-blue-600/20 text-blue-50",
};

function formatDate(value: string | null): string {
  if (!value) return "Not set";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString();
}

export default function BooksShowcase() {
  const [books, setBooks] = useState<ResolvedBook[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  const [hoveredBook, setHoveredBook] = useState<ResolvedBook | null>(null);
  const mousePosRef = useRef({ x: 0, y: 0 });
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const [activeBookIsbn, setActiveBookIsbn] = useState<string | null>(null);
  const [flyingBookIsbn, setFlyingBookIsbn] = useState<string | null>(null);
  const [selectedBook, setSelectedBook] = useState<ResolvedBook | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [demoIsbn, setDemoIsbn] = useState("");
  const [demoStartDate, setDemoStartDate] = useState("");
  const [demoFinishDate, setDemoFinishDate] = useState("");
  const [demoStatus, setDemoStatus] = useState<ReadingStatus>("want-to-read");
  const [demoError, setDemoError] = useState<string | null>(null);
  const [isSubmittingDemo, setIsSubmittingDemo] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/books", { cache: "no-store" });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as BooksResponse;
        if (!cancelled) setBooks(data.books ?? []);
      } catch {
        if (!cancelled) setError("Could not load your reading list.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const summary = useMemo(() => {
    const s = { "want-to-read": 0, reading: 0, finished: 0 } as Record<
      ReadingStatus,
      number
    >;
    for (const b of books) s[b.status] += 1;
    return s;
  }, [books]);

  const handleBookClick = (book: ResolvedBook) => {
    if (flyingBookIsbn !== null) return;

    if (isMobile) {
      setSelectedBook(book);
      setIsModalOpen(true);
      return;
    }

    setActiveBookIsbn(book.isbn13);
    setFlyingBookIsbn(book.isbn13);
    setSelectedBook(book);
  };

  const handleAnimationComplete = () => {
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setActiveBookIsbn(null);
  };

  const handleCloseAnimationComplete = () => {
    setFlyingBookIsbn(null);
  };

  const onSubmitDemo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDemoError(null);
    if (!/^\d{13}$/.test(demoIsbn)) {
      setDemoError("Use a valid 13-digit ISBN.");
      return;
    }
    setIsSubmittingDemo(true);
    try {
      const res = await fetch(`/api/books?isbn=${demoIsbn}`);
      if (!res.ok) throw new Error();
      const data = (await res.json()) as SingleBookResponse;
      const merged: ResolvedBook = {
        ...data.book,
        isbn13: demoIsbn,
        status: demoStatus,
        startDate: demoStartDate || null,
        finishDate: demoFinishDate || null,
      };
      setBooks((cur) => [merged, ...cur.filter((b) => b.isbn13 !== demoIsbn)]);
      setDemoIsbn("");
      setDemoStartDate("");
      setDemoFinishDate("");
      setDemoStatus("want-to-read");
    } catch {
      setDemoError("Unable to find that book from Open Library.");
    } finally {
      setIsSubmittingDemo(false);
    }
  };

  return (
    <section className="min-h-screen px-4 pb-16 pt-14 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="p-5 sm:p-8">
          <h1 className="text-3xl font-bold tracking-tight text-blue-50 sm:text-5xl">
            Reading Shelf
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-blue-100/70 sm:text-base">
            Books are stored locally as ISBN-13 records, then enriched from Open
            Library through your API route.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            {(["want-to-read", "reading", "finished"] as const).map(
              (status) => (
                <span
                  key={status}
                  className="rounded-full bg-white/5 px-3 py-1 text-xs text-blue-200/80"
                >
                  {STATUS_LABELS[status]}: {summary[status]}
                </span>
              ),
            )}
          </div>

          <form
            onSubmit={onSubmitDemo}
            className="mt-6 rounded-xl bg-white/5 p-4"
          >
            <p className="mb-3 text-sm font-semibold text-blue-100">
              Demo Input (temporary in browser only)
            </p>
            <div className="grid gap-3 md:grid-cols-4">
              <input
                type="text"
                inputMode="numeric"
                maxLength={13}
                value={demoIsbn}
                onChange={(e) =>
                  setDemoIsbn(e.target.value.replace(/\D/g, ""))
                }
                placeholder="ISBN-13"
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-blue-50 placeholder:text-blue-200/40"
                required
              />
              <input
                type="date"
                value={demoStartDate}
                onChange={(e) => setDemoStartDate(e.target.value)}
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-blue-50"
              />
              <input
                type="date"
                value={demoFinishDate}
                onChange={(e) => setDemoFinishDate(e.target.value)}
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-blue-50"
              />
              <select
                value={demoStatus}
                onChange={(e) =>
                  setDemoStatus(e.target.value as ReadingStatus)
                }
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-blue-50"
              >
                <option value="want-to-read">Want To Read</option>
                <option value="reading">Reading</option>
                <option value="finished">Finished</option>
              </select>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <button
                type="submit"
                disabled={isSubmittingDemo}
                className="rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-400 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSubmittingDemo ? "Looking up..." : "Try ISBN"}
              </button>
              {demoError && (
                <p className="text-xs text-red-300">{demoError}</p>
              )}
            </div>
          </form>

          {isLoading && (
            <p className="mt-8 text-sm text-blue-100/60">
              Loading bookshelf...
            </p>
          )}
          {error && <p className="mt-8 text-sm text-red-300">{error}</p>}

          {!isLoading && !error && books.length > 0 && (
            <>
              {!isMobile ? (
                <div className="mt-8">
                  <div
                    className="h-[500px] overflow-hidden rounded-2xl"
                    onMouseMove={(e) => {
                      mousePosRef.current = { x: e.clientX, y: e.clientY };
                      setTooltipPos({ x: e.clientX, y: e.clientY });
                    }}
                  >
                    <BookShelfScene
                      books={books}
                      activeBookIsbn={activeBookIsbn}
                      flyingBookIsbn={flyingBookIsbn}
                      onBookClick={handleBookClick}
                      onHoverBookChange={setHoveredBook}
                      onAnimationComplete={handleAnimationComplete}
                      onCloseAnimationComplete={handleCloseAnimationComplete}
                    />
                  </div>
                  <div className="mt-3 min-h-10 px-4 py-2 text-sm text-blue-200/60">
                    {hoveredBook ? (
                      <p>
                        <span className="font-medium">
                          {hoveredBook.title ??
                            `ISBN ${hoveredBook.isbn13}`}
                        </span>{" "}
                        by{" "}
                        {hoveredBook.authors[0] ?? "Unknown Author"}
                      </p>
                    ) : (
                      <p>
                        Hover on a book spine for a preview, then click
                        to open it.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                  {books.map((book) => (
                    <button
                      key={book.isbn13}
                      onClick={() => handleBookClick(book)}
                      className="rounded-xl bg-white/5 p-3 text-left transition hover:bg-white/10"
                    >
                      <p className="text-sm font-semibold text-blue-50">
                        {book.title ?? `ISBN ${book.isbn13}`}
                      </p>
                      <p className="mt-1 text-xs text-blue-200/80">
                        {book.authors[0] ?? "Unknown Author"}
                      </p>
                      <span
                        className={`mt-3 inline-flex rounded-full px-2 py-1 text-xs ${STATUS_STYLES[book.status]}`}
                      >
                        {STATUS_LABELS[book.status]}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {hoveredBook && (
        <div
          className="pointer-events-none fixed z-50 flex w-72 items-center gap-3 rounded-xl border border-white/10 bg-slate-900/95 p-3 shadow-2xl backdrop-blur-sm"
          style={{
            left: tooltipPos.x + 16,
            top: tooltipPos.y - 20,
            transform:
              tooltipPos.x > window.innerWidth - 310
                ? "translateX(calc(-100% - 32px))"
                : undefined,
          }}
        >
          {hoveredBook.coverUrl ? (
            <Image
              src={hoveredBook.coverUrl}
              alt={hoveredBook.title ?? hoveredBook.isbn13}
              width={56}
              height={80}
              className="h-20 w-14 flex-shrink-0 rounded-md object-cover"
            />
          ) : (
            <div className="flex h-20 w-14 flex-shrink-0 items-center justify-center rounded-md bg-blue-900/30 text-xs text-blue-200/50">
              —
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight text-slate-50">
              {hoveredBook.title ?? `ISBN ${hoveredBook.isbn13}`}
            </p>
            {hoveredBook.authors[0] && (
              <p className="mt-1 text-xs text-slate-400">
                {hoveredBook.authors[0]}
              </p>
            )}
          </div>
        </div>
      )}

      <Modal
        open={isModalOpen}
        setOpen={(open) => {
          if (!open) closeModal();
        }}
        className="max-w-2xl"
      >
        <ModalContent>
          {selectedBook && (
            <div className="grid gap-6 md:grid-cols-[170px_1fr]">
              <div className="overflow-hidden rounded-xl bg-blue-900/20">
                {selectedBook.coverUrl ? (
                  <Image
                    src={selectedBook.coverUrl}
                    alt={`Cover for ${selectedBook.title ?? selectedBook.isbn13}`}
                    width={340}
                    height={520}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[240px] items-center justify-center px-4 text-center text-sm text-blue-200">
                    No cover image
                  </div>
                )}
              </div>

              <div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                  {selectedBook.title ??
                    `ISBN ${selectedBook.isbn13}`}
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  {selectedBook.authors.length > 0
                    ? selectedBook.authors.join(", ")
                    : "Unknown Author"}
                </p>

                <div className="mt-4 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                  <p>
                    <span className="font-semibold">ISBN-13:</span>{" "}
                    {selectedBook.isbn13}
                  </p>
                  <p>
                    <span className="font-semibold">Published:</span>{" "}
                    {selectedBook.publishYear ?? "Unknown"}
                  </p>
                  <p>
                    <span className="font-semibold">Status:</span>{" "}
                    {STATUS_LABELS[selectedBook.status]}
                  </p>
                  <p>
                    <span className="font-semibold">Started:</span>{" "}
                    {formatDate(selectedBook.startDate)}
                  </p>
                  <p>
                    <span className="font-semibold">Finished:</span>{" "}
                    {formatDate(selectedBook.finishDate)}
                  </p>
                </div>

                {selectedBook.openLibraryUrl && (
                  <a
                    href={selectedBook.openLibraryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-5 inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
                  >
                    View on Open Library
                  </a>
                )}
              </div>
            </div>
          )}
          <div className="mt-6">
            <button
              type="button"
              onClick={closeModal}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              Close
            </button>
          </div>
        </ModalContent>
      </Modal>
    </section>
  );
}
