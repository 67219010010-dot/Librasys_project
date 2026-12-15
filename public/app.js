
let books = [];
let history = [];

const $ = id => document.getElementById(id);

const DDC_CATEGORIES = {
  "000": "เบ็ดเตล็ด / คอมพิวเตอร์",
  "100": "ปรัชญา / จิตวิทยา",
  "200": "ศาสนา",
  "300": "สังคมศาสตร์",
  "400": "ภาษาศาสตร์",
  "500": "วิทยาศาสตร์ / คณิตศาสตร์",
  "600": "เทคโนโลยี / วิทยาศาสตร์ประยุกต์",
  "700": "ศิลปกรรม / นันทนาการ",
  "800": "วรรณคดี",
  "900": "ภูมิศาสตร์ / ประวัติศาสตร์"
};

const escapeHTML = value => String(value ?? "").replace(
  /[&<>"']/g,
  c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]
);

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "เกิดข้อผิดพลาด");
  }

  return data;
}

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.remove("hidden");

  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    el.classList.add("hidden");
  }, 3000);
}

function mainCategory(ddc) {
  return ddc.charAt(0) + "00";
}

function today() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000)
    .toISOString().slice(0, 10);
}

function formatDate(date) {
  if (!date) return "-";

  const [y, m, d] = date.split("-");
  return `${d}/${m}/${Number(y) + 543}`;
}

function isOverdue(book) {
  return book.status === "borrowed" && book.dueDate < today();
}

async function loadBooks() {
  try {
    const [bookData, stats] = await Promise.all([
      api("/api/books"),
      api("/api/stats")
    ]);

    books = bookData;

    $("stat-total").textContent = stats.total || 0;
    $("stat-available").textContent = stats.available || 0;
    $("stat-borrowed").textContent = stats.borrowed || 0;
    $("stat-overdue").textContent = stats.overdue || 0;

    renderBooks();
  } catch (error) {
    toast(error.message);
  }
}

function renderBooks() {
  const search = $("searchInput").value.trim().toLowerCase();
  const category = $("categoryFilter").value;
  const status = $("statusFilter").value;

  const filtered = books.filter(book => {
    const text = [
      book.title,
      book.author,
      book.ddc
    ].join(" ").toLowerCase();

    const matchesSearch = text.includes(search);
    const matchesCategory =
      category === "ALL" || mainCategory(book.ddc) === category;

    let matchesStatus = true;

    if (status === "available") {
      matchesStatus = book.status === "available";
    } else if (status === "borrowed") {
      matchesStatus = book.status === "borrowed" && !isOverdue(book);
    } else if (status === "overdue") {
      matchesStatus = isOverdue(book);
    }

    return matchesSearch && matchesCategory && matchesStatus;
  });

  $("bookCount").textContent = `${filtered.length} รายการ`;
  $("emptyState").classList.toggle("hidden", filtered.length > 0);

  $("bookTableBody").innerHTML = filtered.map(book => {
    const cat = DDC_CATEGORIES[mainCategory(book.ddc)] || "ไม่ระบุ";

    const borrowed = book.status === "borrowed";
    const overdue = isOverdue(book);

    const statusHTML = borrowed
      ? `<span class="status ${overdue ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}">
          ${overdue ? "⚠ เกินกำหนด" : "● กำลังถูกยืม"}
        </span>
        <div class="mt-1 text-xs text-slate-500">
          ${escapeHTML(book.borrower)}
          <br>กำหนดคืน ${formatDate(book.dueDate)}
        </div>`
      : `<span class="status bg-emerald-100 text-emerald-700">
          ● พร้อมให้ยืม
        </span>`;

    const actions = borrowed
      ? `<button class="action-btn bg-emerald-600 text-white"
          onclick="returnBook(${book.id})">รับคืน</button>`
      : `<button class="action-btn bg-indigo-600 text-white"
          onclick="openBorrowModal(${book.id})">ยืม</button>
         <button class="action-btn bg-amber-500 text-white"
          onclick="editBook(${book.id})">แก้ไข</button>
         <button class="action-btn bg-red-500 text-white"
          onclick="deleteBook(${book.id})">ลบ</button>`;

    return `
      <tr class="hover:bg-slate-50">
        <td class="p-4 font-semibold text-indigo-700 whitespace-nowrap">
          ${escapeHTML(book.ddc)}
        </td>
        <td class="p-4 text-slate-600">${escapeHTML(cat)}</td>
        <td class="p-4 min-w-48">
          <div class="font-semibold">${escapeHTML(book.title)}</div>
          <div class="text-xs text-slate-500 mt-1">
            ผู้แต่ง: ${escapeHTML(book.author)}
          </div>
        </td>
        <td class="p-4 min-w-36">${statusHTML}</td>
        <td class="p-4 text-right whitespace-nowrap">${actions}</td>
      </tr>
    `;
  }).join("");
}

function openAddModal() {
  $("bookForm").reset();
  $("editBookId").value = "";
  $("bookModalTitle").textContent = "เพิ่มหนังสือใหม่";
  $("bookModal").classList.remove("hidden");
}

function closeModal() {
  $("bookModal").classList.add("hidden");
}

