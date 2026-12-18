const sql = require('mssql');

let poolPromise;

function config() {
  const password = process.env.LIBRARY_DB_PASSWORD;
  if (!password) {
    throw new Error('Database password is missing. Set LIBRARY_DB_PASSWORD in .env.local.');
  }
  return {
    server: process.env.LIBRARY_DB_SERVER || 'localhost',
    port: Number(process.env.LIBRARY_DB_PORT || 1433),
    database: process.env.LIBRARY_DB_NAME || 'LibraryDB',
    user: process.env.LIBRARY_DB_USER || 'sa',
    password,
    connectionTimeout: 7000,
    requestTimeout: 15000,
    pool: { max: 5, min: 0, idleTimeoutMillis: 30000 },
    options: { encrypt: true, trustServerCertificate: true, enableArithAbort: true },
  };
}

async function getPool() {
  if (!poolPromise) {
    const pool = new sql.ConnectionPool(config());
    pool.on('error', () => { poolPromise = undefined; });
    poolPromise = pool.connect().catch((error) => {
      poolPromise = undefined;
      throw error;
    });
  }
  return poolPromise;
}

function requiredText(value, label, maxLength) {
  const text = String(value ?? '').trim();
  if (!text) throw new Error(`${label} is required.`);
  if (text.length > maxLength) throw new Error(`${label} must be ${maxLength} characters or fewer.`);
  return text;
}

function positiveId(value, label = 'ID') {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new Error(`${label} is invalid.`);
  return id;
}

function validDate(value, label) {
  const date = String(value ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${label} must be a valid date in YYYY-MM-DD format.`);
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error(`${label} must be a valid date in YYYY-MM-DD format.`);
  }
  return date;
}

function reportDefinitions() {
  return [
    { id: 'available-items', name: 'Available items', description: 'Titles not currently checked out.', sql: `
      SELECT i.Item_ID, i.Title, t.Type_Name
      FROM dbo.Item i JOIN dbo.[Type] t ON t.Type_ID = i.Type_ID
      WHERE NOT EXISTS (
        SELECT 1 FROM dbo.Loan_Item li JOIN dbo.Loan l ON l.Loan_ID = li.Loan_ID
        WHERE li.Item_ID = i.Item_ID AND l.Return_Date IS NULL)
      ORDER BY i.Title` },
    { id: 'late-loans', name: 'Late loans', description: 'Open loans past their due date.', sql: `
      SELECT l.Loan_ID, u.Name, i.Title, l.Due_Date
      FROM dbo.Loan l JOIN dbo.[User] u ON u.User_ID = l.User_ID
      JOIN dbo.Loan_Item li ON li.Loan_ID = l.Loan_ID JOIN dbo.Item i ON i.Item_ID = li.Item_ID
      WHERE l.Return_Date IS NULL AND l.Due_Date < CAST(GETDATE() AS DATE)
      ORDER BY l.Due_Date` },
    { id: 'loans-per-member', name: 'Loans per member', description: 'Borrowing volume by member.', sql: `
      SELECT u.Name, COUNT(*) AS LoansCount
      FROM dbo.Loan l JOIN dbo.[User] u ON u.User_ID = l.User_ID
      GROUP BY u.Name ORDER BY LoansCount DESC` },
    { id: 'unpaid-fines', name: 'Unpaid fines per member', description: 'Outstanding balances grouped by member.', sql: `
      SELECT u.Name, SUM(f.Amount) AS Unpaid
      FROM dbo.Fine f JOIN dbo.Loan l ON l.Loan_ID = f.Loan_ID
      JOIN dbo.[User] u ON u.User_ID = l.User_ID
      WHERE f.Paid_Status = 'Unpaid'
      GROUP BY u.Name ORDER BY Unpaid DESC` },
    { id: 'items-per-type', name: 'Items per type', description: 'Collection size for each item type.', sql: `
      SELECT t.Type_Name, COUNT(*) AS ItemsCount
      FROM dbo.Item i JOIN dbo.[Type] t ON t.Type_ID = i.Type_ID
      GROUP BY t.Type_Name ORDER BY ItemsCount DESC` },
    { id: 'items-with-authors', name: 'Items with authors', description: 'Titles, authors, and catalogue types.', sql: `
      SELECT i.Title, a.Author_Name, t.Type_Name
      FROM dbo.Item i JOIN dbo.[Type] t ON t.Type_ID = i.Type_ID
      JOIN dbo.Item_Author ia ON ia.Item_ID = i.Item_ID
      JOIN dbo.Author a ON a.Author_ID = ia.Author_ID
      ORDER BY i.Title` },
    { id: 'never-borrowed', name: 'Never borrowed', description: 'Items with no loan history.', sql: `
      SELECT i.Item_ID, i.Title FROM dbo.Item i
      WHERE NOT EXISTS (SELECT 1 FROM dbo.Loan_Item li WHERE li.Item_ID = i.Item_ID)
      ORDER BY i.Title` },
    { id: 'members-never-borrowed', name: 'Members who never borrowed', description: 'Registered members with no loans.', sql: `
      SELECT u.User_ID, u.Name FROM dbo.[User] u
      WHERE NOT EXISTS (SELECT 1 FROM dbo.Loan l WHERE l.User_ID = u.User_ID)
      ORDER BY u.Name` },
    { id: 'users-and-librarians', name: 'Members and librarians (UNION)', description: 'Unique names across both groups.', sql: `
      SELECT Name FROM dbo.[User] UNION SELECT Name FROM dbo.Librarian ORDER BY Name` },
    { id: 'shared-names', name: 'Names in both (INTERSECT)', description: 'Names appearing in both groups.', sql: `
      SELECT Name FROM dbo.[User] INTERSECT SELECT Name FROM dbo.Librarian ORDER BY Name` },
  ];
}

const reports = reportDefinitions();

async function connect() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT DB_NAME() AS databaseName,
      (SELECT COUNT(*) FROM dbo.Item) AS itemCount,
      (SELECT COUNT(*) FROM dbo.[User]) AS memberCount,
      (SELECT COUNT(*) FROM dbo.Loan WHERE Return_Date IS NULL) AS openLoanCount,
      (SELECT COUNT(*) FROM dbo.Fine WHERE Paid_Status = 'Unpaid') AS unpaidFineCount`);
  return result.recordset[0];
}

