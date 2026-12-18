import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight, BadgeDollarSign, BookOpen, BookOpenText,
  CalendarDays, Check, ChevronDown, CircleAlert, CircleCheck,
  FileBarChart2, Filter, LoaderCircle, Mail, Plus, RefreshCw,
  Search, Trash2, UsersRound, X, PencilLine, RotateCcw, LibraryBig,
} from 'lucide-react';

const NAV = [
  { id: 'books', label: 'Books & items', icon: BookOpenText },
  { id: 'members', label: 'Members', icon: UsersRound },
  { id: 'loans', label: 'Loans', icon: ArrowLeftRight },
  { id: 'fines', label: 'Fines', icon: BadgeDollarSign },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
];

const PAGE_COPY = {
  books: { eyebrow: 'CATALOGUE', title: 'Books & items', subtitle: 'A clear view of every title on your shelves.' },
  members: { eyebrow: 'PEOPLE', title: 'Members', subtitle: 'Member details and contact information.' },
  loans: { eyebrow: 'CIRCULATION', title: 'Loans', subtitle: 'Track due dates, open loans, and returns.' },
  fines: { eyebrow: 'ACCOUNTS', title: 'Fines', subtitle: 'Review outstanding charges and payments.' },
  reports: { eyebrow: 'INSIGHTS', title: 'Reports', subtitle: 'Ten focused views into your library data.' },
};

const EMPTY_DATA = {
  items: [], types: [], members: [], loans: [], loanOptions: { users: [], librarians: [], items: [] },
  fines: [], fineOptions: [], reports: [], report: null, overview: null,
};

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function formatDate(value) {
  if (!value) return '—';
  const text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
  const parsed = new Date(`${text}T00:00:00`);
  return Number.isNaN(parsed.valueOf()) ? text : new Intl.DateTimeFormat('en', { day: '2-digit', month: 'short', year: 'numeric' }).format(parsed);
}

function initials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase() || '—';
}

function amount(value) {
  return new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
}

function SearchField({ value, onChange, placeholder = 'Search this list', className = '' }) {
  return (
    <label className={`search-field ${className}`}>
      <Search size={17} aria-hidden="true" />
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
      {value && <button className="search-clear" type="button" aria-label="Clear search" onClick={() => onChange('')}><X size={14} /></button>}
    </label>
  );
}

function SelectField({ value, onChange, options, placeholder, className = '', disabled = false, ...props }) {
  return (
    <span className={`select-field ${className}`}>
      <select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} {...props}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <ChevronDown size={15} aria-hidden="true" />
    </span>
  );
}

function Button({ children, variant = 'quiet', size = 'normal', className = '', ...props }) {
  return <button className={`button button-${variant} button-${size} ${className}`} {...props}>{children}</button>;
}

function PageHeading({ page, action }) {
  const copy = PAGE_COPY[page];
  return (
    <div className="page-heading page-enter">
      <div>
        <div className="eyebrow">{copy.eyebrow}</div>
        <h1>{copy.title}</h1>
        <p>{copy.subtitle}</p>
      </div>
      {action && <div className="heading-action">{action}</div>}
    </div>
  );
}

function StatusPill({ status }) {
  const isOpen = status === 'Open' || status === 'Unpaid' || status === 'On loan';
  const isLate = status === 'Overdue';
  const className = isLate ? 'status status-warning' : isOpen ? 'status status-open' : 'status status-done';
  return <span className={className}><span className="status-dot" />{status}</span>;
}

function EmptyState({ icon: Icon = BookOpen, title, detail, action }) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><Icon size={22} strokeWidth={1.7} /></div>
      <h3>{title}</h3>
      <p>{detail}</p>
      {action}
    </div>
  );
}

function TableEmptyRows({ columns, title, detail, action, icon }) {
  return <tr><td colSpan={columns} className="empty-cell"><EmptyState icon={icon} title={title} detail={detail} action={action} /></td></tr>;
}

function RowActions({ onEdit, onDelete, label = 'record' }) {
  return (
    <div className="row-actions">
      {onEdit && <button className="icon-button" type="button" aria-label={`Edit ${label}`} title={`Edit ${label}`} onClick={onEdit}><PencilLine size={16} /></button>}
      {onDelete && <button className="icon-button icon-danger" type="button" aria-label={`Delete ${label}`} title={`Delete ${label}`} onClick={onDelete}><Trash2 size={16} /></button>}
    </div>
  );
}

function Modal({ title, description, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className="modal-header">
          <div><h2 id="modal-title">{title}</h2>{description && <p>{description}</p>}</div>
          <button type="button" className="icon-button modal-close" aria-label="Close dialog" onClick={onClose}><X size={18} /></button>
        </header>
        {children}
      </section>
    </div>
  );
}

