const fs = require('node:fs');
const path = require('node:path');
const seed = require('./embedded-data.cjs');

let state;
let databaseFile;

const REPORTS = [
  { id: 'available-items', name: 'Available items', description: 'Titles not currently checked out.' },
  { id: 'late-loans', name: 'Late loans', description: 'Open loans past their due date.' },
  { id: 'loans-per-member', name: 'Loans per member', description: 'Borrowing volume by member.' },
  { id: 'unpaid-fines', name: 'Unpaid fines per member', description: 'Outstanding balances grouped by member.' },
  { id: 'items-per-type', name: 'Items per type', description: 'Collection size for each item type.' },
  { id: 'items-with-authors', name: 'Items with authors', description: 'Titles, authors, and catalogue types.' },
  { id: 'never-borrowed', name: 'Never borrowed', description: 'Items with no loan history.' },
  { id: 'members-never-borrowed', name: 'Members who never borrowed', description: 'Registered members with no loans.' },
  { id: 'users-and-librarians', name: 'Members and librarians (UNION)', description: 'Unique names across both groups.' },
  { id: 'shared-names', name: 'Names in both (INTERSECT)', description: 'Names appearing in both groups.' },
];

function requiredText(value, label, maxLength) {
  const result = String(value ?? '').trim();
  if (!result) throw new Error(`${label} is required.`);
  if (result.length > maxLength) throw new Error(`${label} must be ${maxLength} characters or fewer.`);
  return result;
}

function positiveId(value, label = 'ID') {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`${label} is invalid.`);
  return id;
}