async function getOverview() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT
      (SELECT COUNT(*) FROM dbo.Item) AS itemCount,
      (SELECT COUNT(*) FROM dbo.[User]) AS memberCount,
      (SELECT COUNT(*) FROM dbo.Loan WHERE Return_Date IS NULL) AS openLoanCount,
      (SELECT COUNT(*) FROM dbo.Fine WHERE Paid_Status = 'Unpaid') AS unpaidFineCount,
      (SELECT COUNT(*) FROM dbo.[Type]) AS typeCount`);
  return result.recordset[0];
}

async function getTypes() {
  const pool = await getPool();
  const result = await pool.request().query('SELECT Type_ID AS id, Type_Name AS name FROM dbo.[Type] ORDER BY Type_Name');
  return result.recordset;
}

async function getItems() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT i.Item_ID AS id, i.Title AS title, i.Type_ID AS typeId, t.Type_Name AS type,
      CASE WHEN EXISTS (
        SELECT 1 FROM dbo.Loan_Item li JOIN dbo.Loan l ON l.Loan_ID = li.Loan_ID
        WHERE li.Item_ID = i.Item_ID AND l.Return_Date IS NULL
      ) THEN 'On loan' ELSE 'Available' END AS status
    FROM dbo.Item i JOIN dbo.[Type] t ON t.Type_ID = i.Type_ID
    ORDER BY i.Title`);
  return result.recordset;
}

async function saveItem(payload) {
  const title = requiredText(payload.title, 'Title', 150);
  const typeId = positiveId(payload.typeId, 'Item type');
  const pool = await getPool();
  const request = pool.request().input('Title', sql.NVarChar(150), title).input('TypeID', sql.Int, typeId);
  if (payload.id) {
    request.input('ItemID', sql.Int, positiveId(payload.id, 'Item'));
    const result = await request.query('UPDATE dbo.Item SET Title = @Title, Type_ID = @TypeID WHERE Item_ID = @ItemID');
    if (!result.rowsAffected[0]) throw new Error('Item no longer exists. Refresh and try again.');
  } else {
    await request.query('INSERT INTO dbo.Item (Title, Type_ID) VALUES (@Title, @TypeID)');
  }
}