function TextField({ label, value, onChange, error, ...props }) {
  return (
    <label className={`form-field ${error ? 'field-error' : ''}`}>
      <span>{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={Boolean(error)} {...props} />
      {error && <small className="field-message">{error}</small>}
    </label>
  );
}

function ItemDialog({ item, types, onSave, onClose }) {
  const [title, setTitle] = useState(item?.title || '');
  const [typeId, setTypeId] = useState(String(item?.typeId || ''));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (!title.trim() || !typeId) return setError('Enter a title and select an item type.');
    setSaving(true); setError('');
    try { await onSave({ id: item?.id, title: title.trim(), typeId: Number(typeId) }); }
    catch (issue) { setError(issue.message); setSaving(false); }
  }
  return (
    <Modal title={item ? 'Edit item' : 'Add to the collection'} description="Keep catalogue details accurate and easy to find." onClose={onClose}>
      <form className="modal-form" onSubmit={submit}>
        <TextField autoFocus label="Title" value={title} onChange={setTitle} maxLength={150} placeholder="Enter the item title" />
        <label className="form-field"><span>Type</span><SelectField value={typeId} onChange={setTypeId} placeholder="Select a type" options={types.map((type) => ({ value: String(type.id), label: type.name }))} /></label>
        {error && <div className="form-error"><CircleAlert size={16} />{error}</div>}
        <div className="modal-actions"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={saving}>{saving ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />}{item ? 'Save changes' : 'Add item'}</Button></div>
      </form>
    </Modal>
  );
}

