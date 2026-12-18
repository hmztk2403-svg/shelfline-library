const methods = [
  'connect', 'overview', 'getTypes', 'getItems', 'saveItem', 'deleteItem',
  'getMembers', 'saveMember', 'deleteMember', 'getLoans', 'getLoanOptions',
  'createLoan', 'returnLoan', 'getFines', 'getFineOptions', 'addFine',
  'markFinePaid', 'getReports', 'runReport',
];

export function createPreviewBridge() {
  return Object.freeze(Object.fromEntries(methods.map((method) => [method, async (...args) => {
    const response = await fetch(`/__shelfline/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'The database request failed.');
    return result.value;
  }])));
}
