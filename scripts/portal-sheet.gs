/**
 * Vive Libre client portal: the link between the "Vive Libre client portal" Google Sheet and the website.
 *
 * Paste this whole file into the sheet: Extensions > Apps Script, replacing what is there. Then
 * Deploy > New deployment > Web app, Execute as: Me, Who has access: Anyone. Send Alan the web app URL.
 *
 * The website asks this script for one page's data at a time, with a secret token, and shows only
 * what that person may see. Logins and passwords are never in the sheet: they stay on the website.
 *
 * It also:
 *   - adds partner introductions sent from a partner's portal page to the Introductions tab, and emails us;
 *   - fills in "Last updated" on the Clients, Partners or Partner prospects tab whenever one of their rows is edited;
 *   - adds a "Vive Libre" menu with "Add checklist for a client".
 */

const TOKEN = 'PASTE-TOKEN-HERE'; // the same value as PORTAL_SHEET_TOKEN on the website
const CACHE_SECONDS = 20;

// ---------- reading the sheet ----------

function tab_(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) return [];
  const values = sh.getDataRange().getDisplayValues();
  const head = (values.shift() || []).map(function (h) { return String(h).trim(); });
  return values
    .filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); })
    .map(function (r) {
      const o = {};
      head.forEach(function (h, i) { if (h) o[h] = String(r[i] == null ? '' : r[i]).trim(); });
      return o;
    });
}

function yes_(v) { return /^(yes|true|y)$/i.test(String(v || '').trim()); }
function same_(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }
function setting_(name) {
  const row = tab_('Lists').filter(function (r) { return same_(r['Setting'], name); })[0];
  return row ? row['Value'] : '';
}

// "Agreeing the purchase: offer accepted" -> label "Agreeing the purchase", note "Offer accepted"
function split_(text) {
  const t = String(text || '').trim();
  const i = t.indexOf(': ');
  if (i < 1 || i > 40) return { label: '', note: t };
  const note = t.slice(i + 2);
  return { label: t.slice(0, i), note: note.charAt(0).toUpperCase() + note.slice(1) };
}
function stageName_(stage) { return String(stage || '').replace(/^\d+\.\s*/, ''); }

// ---------- what each person may see ----------

function clientView_(id) {
  const c = tab_('Clients').filter(function (r) { return same_(r['Username'], id); })[0];
  if (!c) return { error: 'not_found' };
  if (!yes_(c['Portal access'])) return { error: 'paused' };
  const mine = function (r) { return same_(r['Client'], id); };
  return {
    view: 'client',
    username: c['Username'],
    greeting: c['Greeting'] || c['Client name'],
    stage: c['Stage'],
    stageNote: c['Stage note (client sees)'],
    lastUpdated: c['Last updated'],
    stages: tab_('Lists').filter(function (r) { return r['Stage']; })
      .map(function (r) { return { name: r['Stage'], text: r['What it means (client sees)'] }; }),
    tasks: tab_('Tasks').filter(mine).map(function (r) {
      return { for: r['For'], task: r['Task'], status: r['Status'], when: r['When or note'] };
    }),
    shortlist: tab_('Shortlist').filter(mine).map(function (r) {
      return { home: r['Home'], price: r['Price'], details: r['Details'], note: r['Our note'], status: r['Status'], photo: r['Photo'], video: r['Video'] };
    }),
    visit: {
      heading: c['Visit heading'],
      note: c['Visit note'],
      rows: tab_('Visit plan').filter(mine).map(function (r) { return { when: r['When'], what: r['What'], with: r['With'] }; })
    },
    drive: c['Drive folder link'],
    documents: tab_('Documents').filter(function (r) { return same_(r['For'], id); })
      .map(function (r) { return { title: r['Title'], description: r['Description'], link: r['Link'] }; }),
    contacts: tab_('Contacts').filter(function (r) { return mine(r) && yes_(r['Show to client']); })
      .map(function (r) { return { role: r['Role'], name: r['Name and firm'], phone: r['Phone'], email: r['Email'] }; })
  };
}

