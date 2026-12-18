const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('shelfline', Object.freeze({
  connect: invoke('database:connect'),
  overview: invoke('database:overview'),
  getTypes: invoke('items:types'),
  getItems: invoke('items:list'),
  saveItem: invoke('items:save'),
  deleteItem: invoke('items:delete'),
  getMembers: invoke('members:list'),
  saveMember: invoke('members:save'),
  deleteMember: invoke('members:delete'),
  getLoans: invoke('loans:list'),
  getLoanOptions: invoke('loans:options'),
  createLoan: invoke('loans:create'),
  returnLoan: invoke('loans:return'),
  getFines: invoke('fines:list'),
  getFineOptions: invoke('fines:options'),
  addFine: invoke('fines:add'),
  markFinePaid: invoke('fines:mark-paid'),
  getReports: invoke('reports:list'),
  runReport: invoke('reports:run'),
}));