function editBook(id) {
  const book = books.find(b => b.id === id);
  if (!book) return;

  $("editBookId").value = book.id;
  $("bookDdc").value = book.ddc;
  $("bookTitle").value = book.title;
  $("bookAuthor").value = book.author;

  $("bookModalTitle").textContent = "แก้ไขข้อมูลหนังสือ";
  $("bookModal").classList.remove("hidden");
}

$("bookForm").addEventListener("submit", async event => {
  event.preventDefault();

  const id = $("editBookId").value;

  const data = {
    ddc: $("bookDdc").value.trim(),
    title: $("bookTitle").value.trim(),
    author: $("bookAuthor").value.trim()
  };

  try {
    await api(id ? `/api/books/${id}` : "/api/books", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(data)
    });

    closeModal();
    toast(id ? "แก้ไขหนังสือสำเร็จ" : "เพิ่มหนังสือสำเร็จ");
    await loadBooks();
  } catch (error) {
    toast(error.message);
  }
});

function openBorrowModal(id) {
  const book = books.find(b => b.id === id);
  if (!book || book.status !== "available") return;

  $("borrowBookId").value = id;
  $("borrowBookTitle").textContent =
    `[${book.ddc}] ${book.title}`;

  const due = new Date();
  due.setDate(due.getDate() + 7);

  const offset = due.getTimezoneOffset();
  $("dueDate").value = new Date(
    due.getTime() - offset * 60000
  ).toISOString().slice(0, 10);

  $("dueDate").min = today();
  $("borrowForm").reset();
  $("borrowBookId").value = id;
  $("borrowBookTitle").textContent =
    `[${book.ddc}] ${book.title}`;

  const d = new Date();
  d.setDate(d.getDate() + 7);
  $("dueDate").value = new Date(
    d.getTime() - d.getTimezoneOffset() * 60000
  ).toISOString().slice(0, 10);

  $("borrowModal").classList.remove("hidden");
}

function closeBorrowModal() {
  $("borrowModal").classList.add("hidden");
  $("borrowForm").reset();
}

$("borrowForm").addEventListener("submit", async event => {
  event.preventDefault();

  const id = $("borrowBookId").value;

  try {
    await api(`/api/books/${id}/borrow`, {
      method: "PUT",
      body: JSON.stringify({
        borrower: $("borrowerName").value.trim(),
        dueDate: $("dueDate").value
      })
    });

    closeBorrowModal();
    toast("บันทึกการยืมหนังสือสำเร็จ");
    await loadBooks();
    if (!$("historyPage").classList.contains("hidden")) {
      await loadHistory();
    }
  } catch (error) {
    toast(error.message);
  }
});

async function returnBook(id) {
  const book = books.find(b => b.id === id);
  if (!book) return;

  if (!confirm(`ยืนยันรับคืน "${book.title}" จาก ${book.borrower}?`)) {
    return;
  }

  try {
    await api(`/api/books/${id}/return`, {
      method: "PUT"
    });

    toast("รับคืนหนังสือเรียบร้อย");
    await loadBooks();

    if (!$("historyPage").classList.contains("hidden")) {
      await loadHistory();
    }
  } catch (error) {
    toast(error.message);
  }
}

async function deleteBook(id) {
  const book = books.find(b => b.id === id);
  if (!book) return;

  if (!confirm(`ต้องการลบ "${book.title}" หรือไม่?`)) {
    return;
  }

  try {
    await api(`/api/books/${id}`, {
      method: "DELETE"
    });

    toast("ลบหนังสือสำเร็จ");
    await loadBooks();
  } catch (error) {
    toast(error.message);
  }
}

function showPage(page, button) {
  $("booksPage").classList.toggle("hidden", page !== "books");
  $("historyPage").classList.toggle("hidden", page !== "history");

  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.classList.remove("active");
  });

  button.classList.add("active");

  if (page === "history") loadHistory();
}

async function loadHistory() {
  try {
    history = await api("/api/history");

    $("historyEmpty").classList.toggle("hidden", history.length > 0);

    $("historyTableBody").innerHTML = history.map(item => {
      const returned = !!item.returnDate;
      const overdue = !returned && item.dueDate < today();

      return `
        <tr class="hover:bg-slate-50">
          <td class="p-4 font-medium">${escapeHTML(item.bookTitle)}</td>
          <td class="p-4">${escapeHTML(item.borrower)}</td>
          <td class="p-4 whitespace-nowrap">${formatDate(item.borrowDate)}</td>
          <td class="p-4 whitespace-nowrap">${formatDate(item.dueDate)}</td>
          <td class="p-4 whitespace-nowrap">${formatDate(item.returnDate)}</td>
          <td class="p-4">
            <span class="status ${
              returned ? "bg-emerald-100 text-emerald-700" :
              overdue ? "bg-red-100 text-red-700" :
              "bg-amber-100 text-amber-700"
            }">
              ${returned ? "คืนแล้ว" : overdue ? "เกินกำหนด" : "กำลังยืม"}
            </span>
          </td>
        </tr>
      `;
    }).join("");
  } catch (error) {
    toast(error.message);
  }
}

// โหลดข้อมูลครั้งแรก
loadBooks();