function introForPartner_(i, clients) {
  const share = yes_(i['Client agreed to share']);
  let label = '';
  let note = '';
  const typed = split_(i['Status for partner']);
  if (share && i['Client username']) {
    const c = clients.filter(function (r) { return same_(r['Username'], i['Client username']); })[0];
    if (c && yes_(c['Partner can see progress'])) {
      label = stageName_(c['Stage']);
      note = c['Update for partner'];
    }
  }
  if (typed.label || typed.note) { label = typed.label || label; note = typed.note || note; }
  if (yes_(i['Completed'])) label = 'Completed';
  if (!label) label = yes_(i['Instructed us']) ? 'Instructed us' : 'Introduced';
  return {
    client: i['Client name'],
    area: i['Area'],
    introduced: i['Introduced'],
    registered: i['Registered'],
    status: label,
    note: note,
    fee: i['Fee status'],
    feePaidOn: i['Fee paid on']
  };
}

function partnerView_(id) {
  const p = tab_('Partners').filter(function (r) { return same_(r['Username'], id); })[0];
  if (!p) return { error: 'not_found' };
  if (!yes_(p['Portal access'])) return { error: 'paused' };
  const clients = tab_('Clients');
  const intros = tab_('Introductions').filter(function (r) { return same_(r['Partner'], id); });
  return {
    view: 'partner',
    username: p['Username'],
    business: p['Business'],
    greeting: p['Greeting'] || p['Contact name'] || p['Business'],
    lastUpdated: p['Last updated'],
    agreementSigned: p['Agreement signed'],
    referralFee: p['Referral fee (partner sees)'],
    drive: p['Drive folder link'],
    stats: {
      introductions: intros.length,
      instructed: intros.filter(function (r) { return yes_(r['Instructed us']); }).length,
      completed: intros.filter(function (r) { return yes_(r['Completed']); }).length,
      feesPaid: intros.filter(function (r) { return same_(r['Fee status'], 'Paid'); }).length
    },
    introductions: intros.map(function (i) { return introForPartner_(i, clients); }).reverse(),
    documents: tab_('Documents').filter(function (r) { return same_(r['For'], id); })
      .map(function (r) { return { title: r['Title'], description: r['Description'], link: r['Link'] }; })
  };
}

function teamClientView_(id) {
  const c = tab_('Clients').filter(function (r) { return same_(r['Username'], id); })[0];
  if (!c) return { error: 'not_found' };
  const mine = function (r) { return same_(r['Client'], id); };
  const notes = { Record: [], Fees: [], 'Discovery call': [] };
  tab_('Client notes').filter(mine).forEach(function (r) {
    const k = r['Section'] || 'Record';
    (notes[k] = notes[k] || []).push({ topic: r['Topic'], notes: r['Notes'] });
  });
  const doneWhen = {};
  tab_('Lists').forEach(function (r) { if (r['Step']) doneWhen[r['Step']] = { stage: r['Client stage'], doneWhen: r['Done when'] }; });
  const steps = [];
  tab_('Checklist').filter(mine).forEach(function (r) {
    let s = steps.filter(function (x) { return x.step === r['Step']; })[0];
    if (!s) { s = { step: r['Step'], stage: (doneWhen[r['Step']] || {}).stage || '', doneWhen: (doneWhen[r['Step']] || {}).doneWhen || '', items: [] }; steps.push(s); }
    s.items.push({ item: r['Item'], done: yes_(r['Done']), note: r['Note'] });
  });
  const partner = c['Introduced by (partner username)'];
  const p = partner ? tab_('Partners').filter(function (r) { return same_(r['Username'], partner); })[0] : null;
  return {
    view: 'teamclient',
    sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl(),
    client: c,
    partnerBusiness: p ? p['Business'] : '',
    notes: notes,
    checklist: steps,
    tasks: tab_('Tasks').filter(mine),
    shortlist: tab_('Shortlist').filter(mine),
    visit: tab_('Visit plan').filter(mine),
    documents: tab_('Documents').filter(function (r) { return same_(r['For'], id); }),
    contacts: tab_('Contacts').filter(mine),
    registrations: tab_('Agent registrations').filter(mine),
    introductions: tab_('Introductions').filter(function (r) { return same_(r['Client username'], id); }),
    log: tab_('Contact log').filter(function (r) { return same_(r['Client or partner'], id); })
  };
}