function MemberDialog({ member, onSave, onClose }) {
  const [form, setForm] = useState({ name: member?.name || '', email: member?.email || '', phone: member?.phone || '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  function update(key, value) { setForm((current) => ({ ...current, [key]: value })); }
  async function submit(event) {
    event.preventDefault(); setError('');
    if (!form.name.trim() || !form.email.trim() || !form.phone.trim()) return setError('Name, email, and phone number are required.');
    setSaving(true);
    try { await onSave({ ...form, id: member?.id }); }
    catch (issue) { setError(issue.message); setSaving(false); }
  }
  return (
    <Modal title={member ? 'Edit member' : 'Add a member'} description="Member details are used on loan records." onClose={onClose}>
      <form className="modal-form" onSubmit={submit}>
        <TextField autoFocus label="Full name" value={form.name} onChange={(value) => update('name', value)} maxLength={100} placeholder="Name" />
        <TextField label="Email address" type="email" value={form.email} onChange={(value) => update('email', value)} maxLength={120} placeholder="name@example.com" />
        <TextField label="Phone number" value={form.phone} onChange={(value) => update('phone', value)} maxLength={20} placeholder="Phone number" />
        {error && <div className="form-error"><CircleAlert size={16} />{error}</div>}
        <div className="modal-actions"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={saving}>{saving ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}{member ? 'Save changes' : 'Add member'}</Button></div>
      </form>
    </Modal>
  );
}

function LoanDialog({ options, onSave, onClose }) {
  const [userId, setUserId] = useState('');
  const [librarianId, setLibrarianId] = useState('');
  const [borrowDate, setBorrowDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState(() => {
    const date = new Date(); date.setDate(date.getDate() + 14);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  });
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  function toggle(id) { setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]); }
  async function submit(event) {
    event.preventDefault(); setError('');
    if (!userId || !librarianId || !borrowDate || !dueDate || !selected.length) return setError('Choose a member, a librarian, both dates, and at least one available item.');
    if (dueDate < borrowDate) return setError('Due date must be on or after the borrow date.');
    setSaving(true);
    try { await onSave({ userId: Number(userId), librarianId: Number(librarianId), borrowDate, dueDate, itemIds: selected }); }
    catch (issue) { setError(issue.message); setSaving(false); }
  }
  return (
    <Modal title="Create a loan" description="Choose who is borrowing, when it is due, and the items leaving the shelf." onClose={onClose} wide>
      <form className="modal-form" onSubmit={submit}>
        <div className="form-grid two-col">
          <label className="form-field"><span>Member</span><SelectField value={userId} onChange={setUserId} placeholder="Select a member" options={options.users.map((user) => ({ value: String(user.id), label: user.name }))} /></label>
          <label className="form-field"><span>Librarian</span><SelectField value={librarianId} onChange={setLibrarianId} placeholder="Select a librarian" options={options.librarians.map((person) => ({ value: String(person.id), label: person.name }))} /></label>
          <TextField label="Borrow date" type="date" value={borrowDate} onChange={setBorrowDate} />
          <TextField label="Due date" type="date" value={dueDate} onChange={setDueDate} min={borrowDate} />
        </div>
        <div className="item-picker-head"><div><strong>Available items</strong><span>Select one or more titles</span></div><span className="selection-count">{selected.length} selected</span></div>
        <div className="item-picker">
          {options.items.length ? options.items.map((item) => (
            <label key={item.id} className={`pick-item ${selected.includes(item.id) ? 'pick-item-selected' : ''}`}>
              <input type="checkbox" checked={selected.includes(item.id)} onChange={() => toggle(item.id)} />
              <span className="pick-check"><Check size={13} /></span>
              <BookOpen size={17} className="pick-book" />
              <span className="pick-copy"><strong>{item.title}</strong><small>Item #{item.id}</small></span>
            </label>
          )) : <EmptyState icon={BookOpen} title="No available items" detail="Return an open loan before creating another." />}
        </div>
        {error && <div className="form-error"><CircleAlert size={16} />{error}</div>}
        <div className="modal-actions"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={saving || !options.items.length}>{saving ? <LoaderCircle size={16} className="spin" /> : <ArrowLeftRight size={16} />}Create loan</Button></div>
      </form>
    </Modal>
  );
}

function FineDialog({ options, onSave, onClose }) {
  const [loanId, setLoanId] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  async function submit(event) {
    event.preventDefault(); setError('');
    const parsed = Number(value);
    if (!loanId || !Number.isFinite(parsed) || parsed <= 0) return setError('Select a loan and enter an amount greater than zero.');
    setSaving(true);
    try { await onSave({ loanId: Number(loanId), amount: parsed }); }
    catch (issue) { setError(issue.message); setSaving(false); }
  }
  return (
    <Modal title="Add a fine" description="Each loan can have one fine. New fines start as unpaid." onClose={onClose}>
      <form className="modal-form" onSubmit={submit}>
        <label className="form-field"><span>Loan without a fine</span><SelectField value={loanId} onChange={setLoanId} placeholder="Choose a loan" options={options.map((loan) => ({ value: String(loan.id), label: `#${loan.id} · ${loan.member} · due ${formatDate(loan.dueDate)}` }))} /></label>
        <TextField label="Amount" type="number" min="0.01" max="999999.99" step="0.01" value={value} onChange={setValue} placeholder="0.00" />
        {error && <div className="form-error"><CircleAlert size={16} />{error}</div>}
        <div className="modal-actions"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={saving || !options.length}>{saving ? <LoaderCircle size={16} className="spin" /> : <BadgeDollarSign size={16} />}Add fine</Button></div>
      </form>
    </Modal>
  );
}

function ConfirmDialog({ title, description, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function confirm() {
    setBusy(true); setError('');
    try { await onConfirm(); }
    catch (issue) { setError(issue.message || 'The record could not be deleted.'); setBusy(false); }
  }
  return (
    <Modal title={title} description={description} onClose={busy ? () => {} : onClose}>
      <div className="confirm-copy"><div className="confirm-icon"><CircleAlert size={20} /></div><p>This action removes linked records as required by the database relationships.</p></div>
      {error && <div className="form-error confirm-error"><CircleAlert size={16} />{error}</div>}
      <div className="modal-actions"><Button type="button" disabled={busy} onClick={onClose}>Keep record</Button><Button type="button" variant="danger" disabled={busy} onClick={confirm}>{busy ? <LoaderCircle size={16} className="spin" /> : <Trash2 size={16} />}Delete</Button></div>
    </Modal>
  );
}

function Metric({ label, value, icon: Icon, detail }) {
  return (
    <div className="metric">
      <span className="metric-icon"><Icon size={18} /></span>
      <div className="metric-copy"><span>{label}</span><strong>{value ?? '—'}</strong></div>
      <small>{detail}</small>
    </div>
  );
}

function Toolbar({ children }) { return <div className="table-toolbar">{children}</div>; }

function BooksPage({ data, loading, search, setSearch, typeFilter, setTypeFilter, onAdd, onEdit, onDelete, refresh }) {
  const filtered = data.items.filter((item) => {
    const matchesText = `${item.title} ${item.type} ${item.id}`.toLowerCase().includes(search.toLowerCase());
    return matchesText && (!typeFilter || String(item.typeId) === typeFilter);
  });
  const overview = data.overview || {};
  return (
    <>
      <PageHeading page="books" action={<Button variant="primary" onClick={onAdd}><Plus size={17} />Add item</Button>} />
      <div className="metric-strip">
        <Metric label="Collection" value={overview.itemCount ?? data.items.length} icon={BookOpenText} detail="catalogued items" />
        <Metric label="Members" value={overview.memberCount ?? data.members.length} icon={UsersRound} detail="registered readers" />
        <Metric label="On loan" value={overview.openLoanCount ?? 0} icon={ArrowLeftRight} detail="currently away" />
        <div className="collection-note"><span className="note-mark"><LibraryBig size={18} /></span><div><strong>Good records make good lending.</strong><span>Keep each title and type up to date.</span></div></div>
      </div>
      <section className="content-panel">
        <Toolbar>
          <SearchField value={search} onChange={setSearch} placeholder="Search by title, type or item number" />
          <div className="toolbar-select"><Filter size={15} /><SelectField value={typeFilter} onChange={setTypeFilter} placeholder="All types" options={data.types.map((type) => ({ value: String(type.id), label: type.name }))} /></div>
          <span className="result-count">{filtered.length} {filtered.length === 1 ? 'item' : 'items'}</span>
          <Button size="small" className="refresh-button" aria-label="Refresh items" title="Refresh items" onClick={refresh}><RefreshCw size={15} /></Button>
        </Toolbar>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Title</th><th>Type</th><th>Circulation</th><th className="th-actions">Actions</th></tr></thead>
            <tbody>
              {loading ? <TableEmptyRows columns={4} title="Loading the catalogue" detail="Fetching current titles and types." icon={LoaderCircle} /> : filtered.length ? filtered.map((item) => (
                <tr key={item.id}>
                  <td><div className="title-cell"><span className="book-symbol"><BookOpen size={18} /></span><span className="cell-copy"><strong>{item.title}</strong><small>Item {String(item.id).padStart(4, '0')}</small></span></div></td>
                  <td><span className="type-label">{item.type}</span></td>
                  <td><StatusPill status={item.status} /></td>
                  <td><RowActions label={item.title} onEdit={() => onEdit(item)} onDelete={() => onDelete(item)} /></td>
                </tr>
              )) : <TableEmptyRows columns={4} title={search || typeFilter ? 'No matching titles' : 'The catalogue is ready for its first title'} detail={search || typeFilter ? 'Try another title or clear the type filter.' : 'Add a book, journal, or other item to begin.'} icon={BookOpenText} action={!search && !typeFilter && <Button size="small" variant="secondary" onClick={onAdd}><Plus size={15} />Add an item</Button>} />}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function MembersPage({ data, loading, search, setSearch, onAdd, onEdit, onDelete, refresh }) {
  const filtered = data.members.filter((member) => `${member.name} ${member.email} ${member.phone} ${member.id}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <>
      <PageHeading page="members" action={<Button variant="primary" onClick={onAdd}><Plus size={17} />Add member</Button>} />
      <section className="content-panel page-panel">
        <Toolbar><SearchField value={search} onChange={setSearch} placeholder="Search name, email or phone" /><span className="result-count">{filtered.length} members</span><Button size="small" aria-label="Refresh members" title="Refresh members" onClick={refresh}><RefreshCw size={15} /></Button></Toolbar>
        <div className="table-scroll"><table className="data-table">
          <thead><tr><th>Member</th><th>Email address</th><th>Phone number</th><th className="th-actions">Actions</th></tr></thead>
          <tbody>{loading ? <TableEmptyRows columns={4} title="Loading members" detail="Fetching the member list." icon={UsersRound} /> : filtered.length ? filtered.map((member) => (
            <tr key={member.id}>
              <td><div className="member-cell"><span className="avatar">{initials(member.name)}</span><span className="cell-copy"><strong>{member.name}</strong><small>Member {String(member.id).padStart(4, '0')}</small></span></div></td>
              <td><span className="contact-link"><Mail size={14} />{member.email}</span></td>
              <td className="phone-cell">{member.phone}</td>
              <td><RowActions label={member.name} onEdit={() => onEdit(member)} onDelete={() => onDelete(member)} /></td>
            </tr>
          )) : <TableEmptyRows columns={4} title={search ? 'No matching members' : 'No members yet'} detail={search ? 'Try a different name or clear the search.' : 'Add members to connect people with their loans.'} icon={UsersRound} action={!search && <Button size="small" variant="secondary" onClick={onAdd}><Plus size={15} />Add member</Button>} />}</tbody>
        </table></div>
      </section>
    </>
  );
}

function LoansPage({ data, loading, search, setSearch, statusFilter, setStatusFilter, onAdd, onReturn, refresh }) {
  const today = todayISO();
  const filtered = data.loans.filter((loan) => {
    const status = loan.returnDate ? 'Returned' : loan.dueDate < today ? 'Overdue' : 'Open';
    return `${loan.member} ${loan.librarian} ${loan.items} ${loan.id}`.toLowerCase().includes(search.toLowerCase()) && (!statusFilter || status === statusFilter);
  });
  return (
    <>
      <PageHeading page="loans" action={<Button variant="primary" onClick={onAdd}><Plus size={17} />Create loan</Button>} />
      <section className="content-panel page-panel">
        <Toolbar><SearchField value={search} onChange={setSearch} placeholder="Search member, item or loan number" /><div className="toolbar-select"><Filter size={15} /><SelectField value={statusFilter} onChange={setStatusFilter} placeholder="All statuses" options={['Open', 'Overdue', 'Returned'].map((value) => ({ value, label: value }))} /></div><span className="result-count">{filtered.length} loans</span><Button size="small" title="Refresh loans" aria-label="Refresh loans" onClick={refresh}><RefreshCw size={15} /></Button></Toolbar>
        <div className="table-scroll"><table className="data-table loan-table">
          <thead><tr><th>Member & items</th><th>Librarian</th><th>Borrowed</th><th>Due</th><th>Status</th><th className="th-actions">Action</th></tr></thead>
          <tbody>{loading ? <TableEmptyRows columns={6} title="Loading loans" detail="Fetching current and past loans." icon={ArrowLeftRight} /> : filtered.length ? filtered.map((loan) => {
            const status = loan.returnDate ? 'Returned' : loan.dueDate < today ? 'Overdue' : 'Open';
            return <tr key={loan.id}>
              <td><div className="loan-member"><span className="avatar avatar-small">{initials(loan.member)}</span><span className="cell-copy"><strong>{loan.member}</strong><small>{loan.items || 'No item details'} · #{loan.id}</small></span></div></td>
              <td>{loan.librarian}</td><td className="date-cell">{formatDate(loan.borrowDate)}</td><td className="date-cell">{formatDate(loan.dueDate)}</td><td><StatusPill status={status} /></td>
              <td>{status !== 'Returned' ? <Button size="small" variant="secondary" onClick={() => onReturn(loan)}>Return</Button> : <span className="returned-date">{formatDate(loan.returnDate)}</span>}</td>
            </tr>;
          }) : <TableEmptyRows columns={6} title={search || statusFilter ? 'No matching loans' : 'No loans recorded'} detail={search || statusFilter ? 'Change the search or status filter.' : 'Create a loan to see due dates and item circulation here.'} icon={ArrowLeftRight} action={!search && !statusFilter && <Button size="small" variant="secondary" onClick={onAdd}><Plus size={15} />Create a loan</Button>} />}</tbody>
        </table></div>
      </section>
    </>
  );
}

function FinesPage({ data, loading, search, setSearch, statusFilter, setStatusFilter, onAdd, onPaid, refresh }) {
  const filtered = data.fines.filter((fine) => `${fine.member} ${fine.loanId} ${fine.status} ${fine.amount}`.toLowerCase().includes(search.toLowerCase()) && (!statusFilter || fine.status === statusFilter));
  const unpaidTotal = data.fines.filter((fine) => fine.status === 'Unpaid').reduce((total, fine) => total + Number(fine.amount), 0);
  return (
    <>
      <PageHeading page="fines" action={<Button variant="primary" onClick={onAdd}><Plus size={17} />Add fine</Button>} />
      <div className="fine-summary"><span className="fine-summary-mark"><BadgeDollarSign size={20} /></span><div><span>Outstanding balance</span><strong>{amount(unpaidTotal)}</strong></div><span className="fine-summary-caption">{data.fines.filter((fine) => fine.status === 'Unpaid').length} unpaid {data.fines.filter((fine) => fine.status === 'Unpaid').length === 1 ? 'fine' : 'fines'}</span></div>
      <section className="content-panel page-panel">
        <Toolbar><SearchField value={search} onChange={setSearch} placeholder="Search member or loan number" /><div className="toolbar-select"><Filter size={15} /><SelectField value={statusFilter} onChange={setStatusFilter} placeholder="All statuses" options={['Unpaid', 'Paid'].map((value) => ({ value, label: value }))} /></div><span className="result-count">{filtered.length} fines</span><Button size="small" title="Refresh fines" aria-label="Refresh fines" onClick={refresh}><RefreshCw size={15} /></Button></Toolbar>
        <div className="table-scroll"><table className="data-table">
          <thead><tr><th>Member & loan</th><th>Due date</th><th className="number-cell">Amount</th><th>Status</th><th className="th-actions">Action</th></tr></thead>
          <tbody>{loading ? <TableEmptyRows columns={5} title="Loading fines" detail="Fetching current fine records." icon={BadgeDollarSign} /> : filtered.length ? filtered.map((fine) => (
            <tr key={fine.id}><td><div className="cell-copy"><strong>{fine.member}</strong><small>Loan #{fine.loanId} · Fine #{fine.id}</small></div></td><td className="date-cell">{formatDate(fine.dueDate)}</td><td className="number-cell amount-cell">{amount(fine.amount)}</td><td><StatusPill status={fine.status} /></td><td>{fine.status === 'Unpaid' ? <Button size="small" variant="secondary" onClick={() => onPaid(fine)}><Check size={14} />Mark paid</Button> : <span className="paid-note"><CircleCheck size={15} />Settled</span>}</td></tr>
          )) : <TableEmptyRows columns={5} title={search || statusFilter ? 'No matching fines' : 'No fines to review'} detail={search || statusFilter ? 'Change the search or payment filter.' : 'Add a fine to a loan that does not already have one.'} icon={BadgeDollarSign} action={!search && !statusFilter && <Button size="small" variant="secondary" onClick={onAdd}><Plus size={15} />Add a fine</Button>} />}</tbody>
        </table></div>
      </section>
    </>
  );
}

function ReportsPage({ data, loading, search, setSearch, selectedReport, setSelectedReport, onRun }) {
  const columns = data.report?.columns || [];
  const rows = data.report?.rows || [];
  const visibleRows = rows.filter((row) => Object.values(row).join(' ').toLowerCase().includes(search.toLowerCase()));
  return (
    <>
      <PageHeading page="reports" action={<Button variant="primary" onClick={onRun} disabled={!selectedReport || loading}><FileBarChart2 size={17} />Run report</Button>} />
      <section className="report-layout">
        <aside className="report-list-panel">
          <div className="report-list-heading"><span>REPORT LIBRARY</span><span>{data.reports.length.toString().padStart(2, '0')}</span></div>
          <div className="report-list">
            {data.reports.map((report, index) => (
              <button type="button" key={report.id} className={`report-choice ${selectedReport === report.id ? 'report-choice-active' : ''}`} onClick={() => setSelectedReport(report.id)}>
                <span className="report-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="report-choice-copy"><strong>{report.name}</strong><small>{report.description}</small></span>
                <ChevronDown size={14} className="report-choice-arrow" />
              </button>
            ))}
          </div>
        </aside>
        <div className="report-results content-panel">
          <div className="report-results-head">
            <div><span className="eyebrow">QUERY RESULTS</span><h2>{data.reports.find((item) => item.id === selectedReport)?.name || 'Choose a report'}</h2><p>{data.reports.find((item) => item.id === selectedReport)?.description || 'Select a saved query to explore the library data.'}</p></div>
            <div className="report-count"><strong>{loading ? '…' : visibleRows.length}</strong><span>rows</span></div>
          </div>
          {data.report && <Toolbar><SearchField value={search} onChange={setSearch} placeholder="Filter report results" /><span className="result-count">{visibleRows.length} rows</span></Toolbar>}
          <div className="report-table-wrap">
            {loading ? <div className="table-empty"><LoaderCircle className="spin" size={22} />Running the query…</div> : data.report ? visibleRows.length ? (
              <div className="table-scroll"><table className="data-table report-table"><thead><tr>{columns.map((column) => <th key={column} className={/amount|unpaid|count|items|loan.?id|user.?id/i.test(column) ? 'number-cell' : ''}>{column.replaceAll('_', ' ')}</th>)}</tr></thead><tbody>{visibleRows.map((row, index) => <tr key={index}>{columns.map((column) => <td key={column} className={/amount|unpaid|count|items|loan.?id|user.?id/i.test(column) ? 'number-cell' : ''}>{row[column] instanceof Date ? formatDate(row[column]) : row[column] === null ? '—' : String(row[column])}</td>)}</tr>)}</tbody></table></div>
            ) : <EmptyState icon={FileBarChart2} title="No rows match this view" detail={search ? 'Clear the filter to see the full report.' : 'This query returned no records for the current database state.'} /> : <EmptyState icon={FileBarChart2} title="A useful view is one click away" detail="Choose a report from the library and run it to inspect the results." />}
          </div>
        </div>
      </section>
    </>
  );
}

export default function App() {
  const [page, setPage] = useState('books');
  const [data, setData] = useState(EMPTY_DATA);
  const [connection, setConnection] = useState('connecting');
  const [connectionError, setConnectionError] = useState('');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedReport, setSelectedReport] = useState('available-items');
  const [dialog, setDialog] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, kind = 'success') => {
    setToast({ message, kind, key: Date.now() });
  }, []);

  const refreshOverview = useCallback(async () => {
    const overview = await window.shelfline.overview();
    setData((current) => ({ ...current, overview }));
  }, []);

  const refreshPage = useCallback(async (target) => {
    setLoading(true);
    try {
      if (target === 'books') {
        const [items, types] = await Promise.all([window.shelfline.getItems(), window.shelfline.getTypes()]);
        setData((current) => ({ ...current, items, types }));
      } else if (target === 'members') {
        const members = await window.shelfline.getMembers();
        setData((current) => ({ ...current, members }));
      } else if (target === 'loans') {
        const [loans, loanOptions] = await Promise.all([window.shelfline.getLoans(), window.shelfline.getLoanOptions()]);
        setData((current) => ({ ...current, loans, loanOptions }));
      } else if (target === 'fines') {
        const [fines, fineOptions] = await Promise.all([window.shelfline.getFines(), window.shelfline.getFineOptions()]);
        setData((current) => ({ ...current, fines, fineOptions }));
      } else if (target === 'reports') {
        const reports = await window.shelfline.getReports();
        setData((current) => ({ ...current, reports }));
      }
      await refreshOverview();
      setConnection('connected');
      setConnectionError('');
    } catch (error) {
      setConnection('error');
      setConnectionError(error.message || 'Could not load the embedded LibraryDB copy.');
    } finally {
      setLoading(false);
    }
  }, [refreshOverview]);

  const connect = useCallback(async () => {
    setConnection('connecting');
    setConnectionError('');
    try {
      const status = await window.shelfline.connect();
      setConnection('connected');
      setData((current) => ({ ...current, overview: status }));
    } catch (error) {
      setConnection('error');
      setConnectionError(error.message || 'Could not load the embedded LibraryDB copy.');
    }
  }, []);

  useEffect(() => { void connect(); }, [connect]);
  useEffect(() => {
    setSearch(''); setStatusFilter(''); setTypeFilter('');
    if (connection === 'connected') void refreshPage(page);
  }, [page, connection, refreshPage]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); document.querySelector('.search-field input')?.focus();
      }
      if (event.altKey && /^[1-5]$/.test(event.key)) {
        event.preventDefault(); setPage(NAV[Number(event.key) - 1].id);
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  const currentLabel = useMemo(() => PAGE_COPY[page].title, [page]);

  async function finishMutation(action, message, refreshTarget = page) {
    try {
      await action();
      setDialog(null);
      await refreshPage(refreshTarget);
      notify(message);
    } catch (error) {
      setDialog((current) => current ? { ...current, error: error.message } : current);
      notify(error.message || 'The action could not be completed.', 'error');
      throw error;
    }
  }

  function openDelete(kind, record) {
    const nouns = { item: 'item', member: 'member' };
    setDialog({ kind: 'delete', entity: kind, record, title: `Delete ${nouns[kind]}`, description: `Delete “${kind === 'item' ? record.title : record.name}”? This cannot be undone.` });
  }

  async function runReport() {
    setLoading(true);
    try {
      const report = await window.shelfline.runReport(selectedReport);
      setData((current) => ({ ...current, report }));
      setSearch('');
      setConnection('connected');
      setConnectionError('');
    } catch (error) {
      setConnectionError(error.message || 'The report could not run.');
      setConnection('error');
    } finally { setLoading(false); }
  }

  async function returnLoan(loan) {
    try {
      await window.shelfline.returnLoan(loan.id);
      await refreshPage('loans');
      notify(`Loan #${loan.id} returned.`);
    } catch (error) { notify(error.message, 'error'); }
  }

  async function payFine(fine) {
    try {
      await window.shelfline.markFinePaid(fine.id);
      await refreshPage('fines');
      notify(`Fine #${fine.id} marked paid.`);
    } catch (error) { notify(error.message, 'error'); }
  }

  async function confirmDelete() {
    const { entity, record } = dialog;
    const action = entity === 'item' ? () => window.shelfline.deleteItem(record.id) : () => window.shelfline.deleteMember(record.id);
    await finishMutation(action, `${entity === 'item' ? 'Item' : 'Member'} deleted.`);
  }

  let pageContent;
  if (page === 'books') pageContent = <BooksPage data={data} loading={loading} search={search} setSearch={setSearch} typeFilter={typeFilter} setTypeFilter={setTypeFilter} onAdd={() => setDialog({ kind: 'item' })} onEdit={(item) => setDialog({ kind: 'item', record: item })} onDelete={(item) => openDelete('item', item)} refresh={() => refreshPage('books')} />;
  if (page === 'members') pageContent = <MembersPage data={data} loading={loading} search={search} setSearch={setSearch} onAdd={() => setDialog({ kind: 'member' })} onEdit={(member) => setDialog({ kind: 'member', record: member })} onDelete={(member) => openDelete('member', member)} refresh={() => refreshPage('members')} />;
  if (page === 'loans') pageContent = <LoansPage data={data} loading={loading} search={search} setSearch={setSearch} statusFilter={statusFilter} setStatusFilter={setStatusFilter} onAdd={() => setDialog({ kind: 'loan' })} onReturn={returnLoan} refresh={() => refreshPage('loans')} />;
  if (page === 'fines') pageContent = <FinesPage data={data} loading={loading} search={search} setSearch={setSearch} statusFilter={statusFilter} setStatusFilter={setStatusFilter} onAdd={() => setDialog({ kind: 'fine' })} onPaid={payFine} refresh={() => refreshPage('fines')} />;
  if (page === 'reports') pageContent = <ReportsPage data={data} loading={loading} search={search} setSearch={setSearch} selectedReport={selectedReport} setSelectedReport={setSelectedReport} onRun={runReport} />;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup"><span className="brand-mark"><LibraryBig size={22} strokeWidth={1.8} /></span><span className="brand-name">Shelfline<small>LIBRARY DESK</small></span></div>
        <div className="side-caption">WORKSPACE</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {NAV.map(({ id, label, icon: Icon }, index) => (
            <button type="button" key={id} className={`nav-link ${page === id ? 'nav-active' : ''}`} aria-current={page === id ? 'page' : undefined} onClick={() => setPage(id)}>
              <Icon size={18} strokeWidth={page === id ? 2 : 1.8} /><span>{label}</span><kbd>Alt {index + 1}</kbd>
            </button>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-card"><span className="sidebar-card-icon"><BookOpen size={17} /></span><div><strong>One collection</strong><span>Well kept, easy to lend.</span></div></div>
        <div className="sidebar-bottom"><span className={`connection-light connection-${connection}`} /><div><strong>{connection === 'connected' ? 'Local copy ready' : connection === 'connecting' ? 'Loading copy' : 'Copy unavailable'}</strong><span>Embedded data · {data.overview?.databaseName || 'LibraryDB'}</span></div><button type="button" className="tiny-refresh" onClick={connect} aria-label="Reload embedded library data" title="Reload copy"><RotateCcw size={14} /></button></div>
      </aside>

      <main className="main-workspace">
        <header className="topbar">
          <div className="crumb"><span>Library</span><span className="crumb-slash">/</span><strong>{currentLabel}</strong></div>
          <div className="topbar-tools"><div className="connection-chip"><span className={`connection-light connection-${connection}`} />{connection === 'connected' ? 'Embedded copy ready' : connection === 'connecting' ? 'Loading library copy…' : 'Library copy issue'}</div><span className="topbar-divider" /><span className="today-label"><CalendarDays size={15} />{new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date())}</span></div>
        </header>
        <div className="page-content" key={page}>
          {connectionError && <div className={`connection-banner ${connection === 'error' ? 'banner-error' : ''}`} role="alert"><span className="banner-icon"><CircleAlert size={17} /></span><div><strong>{connection === 'error' ? 'Could not load library copy' : 'Library copy message'}</strong><span>{connectionError}</span></div><Button size="small" onClick={connect}><RefreshCw size={14} />Try again</Button></div>}
          {pageContent}
          <footer className="page-footer"><span><span className="footer-mark" />Shelfline keeps your library in circulation.</span><span>Ctrl K to search · Alt 1–5 to move around</span></footer>
        </div>
      </main>

      {dialog?.kind === 'item' && <ItemDialog item={dialog.record} types={data.types} onClose={() => setDialog(null)} onSave={(payload) => finishMutation(() => window.shelfline.saveItem(payload), payload.id ? 'Item updated.' : 'Item added.', 'books')} />}
      {dialog?.kind === 'member' && <MemberDialog member={dialog.record} onClose={() => setDialog(null)} onSave={(payload) => finishMutation(() => window.shelfline.saveMember(payload), payload.id ? 'Member updated.' : 'Member added.', 'members')} />}
      {dialog?.kind === 'loan' && <LoanDialog options={data.loanOptions} onClose={() => setDialog(null)} onSave={(payload) => finishMutation(() => window.shelfline.createLoan(payload), 'Loan created.', 'loans')} />}
      {dialog?.kind === 'fine' && <FineDialog options={data.fineOptions} onClose={() => setDialog(null)} onSave={(payload) => finishMutation(() => window.shelfline.addFine(payload), 'Fine added.', 'fines')} />}
      {dialog?.kind === 'delete' && <ConfirmDialog title={dialog.title} description={dialog.description} onClose={() => setDialog(null)} onConfirm={confirmDelete} />}
      {toast && <div className={`toast toast-${toast.kind}`} role="status" key={toast.key}><span>{toast.kind === 'error' ? <CircleAlert size={17} /> : <CircleCheck size={17} />}</span>{toast.message}</div>}
    </div>
  );
}