async function deleteItem(value) {
  const id = positiveId(value, 'Item');
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const removeAuthors = new sql.Request(transaction).input('ItemID', sql.Int, id);
    await removeAuthors.query('DELETE FROM dbo.Item_Author WHERE Item_ID = @ItemID');
    const removeLoans = new sql.Request(transaction).input('ItemID', sql.Int, id);
    await removeLoans.query('DELETE FROM dbo.Loan_Item WHERE Item_ID = @ItemID');
    const remove = new sql.Request(transaction).input('ItemID', sql.Int, id);
    const result = await remove.query('DELETE FROM dbo.Item WHERE Item_ID = @ItemID');
    if (!result.rowsAffected[0]) throw new Error('Item no longer exists. Refresh and try again.');
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function getMembers() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT User_ID AS id, Name AS name, Email AS email, Phone_Number AS phone
    FROM dbo.[User] ORDER BY Name`);
  return result.recordset;
}

async function saveMember(payload) {
  const name = requiredText(payload.name, 'Name', 100);
  const email = requiredText(payload.email, 'Email', 120);
  const phone = requiredText(payload.phone, 'Phone number', 20);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  const pool = await getPool();
  const request = pool.request()
    .input('Name', sql.NVarChar(100), name)
    .input('Email', sql.VarChar(120), email)
    .input('Phone', sql.VarChar(20), phone);
  if (payload.id) {
    request.input('UserID', sql.Int, positiveId(payload.id, 'Member'));
    const result = await request.query('UPDATE dbo.[User] SET Name = @Name, Email = @Email, Phone_Number = @Phone WHERE User_ID = @UserID');
    if (!result.rowsAffected[0]) throw new Error('Member no longer exists. Refresh and try again.');
  } else {
    await request.query('INSERT INTO dbo.[User] (Name, Email, Phone_Number) VALUES (@Name, @Email, @Phone)');
  }
}

async function deleteMember(value) {
  const id = positiveId(value, 'Member');
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const fines = new sql.Request(transaction).input('UserID', sql.Int, id);
    await fines.query('DELETE FROM dbo.Fine WHERE Loan_ID IN (SELECT Loan_ID FROM dbo.Loan WHERE User_ID = @UserID)');
    const loanItems = new sql.Request(transaction).input('UserID', sql.Int, id);
    await loanItems.query('DELETE FROM dbo.Loan_Item WHERE Loan_ID IN (SELECT Loan_ID FROM dbo.Loan WHERE User_ID = @UserID)');
    const loans = new sql.Request(transaction).input('UserID', sql.Int, id);
    await loans.query('DELETE FROM dbo.Loan WHERE User_ID = @UserID');
    const member = new sql.Request(transaction).input('UserID', sql.Int, id);
    const result = await member.query('DELETE FROM dbo.[User] WHERE User_ID = @UserID');
    if (!result.rowsAffected[0]) throw new Error('Member no longer exists. Refresh and try again.');
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function getLoanOptions() {
  const pool = await getPool();
  const [users, librarians, items] = await Promise.all([
    pool.request().query('SELECT User_ID AS id, Name AS name FROM dbo.[User] ORDER BY Name'),
    pool.request().query('SELECT Librarian_ID AS id, Name AS name FROM dbo.Librarian ORDER BY Name'),
    pool.request().query(`
      SELECT i.Item_ID AS id, i.Title AS title FROM dbo.Item i
      WHERE NOT EXISTS (
        SELECT 1 FROM dbo.Loan_Item li JOIN dbo.Loan l ON l.Loan_ID = li.Loan_ID
        WHERE li.Item_ID = i.Item_ID AND l.Return_Date IS NULL)
      ORDER BY i.Title`),
  ]);
  return { users: users.recordset, librarians: librarians.recordset, items: items.recordset };
}

async function getLoans() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT l.Loan_ID AS id, u.Name AS member, lib.Name AS librarian,
      CONVERT(varchar(10), l.Borrow_Date, 23) AS borrowDate,
      CONVERT(varchar(10), l.Due_Date, 23) AS dueDate,
      CONVERT(varchar(10), l.Return_Date, 23) AS returnDate,
      STUFF((SELECT ', ' + i.Title
        FROM dbo.Loan_Item li JOIN dbo.Item i ON i.Item_ID = li.Item_ID
        WHERE li.Loan_ID = l.Loan_ID ORDER BY i.Title FOR XML PATH('')), 1, 2, '') AS items
    FROM dbo.Loan l JOIN dbo.[User] u ON u.User_ID = l.User_ID
    JOIN dbo.Librarian lib ON lib.Librarian_ID = l.Librarian_ID
    ORDER BY l.Loan_ID DESC`);
  return result.recordset;
}