function teamView_() {
  const clients = tab_('Clients');
  const partners = tab_('Partners');
  const name = function (u) {
    const c = clients.filter(function (r) { return same_(r['Username'], u); })[0];
    return c ? c['Client name'] : u;
  };
  return {
    view: 'team',
    sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl(),
    clients: clients,
    partners: partners.map(function (p) {
      const n = {};
      Object.keys(p).forEach(function (k) { n[k] = p[k]; });
      return n;
    }),
    registrations: tab_('Agent registrations').map(function (r) { r['Client name'] = name(r['Client']); return r; }),
    introductions: tab_('Introductions'),
    prospects: tab_('Partner prospects'),
    prospectStages: tab_('Lists').filter(function (r) { return r['Prospect stage']; })
      .map(function (r) { return { name: r['Prospect stage'], text: r['What it means'] }; }),
    log: tab_('Contact log').slice(0, 200)
  };
}

// ---------- web app ----------

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const q = (e && e.parameter) || {};
  if (!TOKEN || TOKEN === 'PASTE-TOKEN-HERE' || q.token !== TOKEN) return out_({ error: 'denied' });
  const view = String(q.view || '');
  const id = String(q.id || '').toLowerCase();
  const cache = CacheService.getScriptCache();
  const key = [cache.get('v') || '0', view, id].join(':');
  const hit = cache.get(key);
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  let data;
  if (view === 'client') data = clientView_(id);
  else if (view === 'partner') data = partnerView_(id);
  else if (view === 'teamclient') data = teamClientView_(id);
  else if (view === 'team') data = teamView_();
  else data = { error: 'unknown_view' };
  const text = JSON.stringify(data);
  if (text.length < 90000) cache.put(key, text, CACHE_SECONDS);
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

// A partner sends an introduction from their portal page.
function doPost(e) {
  const q = (e && e.parameter) || {};
  if (!TOKEN || TOKEN === 'PASTE-TOKEN-HERE' || q.token !== TOKEN) return out_({ error: 'denied' });
  if (q.action !== 'introduce') return out_({ error: 'unknown_action' });
  const cut = function (v, n) { return String(v || '').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').trim().slice(0, n || 300); };
  const partner = cut(q.partner, 40).toLowerCase();
  const p = tab_('Partners').filter(function (r) { return same_(r['Username'], partner); })[0];
  if (!p || !yes_(p['Portal access'])) return out_({ error: 'denied' });
  const client = cut(q.client_name, 120);
  if (!client) return out_({ error: 'missing' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Introductions');
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const row = head.map(function () { return ''; });
    const put = function (h, v) { const i = head.indexOf(h); if (i >= 0) row[i] = v; };
    put('Partner', partner);
    put('Client name', client);
    put('Area', cut(q.area, 120));
    put('Introduced', new Date());
    put('Client agreed to share', q.share === 'yes' ? 'Yes' : 'No');
    put('Instructed us', 'No');
    put('Completed', 'No');
    put('Status for partner', 'Received: we will register it with you in writing within two working days');
    put('Fee status', 'If they buy with us');
    put('Notes (team only)', 'Sent from the partner page. Contact: ' + cut(q.contact, 200) + (q.notes ? '. Notes: ' + cut(q.notes, 1000) : ''));
    sh.appendRow(row);
    touch_('Partners', [partner]);
  } finally {
    lock.releaseLock();
  }
  bust_();
  const to = setting_('Notify new introductions to');
  if (to) {
    try {
      MailApp.sendEmail(to, 'New introduction from ' + (p['Business'] || partner) + ': ' + client,
        (p['Business'] || partner) + ' has introduced a client through their portal page.\n\n' +
        'Client: ' + client + '\nArea: ' + cut(q.area, 120) + '\nContact: ' + cut(q.contact, 200) +
        '\nHappy for the partner to see progress: ' + (q.share === 'yes' ? 'Yes' : 'No') +
        (q.notes ? '\nNotes: ' + cut(q.notes, 1000) : '') +
        '\n\nRegister the introduction with the partner in writing within two working days, then fill in the "Registered" date on the Introductions tab:\n' +
        SpreadsheetApp.getActiveSpreadsheet().getUrl());
    } catch (err) { /* the row is saved either way */ }
  }
  return out_({ ok: true });
}

// ---------- keeping "Last updated" right ----------

function bust_() {
  try { CacheService.getScriptCache().put('v', String(Date.now()), 21600); } catch (err) { /* ignore */ }
}

function touch_(tabName, usernames) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tabName);
  if (!sh || !usernames.length) return;
  const values = sh.getDataRange().getValues();
  const col = values[0].indexOf('Last updated');
  if (col < 0) return;
  const today = new Date();
  for (let r = 1; r < values.length; r++) {
    if (usernames.some(function (u) { return same_(values[r][0], u); })) sh.getRange(r + 1, col + 1).setValue(today);
  }
}

