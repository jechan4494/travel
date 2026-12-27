// The tutorial's progress, per person on this device (like the rest of the app's small choices): it works offline and
// needs no server change. Whether a trip is someone's first is read from their trips, so a second phone does not start over.
import { create } from 'zustand';
import { read, remember } from '@/services/offline';
import { close, open, toBook, type Book, type Run } from './engine';

const key = (me: string) => 'tutorial-' + me;
type Store = {
  books: Record<string, Book>;
  /** No guide has been on screen since the app opened: only then may one offer itself. */
  fresh: boolean;
  put: (me: string, book: Book) => void;
};
export const useTutorialStore = create<Store>(set => ({
  books: {}, fresh: true,
  put: (me, book) => {
    remember(key(me), book);
    set(s => ({ books: { ...s.books, [me]: book }, fresh: s.fresh && !book.active }));
  },
}));

const stored = new Map<string, Book>();
/** Read from the device once, then from memory. */
function bookOf(books: Record<string, Book>, me: string): Book {
  if (books[me]) return books[me];
  if (!stored.has(me)) stored.set(me, toBook(read(key(me))));
  return stored.get(me)!;
}
export const tutorialBook = (me: string) => bookOf(useTutorialStore.getState().books, me);
export const useTutorialBook = (me: string) => useTutorialStore(s => bookOf(s.books, me));

export const openGuide = (me: string, guide: string, run: Run) => useTutorialStore.getState().put(me, open(tutorialBook(me), guide, run));
export const closeGuide = (me: string, status: 'paused' | 'done', finished: boolean) =>
  useTutorialStore.getState().put(me, close(tutorialBook(me), status, finished));
