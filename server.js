
const express = require("express");
const path = require("path");
const db = require("./database");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

const categories = {
  0: "เบ็ดเตล็ดและคอมพิวเตอร์",
  1: "ปรัชญาและจิตวิทยา",
  2: "ศาสนา",
  3: "สังคมศาสตร์",
  4: "ภาษาศาสตร์",
  5: "วิทยาศาสตร์และคณิตศาสตร์",
  6: "เทคโนโลยีและวิทยาศาสตร์ประยุกต์",
  7: "ศิลปกรรมและนันทนาการ",
  8: "วรรณคดี",
  9: "ภูมิศาสตร์และประวัติศาสตร์"
};

function validateText(value, max = 200) {
  return typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= max;
}

function validDate(value) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function getBook(id) {
  return db.prepare(
    "SELECT * FROM books WHERE id = ?"
  ).get(id);
}

// สถิติ
app.get("/api/stats", (req, res) => {
  const stats = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'available'
          THEN 1 ELSE 0 END) AS available,
      SUM(CASE WHEN status = 'borrowed'
          THEN 1 ELSE 0 END) AS borrowed
    FROM books
  `).get();

  const overdue = db.prepare(`
    SELECT COUNT(*) AS total
    FROM books
    WHERE status = 'borrowed'
      AND dueDate < ?
  `).get(new Date().toISOString().slice(0, 10));

  res.json({ ...stats, overdue: overdue.total });
});

// แสดงหนังสือทั้งหมด
app.get("/api/books", (req, res) => {
  const books = db.prepare(`
    SELECT * FROM books
    ORDER BY CAST(ddc AS REAL), id
  `).all();

  res.json(books);
});

// เพิ่มหนังสือ
app.post("/api/books", (req, res) => {
  const { ddc, title, author } = req.body;

  if (
    typeof ddc !== "string" ||
    !/^\d{3}(\.\d+)?$/.test(ddc.trim()) ||
    Number(ddc) > 999.999999 ||
    !validateText(title) ||
    !validateText(author)
  ) {
    return res.status(400).json({
      error: "กรุณาตรวจสอบข้อมูลหนังสือ"
    });
  }

  const result = db.prepare(`
    INSERT INTO books (ddc, title, author)
    VALUES (?, ?, ?)
  `).run(ddc.trim(), title.trim(), author.trim());

  res.status(201).json({
    message: "เพิ่มหนังสือสำเร็จ",
    id: result.lastInsertRowid
  });
});

// แก้ไขหนังสือ
app.put("/api/books/:id", (req, res) => {
  const book = getBook(req.params.id);

  if (!book) {
    return res.status(404).json({ error: "ไม่พบหนังสือ" });
  }

  if (book.status === "borrowed") {
    return res.status(409).json({
      error: "ไม่สามารถแก้ไขหนังสือที่กำลังถูกยืม"
    });
  }

  const { ddc, title, author } = req.body;

  if (
    typeof ddc !== "string" ||
    !/^\d{3}(\.\d+)?$/.test(ddc.trim()) ||
    Number(ddc) > 999.999999 ||
    !validateText(title) ||
    !validateText(author)
  ) {
    return res.status(400).json({
      error: "ข้อมูลไม่ถูกต้อง"
    });
  }

  db.prepare(`
    UPDATE books
    SET ddc = ?, title = ?, author = ?
    WHERE id = ?
  `).run(ddc.trim(), title.trim(), author.trim(), book.id);

  res.json({ message: "แก้ไขหนังสือสำเร็จ" });
});

// ยืมหนังสือ
app.put("/api/books/:id/borrow", (req, res) => {
  const id = Number(req.params.id);
  const { borrower, dueDate } = req.body;
  const book = getBook(id);

  if (!book) {
    return res.status(404).json({ error: "ไม่พบหนังสือ" });
  }

  if (book.status !== "available") {
    return res.status(409).json({
      error: "หนังสือเล่มนี้ถูกยืมแล้ว"
    });
  }

  if (!validateText(borrower, 150) || !validDate(dueDate)) {
    return res.status(400).json({
      error: "กรุณาระบุชื่อผู้ยืมและวันที่คืนให้ถูกต้อง"
    });
  }

  const today = new Date().toISOString().slice(0, 10);

  if (dueDate < today) {
    return res.status(400).json({
      error: "วันกำหนดคืนต้องไม่เป็นวันในอดีต"
    });
  }

  const borrow = db.transaction(() => {
    const result = db.prepare(`
      UPDATE books
      SET status = 'borrowed',
          borrower = ?,
          borrowDate = ?,
          dueDate = ?
      WHERE id = ? AND status = 'available'
    `).run(borrower.trim(), today, dueDate, id);

    if (result.changes !== 1) {
      throw new Error("หนังสือไม่พร้อมให้ยืม");
    }

    db.prepare(`
      INSERT INTO borrow_history
      (bookId, bookTitle, borrower, borrowDate, dueDate)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, book.title, borrower.trim(), today, dueDate);
  });

  try {
    borrow();
    res.json({ message: "บันทึกการยืมสำเร็จ" });
  } catch (error) {
    res.status(409).json({ error: error.message });
  }
});

// คืนหนังสือ
app.put("/api/books/:id/return", (req, res) => {
  const id = Number(req.params.id);
  const book = getBook(id);

  if (!book) {
    return res.status(404).json({ error: "ไม่พบหนังสือ" });
  }

  if (book.status !== "borrowed") {
    return res.status(409).json({
      error: "หนังสือเล่มนี้ไม่ได้ถูกยืม"
    });
  }

  const today = new Date().toISOString().slice(0, 10);

  const returnBook = db.transaction(() => {
    db.prepare(`
      UPDATE books
      SET status = 'available',
          borrower = NULL,
          borrowDate = NULL,
          dueDate = NULL
      WHERE id = ? AND status = 'borrowed'
    `).run(id);

    db.prepare(`
      UPDATE borrow_history
      SET returnDate = ?
      WHERE id = (
        SELECT id FROM borrow_history
        WHERE bookId = ? AND returnDate IS NULL
        ORDER BY id DESC LIMIT 1
      )
    `).run(today, id);
  });

  returnBook();

  res.json({ message: "รับคืนหนังสือสำเร็จ" });
});

// ประวัติการยืมคืน
app.get("/api/history", (req, res) => {
  const history = db.prepare(`
    SELECT * FROM borrow_history
    ORDER BY id DESC
  `).all();

  res.json(history);
});

// ลบหนังสือ
app.delete("/api/books/:id", (req, res) => {
  const book = getBook(req.params.id);

  if (!book) {
    return res.status(404).json({ error: "ไม่พบหนังสือ" });
  }

  if (book.status === "borrowed") {
    return res.status(409).json({
      error: "ไม่สามารถลบหนังสือที่กำลังถูกยืม"
    });
  }

  db.prepare("DELETE FROM books WHERE id = ?").run(book.id);

  res.json({ message: "ลบหนังสือสำเร็จ" });
});

// จัดการข้อผิดพลาด
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({
    error: "เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์"
  });
});

app.listen(PORT, () => {
  console.log(`Library System: http://localhost:${PORT}`);
});
