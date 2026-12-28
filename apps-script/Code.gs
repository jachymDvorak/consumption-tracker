/**
 * Tracker: keeps the app's entries in this spreadsheet.
 *
 * Setup: run `setup` once, then Deploy > New deployment > Web app,
 * "Execute as: Me", "Who has access: Anyone". See the README.
 */

const ENTRY_COLUMNS = ['id', 'time', 'day', 'tracker', 'preset', 'amount', 'unit', 'updated'];
const SETTING_COLUMNS = ['type', 'tracker', 'name', 'amount', 'unit', 'note'];

/** Creates the tabs and the secret key. Running it again keeps both. */
function setup() {
  tab_('Entries', ENTRY_COLUMNS, 'A:E');
  tab_('Settings', SETTING_COLUMNS, 'A:C');
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('KEY')) props.setProperty('KEY', Utilities.getUuid());
  props.setProperty('SHEET', SpreadsheetApp.getActiveSpreadsheet().getId());
  showKey();
}

/** Prints the key to type into the app. */
function showKey() {
  console.log('Key for the app: ' + PropertiesService.getScriptProperties().getProperty('KEY'));
}

/** Makes a new key. The old one stops working at once. */
function changeKey() {
  PropertiesService.getScriptProperties().setProperty('KEY', Utilities.getUuid());
  showKey();
}

function doGet() {
  return ContentService.createTextOutput('The tracker script is running.');
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const request = JSON.parse(e.postData.contents);
    const key = PropertiesService.getScriptProperties().getProperty('KEY');
    if (!key || request.key !== key) return reply_({ ok: false, error: 'wrong key' });

    lock.waitLock(20000);
    const entries = tab_('Entries', ENTRY_COLUMNS, 'A:E');
    const settings = tab_('Settings', SETTING_COLUMNS, 'A:C');
    save_(entries, request.put || [], request.remove || []);
    if (request.seed && settings.getLastRow() < 2) append_(settings, SETTING_COLUMNS, request.seed);
    SpreadsheetApp.flush();

    const out = { ok: true, settings: read_(settings, SETTING_COLUMNS) };
    if (request.load) out.entries = read_(entries, ENTRY_COLUMNS);
    return reply_(out);
  } catch (error) {
    return reply_({ ok: false, error: String((error && error.message) || error) });
  } finally {
    lock.releaseLock();
  }
}

/** Overwrites entries that exist, adds the others, deletes removed ones. */
function save_(sheet, put, remove) {
  if (!put.length && !remove.length) return;
  const last = sheet.getLastRow();
  const rows = {};
  if (last > 1) sheet.getRange(2, 1, last - 1, 1).getValues().forEach(function (r, i) { rows[r[0]] = i + 2; });

  const added = [];
  put.forEach(function (entry) {
    if (rows[entry.id]) sheet.getRange(rows[entry.id], 1, 1, ENTRY_COLUMNS.length).setValues([cells_(ENTRY_COLUMNS, entry)]);
    else added.push(entry);
  });
  append_(sheet, ENTRY_COLUMNS, added);

  // From the bottom up, so the remaining row numbers stay right.
  remove.map(function (id) { return rows[id]; }).filter(Boolean)
    .sort(function (a, b) { return b - a; })
    .forEach(function (row) { sheet.deleteRow(row); });
}

function append_(sheet, columns, items) {
  if (!items.length) return;
  const start = sheet.getLastRow() + 1;
  const missing = start + items.length - 1 - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing + 500);
  sheet.getRange(start, 1, items.length, columns.length)
    .setValues(items.map(function (item) { return cells_(columns, item); }));
}

function cells_(columns, item) {
  return columns.map(function (c) {
    const v = item[c];
    if (v === undefined || v === null) return '';
    // Never let text turn into a formula.
    return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
  });
}

function read_(sheet, columns) {
  const last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, columns.length).getValues()
    .filter(function (r) { return r.join('') !== ''; })
    .map(function (r) {
      const item = {};
      columns.forEach(function (c, i) { item[c] = r[i]; });
      return item;
    });
}

function tab_(name, columns, textColumns) {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET');
  const file = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  let sheet = file.getSheetByName(name);
  if (!sheet) {
    sheet = file.insertSheet(name);
    // Plain text, so Sheets does not rewrite days and times in its own format.
    sheet.getRange(textColumns).setNumberFormat('@');
    sheet.getRange(1, 1, 1, columns.length).setValues([columns]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function reply_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