const BY_CLIENT = {
  'Tasks': 'Client', 'Shortlist': 'Client', 'Visit plan': 'Client', 'Contacts': 'Client', 'Client notes': 'Client',
  'Checklist': 'Client', 'Agent registrations': 'Client', 'Documents': 'For'
};

function onEdit(e) {
  bust_();
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  const name = sh.getName();
  const first = e.range.getRow();
  const n = e.range.getNumRows();
  if (first + n - 1 < 2) return;
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  if (name === 'Clients' || name === 'Partners' || name === 'Partner prospects') {
    const col = head.indexOf('Last updated') + 1;
    if (col > 0 && !(e.range.getColumn() <= col && e.range.getLastColumn() >= col && n === 1)) {
      const start = Math.max(first, 2);
      sh.getRange(start, col, first + n - start, 1).setValue(new Date());
    }
    return;
  }
  const key = name === 'Introductions' ? 'Partner' : BY_CLIENT[name];
  if (!key) return;
  const col = head.indexOf(key);
  if (col < 0) return;
  const start = Math.max(first, 2);
  const who = sh.getRange(start, col + 1, first + n - start, 1).getValues()
    .map(function (r) { return String(r[0] || '').trim(); }).filter(String);
  if (!who.length) return;
  if (name === 'Introductions') { touch_('Partners', who); return; }
  touch_('Clients', who);
  if (name === 'Documents') touch_('Partners', who);
}

// ---------- menu ----------

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Vive Libre')
    .addItem('Add checklist for a client', 'addChecklist')
    .addToUi();
}

function addChecklist() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt('Add checklist for a client', 'The client\'s username, as on the Clients tab:', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const id = res.getResponseText().trim().toLowerCase();
  if (!tab_('Clients').some(function (r) { return same_(r['Username'], id); })) {
    ui.alert('There is no client with the username "' + id + '" on the Clients tab. Add their row there first.');
    return;
  }
  if (tab_('Checklist').some(function (r) { return same_(r['Client'], id); })) {
    ui.alert(id + ' already has a checklist on the Checklist tab.');
    return;
  }
  const rows = tab_('Checklist template').map(function (r) { return [id, r['Step'], r['Item'], false, '']; });
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Checklist');
  const start = sh.getLastRow() + 1;
  sh.getRange(start, 1, rows.length, 5).setValues(rows);
  sh.getRange(start, 4, rows.length, 1).insertCheckboxes();
  bust_();
  ui.alert('Added ' + rows.length + ' checklist items for ' + id + '.');
}