async function createLoan(payload) {
  const userId = positiveId(payload.userId, 'Member');
  const librarianId = positiveId(payload.librarianId, 'Librarian');
  const borrowDate = validDate(payload.borrowDate, 'Borrow date');
  const dueDate = validDate(payload.dueDate, 'Due date');
  if (dueDate < borrowDate) throw new Error('Due date must be on or after the borrow date.');
  const itemIds = [...new Set((payload.itemIds || []).map((id) => positiveId(id, 'Item')))];
  if (!itemIds.length) throw new Error('Choose at least one available item.');

  const transaction = new sql.Transaction(await getPool());
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  try {
    for (const itemId of itemIds) {
      const check = new sql.Request(transaction).input('ItemID', sql.Int, itemId);
      const available = await check.query(`
        SELECT Item_ID FROM dbo.Item i WITH (UPDLOCK, HOLDLOCK) WHERE i.Item_ID = @ItemID
        AND NOT EXISTS (SELECT 1 FROM dbo.Loan_Item li JOIN dbo.Loan l ON l.Loan_ID = li.Loan_ID
                        WHERE li.Item_ID = i.Item_ID AND l.Return_Date IS NULL)`);
      if (!available.recordset.length) throw new Error('One or more selected items are no longer available. Refresh the list.');
    }
    const insertLoan = new sql.Request(transaction)
      .input('BorrowDate', sql.Date, borrowDate)
      .input('DueDate', sql.Date, dueDate)
      .input('UserID', sql.Int, userId)
      .input('LibrarianID', sql.Int, librarianId);
    const created = await insertLoan.query(`
      INSERT INTO dbo.Loan (Borrow_Date, Due_Date, User_ID, Librarian_ID)
      OUTPUT INSERTED.Loan_ID AS id VALUES (@BorrowDate, @DueDate, @UserID, @LibrarianID)`);
    const loanId = created.recordset[0].id;
    for (const itemId of itemIds) {
      const addItem = new sql.Request(transaction)
        .input('LoanID', sql.Int, loanId)
        .input('ItemID', sql.Int, itemId);
      await addItem.query('INSERT INTO dbo.Loan_Item (Loan_ID, Item_ID) VALUES (@LoanID, @ItemID)');
    }
    await transaction.commit();
    return loanId;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function returnLoan(value) {
  const id = positiveId(value, 'Loan');
  const pool = await getPool();
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const result = await pool.request()
    .input('LoanID', sql.Int, id)
    .input('ReturnDate', sql.Date, today)
    .query('UPDATE dbo.Loan SET Return_Date = @ReturnDate WHERE Loan_ID = @LoanID AND Return_Date IS NULL');
  if (!result.rowsAffected[0]) throw new Error('This loan is already returned or no longer exists.');
}

async function getFines() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT f.Fine_ID AS id, f.Loan_ID AS loanId, u.Name AS member,
      CAST(f.Amount AS decimal(8, 2)) AS amount, f.Paid_Status AS status,
      CONVERT(varchar(10), l.Due_Date, 23) AS dueDate
    FROM dbo.Fine f JOIN dbo.Loan l ON l.Loan_ID = f.Loan_ID
    JOIN dbo.[User] u ON u.User_ID = l.User_ID ORDER BY f.Fine_ID DESC`);
  return result.recordset;
}

async function getFineOptions() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT l.Loan_ID AS id, u.Name AS member, CONVERT(varchar(10), l.Due_Date, 23) AS dueDate
    FROM dbo.Loan l JOIN dbo.[User] u ON u.User_ID = l.User_ID
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Fine f WHERE f.Loan_ID = l.Loan_ID)
    ORDER BY l.Loan_ID DESC`);
  return result.recordset;
}

async function addFine(payload) {
  const loanId = positiveId(payload.loanId, 'Loan');
  const amount = Number(payload.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999999.99) throw new Error('Amount must be greater than 0 and no more than 999,999.99.');
  const pool = await getPool();
  const result = await pool.request()
    .input('LoanID', sql.Int, loanId)
    .input('Amount', sql.Decimal(8, 2), amount)
    .query(`INSERT INTO dbo.Fine (Amount, Paid_Status, Loan_ID)
            SELECT @Amount, 'Unpaid', @LoanID
            WHERE EXISTS (SELECT 1 FROM dbo.Loan WHERE Loan_ID = @LoanID)
              AND NOT EXISTS (SELECT 1 FROM dbo.Fine WHERE Loan_ID = @LoanID)`);
  if (!result.rowsAffected[0]) throw new Error('This loan already has a fine or no longer exists. Refresh the list.');
}

async function markFinePaid(value) {
  const id = positiveId(value, 'Fine');
  const pool = await getPool();
  const result = await pool.request().input('FineID', sql.Int, id)
    .query("UPDATE dbo.Fine SET Paid_Status = 'Paid' WHERE Fine_ID = @FineID AND Paid_Status <> 'Paid'");
  if (!result.rowsAffected[0]) throw new Error('This fine is already paid or no longer exists.');
}

async function runReport(id) {
  const report = reports.find((entry) => entry.id === id);
  if (!report) throw new Error('Choose a valid report.');
  const pool = await getPool();
  const result = await pool.request().query(report.sql);
  return { columns: result.recordset.columns ? Object.keys(result.recordset.columns) : [], rows: result.recordset };
}

async function close() {
  if (poolPromise) {
    try {
      const pool = await poolPromise;
      await pool.close();
    } catch { /* Connection was already unavailable. */ }
    poolPromise = undefined;
  }
}

module.exports = {
  connect, getOverview, getTypes, getItems, saveItem, deleteItem,
  getMembers, saveMember, deleteMember,
  getLoanOptions, getLoans, createLoan, returnLoan,
  getFines, getFineOptions, addFine, markFinePaid,
  listReports: () => reports.map(({ id, name, description }) => ({ id, name, description })),
  runReport, close,
};