function validDate(value, label) {
  const date = String(value ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${label} must use YYYY-MM-DD.`);
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error(`${label} must be a real date in YYYY-MM-DD format.`);
  }
  return date;
}

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function nextId(rows) {
  return rows.reduce((largest, row) => Math.max(largest, row.id), 0) + 1;
}

function persist() {
  const temporaryFile = `${databaseFile}.tmp`;
  fs.writeFileSync(temporaryFile, JSON.stringify(state), 'utf8');
  fs.renameSync(temporaryFile, databaseFile);
}

function mutate(operation) {
  const previous = structuredClone(state);
  try {
    const result = operation();
    persist();
    return result;
  } catch (error) {
    state = previous;
    try { fs.rmSync(`${databaseFile}.tmp`, { force: true }); } catch { /* Keep original state intact. */ }
    throw error;
  }
}

function requireState() {
  if (!state) throw new Error('The embedded LibraryDB copy is not initialized.');
  return state;
}

function memberFor(id) { return state.members.find((row) => row.id === id); }
function librarianFor(id) { return state.librarians.find((row) => row.id === id); }
function itemFor(id) { return state.items.find((row) => row.id === id); }
function typeFor(id) { return state.types.find((row) => row.id === id); }
function loanFor(id) { return state.loans.find((row) => row.id === id); }
function hasOpenLoan(itemId) {
  return state.loanItems.some((link) => link.itemId === itemId && state.loans.some((loan) => loan.id === link.loanId && loan.returnDate === null));
}

function overview() {
  requireState();
  return {
    databaseName: 'LibraryDB',
    mode: 'Embedded presentation copy',
    itemCount: state.items.length,
    memberCount: state.members.length,
    openLoanCount: state.loans.filter((loan) => loan.returnDate === null).length,
    unpaidFineCount: state.fines.filter((fine) => fine.status === 'Unpaid').length,
    typeCount: state.types.length,
  };
}

async function initialize(userDataPath) {
  fs.mkdirSync(userDataPath, { recursive: true });
  databaseFile = path.join(userDataPath, 'library-project-v6.json');
  if (fs.existsSync(databaseFile)) {
    try {
      const saved = JSON.parse(fs.readFileSync(databaseFile, 'utf8'));
      const tables = ['types', 'authors', 'members', 'librarians', 'items', 'itemAuthors', 'loans', 'loanItems', 'fines'];
      if (tables.every((table) => Array.isArray(saved[table]))) state = saved;
    } catch { /* Restore a fresh copy from the bundled SQL snapshot. */ }
  }
  if (!state) {
    state = structuredClone(seed);
    persist();
  }
  return overview();
}

async function connect() { return overview(); }
async function getOverview() { return overview(); }
async function getTypes() { requireState(); return [...state.types].sort((a, b) => a.name.localeCompare(b.name)); }

async function getItems() {
  requireState();
  return [...state.items].sort((a, b) => a.title.localeCompare(b.title)).map((item) => ({
    id: item.id,
    title: item.title,
    typeId: item.typeId,
    type: typeFor(item.typeId)?.name ?? 'Unknown type',
    status: hasOpenLoan(item.id) ? 'On loan' : 'Available',
  }));
}

async function saveItem(payload) {
  requireState();
  const title = requiredText(payload.title, 'Title', 150);
  const typeId = positiveId(payload.typeId, 'Item type');
  if (!typeFor(typeId)) throw new Error('Choose an existing item type.');
  return mutate(() => {
    if (payload.id) {
      const id = positiveId(payload.id, 'Item');
      const item = itemFor(id);
      if (!item) throw new Error('Item no longer exists. Refresh and try again.');
      item.title = title;
      item.typeId = typeId;
      return id;
    }
    const id = nextId(state.items);
    state.items.push({ id, title, typeId });
    return id;
  });
}

async function deleteItem(value) {
  requireState();
  const id = positiveId(value, 'Item');
  return mutate(() => {
    const index = state.items.findIndex((item) => item.id === id);
    if (index < 0) throw new Error('Item no longer exists. Refresh and try again.');
    state.itemAuthors = state.itemAuthors.filter((link) => link.itemId !== id);
    state.loanItems = state.loanItems.filter((link) => link.itemId !== id);
    state.items.splice(index, 1);
  });
}

async function getMembers() {
  requireState();
  return [...state.members].sort((a, b) => a.name.localeCompare(b.name));
}

async function saveMember(payload) {
  requireState();
  const name = requiredText(payload.name, 'Name', 100);
  const email = requiredText(payload.email, 'Email', 120);
  const phone = requiredText(payload.phone, 'Phone number', 20);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  if (state.members.some((member) => member.email.toLowerCase() === email.toLowerCase() && member.id !== Number(payload.id))) {
    throw new Error('A member with this email already exists.');
  }
  return mutate(() => {
    if (payload.id) {
      const id = positiveId(payload.id, 'Member');
      const member = memberFor(id);
      if (!member) throw new Error('Member no longer exists. Refresh and try again.');
      Object.assign(member, { name, email, phone });
      return id;
    }
    const id = nextId(state.members);
    state.members.push({ id, name, email, phone });
    return id;
  });
}

async function deleteMember(value) {
  requireState();
  const id = positiveId(value, 'Member');
  return mutate(() => {
    if (!memberFor(id)) throw new Error('Member no longer exists. Refresh and try again.');
    const memberLoanIds = new Set(state.loans.filter((loan) => loan.userId === id).map((loan) => loan.id));
    state.fines = state.fines.filter((fine) => !memberLoanIds.has(fine.loanId));
    state.loanItems = state.loanItems.filter((link) => !memberLoanIds.has(link.loanId));
    state.loans = state.loans.filter((loan) => loan.userId !== id);
    state.members = state.members.filter((member) => member.id !== id);
  });
}

async function getLoanOptions() {
  requireState();
  return {
    users: [...state.members].sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name }) => ({ id, name })),
    librarians: [...state.librarians].sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name }) => ({ id, name })),
    items: [...state.items].filter((item) => !hasOpenLoan(item.id)).sort((a, b) => a.title.localeCompare(b.title)).map(({ id, title }) => ({ id, title })),
  };
}

async function getLoans() {
  requireState();
  return [...state.loans].sort((a, b) => b.id - a.id).map((loan) => ({
    id: loan.id,
    member: memberFor(loan.userId)?.name ?? 'Unknown member',
    librarian: librarianFor(loan.librarianId)?.name ?? 'Unknown librarian',
    borrowDate: loan.borrowDate,
    dueDate: loan.dueDate,
    returnDate: loan.returnDate,
    items: state.loanItems.filter((link) => link.loanId === loan.id).map((link) => itemFor(link.itemId)?.title).filter(Boolean).sort().join(', '),
  }));
}

async function createLoan(payload) {
  requireState();
  const userId = positiveId(payload.userId, 'Member');
  const librarianId = positiveId(payload.librarianId, 'Librarian');
  const borrowDate = validDate(payload.borrowDate, 'Borrow date');
  const dueDate = validDate(payload.dueDate, 'Due date');
  if (dueDate < borrowDate) throw new Error('Due date must be on or after the borrow date.');
  const itemIds = [...new Set((payload.itemIds || []).map((id) => positiveId(id, 'Item')))];
  if (!itemIds.length) throw new Error('Choose at least one available item.');
  if (!memberFor(userId)) throw new Error('Choose an existing member.');
  if (!librarianFor(librarianId)) throw new Error('Choose an existing librarian.');
  for (const id of itemIds) {
    if (!itemFor(id) || hasOpenLoan(id)) throw new Error('One or more selected items are no longer available. Refresh the list.');
  }
  return mutate(() => {
    const id = nextId(state.loans);
    state.loans.push({ id, borrowDate, dueDate, returnDate: null, userId, librarianId });
    for (const itemId of itemIds) state.loanItems.push({ loanId: id, itemId });
    return id;
  });
}

async function returnLoan(value) {
  requireState();
  const id = positiveId(value, 'Loan');
  return mutate(() => {
    const loan = loanFor(id);
    if (!loan || loan.returnDate !== null) throw new Error('This loan is already returned or no longer exists.');
    loan.returnDate = localToday();
  });
}

async function getFines() {
  requireState();
  return [...state.fines].sort((a, b) => b.id - a.id).map((fine) => ({
    id: fine.id,
    loanId: fine.loanId,
    member: memberFor(loanFor(fine.loanId)?.userId)?.name ?? 'Unknown member',
    amount: Number(fine.amount),
    status: fine.status,
    dueDate: loanFor(fine.loanId)?.dueDate ?? '',
  }));
}

async function getFineOptions() {
  requireState();
  const loansWithFines = new Set(state.fines.map((fine) => fine.loanId));
  return [...state.loans].filter((loan) => !loansWithFines.has(loan.id)).sort((a, b) => b.id - a.id).map((loan) => ({
    id: loan.id,
    member: memberFor(loan.userId)?.name ?? 'Unknown member',
    dueDate: loan.dueDate,
  }));
}

async function addFine(payload) {
  requireState();
  const loanId = positiveId(payload.loanId, 'Loan');
  const amount = Number(payload.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999999.99) throw new Error('Amount must be greater than 0 and no more than 999,999.99.');
  if (!loanFor(loanId)) throw new Error('Choose an existing loan.');
  if (state.fines.some((fine) => fine.loanId === loanId)) throw new Error('This loan already has a fine.');
  return mutate(() => {
    const id = nextId(state.fines);
    state.fines.push({ id, amount: Number(amount.toFixed(2)), status: 'Unpaid', loanId });
    return id;
  });
}

async function markFinePaid(value) {
  requireState();
  const id = positiveId(value, 'Fine');
  return mutate(() => {
    const fine = state.fines.find((row) => row.id === id);
    if (!fine || fine.status === 'Paid') throw new Error('This fine is already paid or no longer exists.');
    fine.status = 'Paid';
  });
}

function reportResult(id, rows) {
  const columns = {
    'available-items': ['Item_ID', 'Title', 'Type_Name'],
    'late-loans': ['Loan_ID', 'Name', 'Title', 'Due_Date'],
    'loans-per-member': ['Name', 'LoansCount'],
    'unpaid-fines': ['Name', 'Unpaid'],
    'items-per-type': ['Type_Name', 'ItemsCount'],
    'items-with-authors': ['Title', 'Author_Name', 'Type_Name'],
    'never-borrowed': ['Item_ID', 'Title'],
    'members-never-borrowed': ['User_ID', 'Name'],
    'users-and-librarians': ['Name'],
    'shared-names': ['Name'],
  }[id];
  return { columns, rows };
}

async function runReport(id) {
  requireState();
  if (!REPORTS.some((report) => report.id === id)) throw new Error('Choose a valid report.');
  let rows;
  switch (id) {
    case 'available-items':
      rows = state.items.filter((item) => !hasOpenLoan(item.id)).map((item) => ({ Item_ID: item.id, Title: item.title, Type_Name: typeFor(item.typeId)?.name })).sort((a, b) => a.Title.localeCompare(b.Title));
      break;
    case 'late-loans':
      rows = state.loans.filter((loan) => loan.returnDate === null && loan.dueDate < localToday()).flatMap((loan) => state.loanItems.filter((link) => link.loanId === loan.id).map((link) => ({ Loan_ID: loan.id, Name: memberFor(loan.userId)?.name, Title: itemFor(link.itemId)?.title, Due_Date: loan.dueDate }))).sort((a, b) => a.Due_Date.localeCompare(b.Due_Date));
      break;
    case 'loans-per-member': {
      const counts = new Map();
      for (const loan of state.loans) {
        const name = memberFor(loan.userId)?.name;
        if (name) counts.set(name, (counts.get(name) || 0) + 1);
      }
      rows = [...counts].map(([Name, LoansCount]) => ({ Name, LoansCount })).sort((a, b) => b.LoansCount - a.LoansCount);
      break;
    }
    case 'unpaid-fines': {
      const totals = new Map();
      for (const fine of state.fines.filter((row) => row.status === 'Unpaid')) {
        const name = memberFor(loanFor(fine.loanId)?.userId)?.name;
        if (name) totals.set(name, (totals.get(name) || 0) + Number(fine.amount));
      }
      rows = [...totals].map(([Name, Unpaid]) => ({ Name, Unpaid: Number(Unpaid.toFixed(2)) })).sort((a, b) => b.Unpaid - a.Unpaid);
      break;
    }
    case 'items-per-type': {
      const counts = new Map();
      for (const item of state.items) {
        const name = typeFor(item.typeId)?.name;
        if (name) counts.set(name, (counts.get(name) || 0) + 1);
      }
      rows = [...counts].map(([Type_Name, ItemsCount]) => ({ Type_Name, ItemsCount })).sort((a, b) => b.ItemsCount - a.ItemsCount);
      break;
    }
    case 'items-with-authors':
      rows = state.itemAuthors.flatMap((link) => {
        const item = itemFor(link.itemId);
        const author = state.authors.find((row) => row.id === link.authorId);
        if (!item || !author) return [];
        return [{ Title: item.title, Author_Name: author.name, Type_Name: typeFor(item.typeId)?.name }];
      }).sort((a, b) => a.Title.localeCompare(b.Title));
      break;
    case 'never-borrowed':
      rows = state.items.filter((item) => !state.loanItems.some((link) => link.itemId === item.id)).map((item) => ({ Item_ID: item.id, Title: item.title })).sort((a, b) => a.Title.localeCompare(b.Title));
      break;
    case 'members-never-borrowed':
      rows = state.members.filter((member) => !state.loans.some((loan) => loan.userId === member.id)).map((member) => ({ User_ID: member.id, Name: member.name })).sort((a, b) => a.Name.localeCompare(b.Name));
      break;
    case 'users-and-librarians':
      rows = [...new Set([...state.members.map((member) => member.name), ...state.librarians.map((librarian) => librarian.name)])].sort((a, b) => a.localeCompare(b)).map((Name) => ({ Name }));
      break;
    case 'shared-names': {
      const librarians = new Set(state.librarians.map((librarian) => librarian.name));
      rows = [...new Set(state.members.map((member) => member.name).filter((name) => librarians.has(name)))].sort((a, b) => a.localeCompare(b)).map((Name) => ({ Name }));
      break;
    }
    default:
      throw new Error('Choose a valid report.');
  }
  return reportResult(id, rows);
}

async function close() { return undefined; }

module.exports = {
  initialize, connect, getOverview, getTypes, getItems, saveItem, deleteItem,
  getMembers, saveMember, deleteMember,
  getLoanOptions, getLoans, createLoan, returnLoan,
  getFines, getFineOptions, addFine, markFinePaid,
  listReports: () => REPORTS.map(({ id, name, description }) => ({ id, name, description })),
  runReport, close,
};
