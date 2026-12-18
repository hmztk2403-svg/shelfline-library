const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const database = require('./database.cjs');

function loadLocalEnvironment() {
  const file = app.isPackaged
    ? path.join(process.resourcesPath, 'shelfline.env')
    : path.join(app.getAppPath(), '.env.local');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

function register(channel, handler) {
  ipcMain.handle(channel, (_event, ...args) => handler(...args));
}

function registerHandlers() {
  register('database:connect', database.connect);
  register('database:overview', database.getOverview);
  register('items:types', database.getTypes);
  register('items:list', database.getItems);
  register('items:save', database.saveItem);
  register('items:delete', database.deleteItem);
  register('members:list', database.getMembers);
  register('members:save', database.saveMember);
  register('members:delete', database.deleteMember);
  register('loans:list', database.getLoans);
  register('loans:options', database.getLoanOptions);
  register('loans:create', database.createLoan);
  register('loans:return', database.returnLoan);
  register('fines:list', database.getFines);
  register('fines:options', database.getFineOptions);
  register('fines:add', database.addFine);
  register('fines:mark-paid', database.markFinePaid);
  register('reports:list', database.listReports);
  register('reports:run', database.runReport);
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1060,
    minHeight: 700,
    backgroundColor: '#f4f6f8',
    title: 'Shelfline — Library',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.once('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    window.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
  return window;
}

loadLocalEnvironment();
Menu.setApplicationMenu(null);
registerHandlers();

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => { void database.close(); });
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
