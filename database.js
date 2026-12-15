
const Database = require("better-sqlite3");

const db = new Database("library.db");

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ddc TEXT NOT NULL,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'available'
    CHECK(status IN ('available', 'borrowed')),
  borrower TEXT,
  borrowDate TEXT,
  dueDate TEXT,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS borrow_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bookId INTEGER,
  bookTitle TEXT NOT NULL,
  borrower TEXT NOT NULL,
  borrowDate TEXT NOT NULL,
  dueDate TEXT NOT NULL,
  returnDate TEXT,
  FOREIGN KEY(bookId) REFERENCES books(id)
    ON DELETE SET NULL
);
`);

module.exports = db;
