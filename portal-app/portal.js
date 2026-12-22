/*
 * Vive Libre portal pages, filled in from the "Vive Libre client portal" Google Sheet.
 * The page asks <its own address>/data for its content. The website checks the login first and
 * passes on only what this person may see, so nothing private is in this file or the page itself.
 */
(function () {
  'use strict';

  var app = document.getElementById('app');
  var view = document.body.getAttribute('data-view');
  var base = location.pathname.replace(/\.html$/, '').replace(/\/+$/, '');

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function url(v) {
    var s = String(v || '').trim();
    return /^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(s) ? esc(s) : '';
  }
  function yes(v) { return /^(yes|true|y)$/i.test(String(v || '').trim()); }
  function stageNo(s) { var m = /^\s*(\d+)/.exec(s || ''); return m ? Number(m[1]) : 0; }
  function stageName(s) { return String(s || '').replace(/^\d+\.\s*/, ''); }
  function blank(v, text) { return v ? esc(v) : '<span class="blank">' + esc(text || 'To add') + '</span>'; }
  function section(id, title, sub, body, sand) {
    return '<section class="p-section' + (sand ? ' bg-sand' : '') + '" id="' + id + '"><div class="wrap"><h2>' + esc(title) + '</h2>' +
      (sub ? '<p class="sub">' + sub + '</p>' : '') + body + '</div></section>';
  }
  function nav(items, label) {
    return '<nav class="p-nav" aria-label="' + esc(label) + '"><div class="wrap"><ul>' +
      items.map(function (i) { return '<li><a href="#' + i[0] + '">' + esc(i[1]) + '</a></li>'; }).join('') + '</ul></div></nav>';
  }
  function head(kicker, title, lead, meta, heroBg) {
    return '<section class="page-hero on-sea portal-head' + (heroBg ? ' hero-bg' : '') + '"><div class="wrap">' +
      '<span class="kicker">' + esc(kicker) + '</span><h1 class="display" style="margin-top:0.9rem">' + esc(title) + '</h1>' +
      '<p class="lead">' + lead + '</p><div class="meta">' + meta + '</div></div></section>';
  }
  function table(cols, rows, empty) {
    if (!rows.length) return '<p class="blank">' + esc(empty || 'Nothing yet.') + '</p>';
    return '<div style="overflow-x:auto"><table class="rec"><thead><tr>' + cols.map(function (c) { return '<th>' + esc(c[0]) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r) {
        return '<tr>' + cols.map(function (c) { return '<td>' + (c[2] ? c[2](r) : esc(r[c[1]])) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  function rec(pairs) {
    return '<table class="rec">' + pairs.map(function (p) { return '<tr><th>' + esc(p[0]) + '</th><td>' + p[1] + '</td></tr>'; }).join('') + '</table>';
  }
  function docs(list) {
    return '<ul class="docs">' + list.filter(function (d) { return d && d.title; }).map(function (d) {
      var href = url(d.link);
      return '<li><a href="' + (href || '#') + '"' + (/^https?:/i.test(d.link || '') ? ' target="_blank" rel="noopener"' : '') + '>' +
        esc(d.title) + (d.description ? ' <span>' + esc(d.description) + '</span>' : '') + '</a></li>';
    }).join('') + '</ul>';
  }
  var PEOPLE = '<div class="person"><img src="/images/photos/jane.jpg" alt="Jane Heath"><div><h3>Jane Heath</h3><p>Vive Libre<br><a href="https://wa.me/447770447149">WhatsApp +44 7770 447149</a></p></div></div>' +
    '<div class="person"><img src="/images/photos/estelle.jpg" alt="Estelle Botsman"><div><h3>Estelle Botsman</h3><p>Vive Libre<br><a href="https://wa.me/34675981829">WhatsApp +34 675 98 18 29</a></p></div></div>';

  function teamBar(links) {
    document.body.classList.add('team-view');
    var bar = document.createElement('div');
    bar.className = 'team-bar';
    bar.innerHTML = links;
    document.body.insertBefore(bar, document.body.firstChild.nextSibling);
  }

  // ---------- client page ----------
  function client(d) {
    var now = stageNo(d.stage);
    document.title = 'Your portal | Vive Libre';
    if (d.viewer === 'team') teamBar('Team view: this is exactly what the client sees. · <a href="/portal/team">All clients</a> · <a href="/portal/team/' + esc(d.username) + '">Our page for this client</a>');
    var stages = '<ol class="stages">' + d.stages.map(function (s, i) {
      var n = stageNo(s.name) || i + 1;
      var cls = n < now ? ' done' : n === now ? ' now' : '';
      var text = n === now && d.stageNote ? d.stageNote : s.text;
      return '<li class="stage' + cls + '"><span class="n">Stage ' + n + '</span><h3>' + esc(stageName(s.name)) + '</h3><p>' + esc(text) + '</p></li>';
    }).join('') + '</ol>';
    function tasks(who) {
      var list = d.tasks.filter(function (t) { return String(t.for).toLowerCase() === who; });
      if (!list.length) return '<p class="blank">Nothing at the moment.</p>';
      return '<ul class="tasks">' + list.map(function (t) {
        var done = /^done$/i.test(t.status);
        return '<li' + (done ? ' class="done"' : '') + '><span class="tick">' + (done ? '✓' : '') + '</span><span class="what">' + esc(t.task) +
          (/in progress/i.test(t.status) ? ' <span class="pill warm">In progress</span>' : '') +
          (t.when ? '<span class="when">' + esc(t.when) + '</span>' : '') + '</span></li>';
      }).join('') + '</ul>';
    }
    var homes = d.shortlist.map(function (h) {
      var off = /not for you/i.test(h.status);
      var pill = off ? 'pill off' : /off market/i.test(h.status) ? 'pill warm' : 'pill';
      return '<article class="home' + (off ? ' passed' : '') + '">' + (url(h.photo) ? '<img src="' + url(h.photo) + '" alt="' + esc(h.home) + '" loading="lazy">' : '') +
        '<div class="body">' + (h.status ? '<span><span class="' + pill + '">' + esc(h.status) + '</span></span>' : '') + '<h3>' + esc(h.home) + '</h3>' +
        '<p class="facts">' + (h.price ? '<span class="price">' + esc(h.price) + '</span>' + (h.details ? ' · ' : '') : '') + esc(h.details) + '</p>' +
        (h.note ? '<p class="note">' + esc(h.note) + '</p>' : '') +
        (url(h.video) ? '<p class="video"><a href="' + url(h.video) + '" target="_blank" rel="noopener">Take a video tour</a></p>' : '') + '</div></article>';
    }).join('');
    var plan = d.visit.rows.length ? '<table class="plan"><thead><tr><th>When</th><th>What</th><th>With</th></tr></thead><tbody>' +
      d.visit.rows.map(function (r) { return '<tr><td>' + esc(r.when) + '</td><td>' + esc(r.what) + '</td><td>' + esc(r.with) + '</td></tr>'; }).join('') + '</tbody></table>' : '';
    var documents = [];
    if (d.drive) documents.push({ title: 'Your private Drive folder', description: 'Passports, proof of funds, contracts', link: d.drive });
    documents = documents.concat(d.documents, [
      { title: 'The buying process', description: 'Timings and costs', link: '/buying-process' },
      { title: 'Costs of buying', description: 'Taxes and fees explained', link: '/resources-cost' }]);
    var seenDoc = {};
    documents = documents.filter(function (x) { var k = String(x.title).toLowerCase(); if (seenDoc[k]) return false; seenDoc[k] = 1; return true; });
    var people = PEOPLE + d.contacts.map(function (c) {
      var initial = (c.role || c.name || '?').charAt(0).toUpperCase();
      return '<div class="person"><span class="initials">' + esc(initial) + '</span><div><h3>' + esc(c.role || c.name) + '</h3><p>' + esc(c.name) +
        (c.phone || c.email ? '<br>' + [c.phone, c.email].filter(Boolean).map(esc).join(' · ') : '') + '</p></div></div>';
    }).join('');
    var items = [['journey', 'Your journey'], ['next', 'Next steps']];
    if (homes) items.push(['shortlist', 'Handpicked homes']);
    if (plan) items.push(['visit', 'Your visit']);
    items.push(['documents', 'Documents'], ['team', 'Your team']);
    app.innerHTML =
      head('Your Vive Libre portal', 'Hello ' + (d.greeting || '') + '.', 'Here\'s where things stand with your move to the Costa Blanca. We update this page after every step, so it\'s always the latest picture.',
        '<span>Stage: <strong>' + esc(stageName(d.stage) || 'Getting started') + '</strong></span>' +
        (d.lastUpdated ? '<span>Last updated: <strong>' + esc(d.lastUpdated) + '</strong></span>' : '') +
        '<a class="signout" href="/portal/' + esc(d.username) + '/logout">Sign out</a>') +
      nav(items, 'Portal sections') + '<main>' +
      section('journey', 'Your journey', 'The same five stages as your welcome pack. From an agreed offer to keys usually takes around two months.', stages) +
      '<section class="p-section bg-sand" id="next"><div class="wrap two"><div><h2>For you to do</h2><p class="sub">Start these early: some take several weeks.</p>' + tasks('client') +
      '</div><div><h2>What we\'re doing</h2><p class="sub">Our side of things at the moment.</p>' + tasks('us') + '</div></div></section>' +
      (homes ? section('shortlist', 'Properties we\'ve handpicked', 'Each one viewed in person and chosen with your requirements in mind. Have a look at our recommendations and let us know which you\'d like to see.', '<div class="homes">' + homes + '</div>') : '') +
      (plan ? section('visit', d.visit.heading || 'Your visit', esc(d.visit.note), plan, true) : '') +
      section('documents', 'Your documents', 'Your personal documents stay in your private Google Drive folder, which only you and we can open.', docs(documents), !plan) +
      section('team', 'Your team', 'Message either of us at any time.', '<div class="team">' + people + '</div>', !!plan) +
      '</main>';
  }

  // ---------- partner page ----------
  function partner(d) {
    document.title = 'Your partner page | Vive Libre';
    if (d.viewer === 'team') teamBar('Team view: this is exactly what the partner sees. · <a href="/portal/team#partners">All partners</a>');
    var sent = /[?&]sent=1/.test(location.search);
    var failed = /[?&]sent=0/.test(location.search);
    var rows = d.introductions.map(function (i) {
      var off = /not going ahead|none/i.test(i.status);
      var warm = /introduced|discovery|received/i.test(i.status);
      var fee = /^paid$/i.test(i.fee) ? '<span class="pill">Paid' + (i.feePaidOn ? ' ' + esc(i.feePaidOn) : '') + '</span>' :
        /^due$/i.test(i.fee) ? '<span class="pill warm">Due</span>' : '<span class="pill off">' + esc(i.fee || 'To confirm') + '</span>';
      return '<tr><td><span class="who">' + esc(i.client) + '</span><small>' + esc(i.area) + '</small></td><td>' + esc(i.introduced) +
        (i.registered ? '<small>Registered ' + esc(i.registered) + '</small>' : '<small>Registration due</small>') + '</td>' +
        '<td><span class="pill' + (off ? ' off' : warm ? ' warm' : '') + '">' + esc(i.status) + '</span>' + (i.note ? '<small>' + esc(i.note) + '</small>' : '') + '</td><td>' + fee + '</td></tr>';
    }).join('');
    var s = d.stats;
    var form = '<form class="p-form" method="post" action="/portal/partners/' + esc(d.username) + '/introduce">' +
      '<label>Client name(s)<input type="text" name="client_name" required maxlength="120" autocomplete="off"></label>' +
      '<label>Where they\'re thinking of buying<input type="text" name="area" maxlength="120" autocomplete="off"></label>' +
      '<label>How to contact them (email or phone)<input type="text" name="contact" required maxlength="200" autocomplete="off"></label>' +
      '<label>Anything else we should know<textarea name="notes" maxlength="1000"></textarea></label>' +
      '<label class="check"><input type="checkbox" name="agreed" value="yes" required> They\'ve agreed that we can contact them.</label>' +
      '<label class="check"><input type="checkbox" name="share" value="yes"> They\'re happy for us to show you their progress on this page.</label>' +
      '<button class="btn btn-lilac" type="submit">Send introduction</button></form>';
    var documents = [];
    if (d.drive) documents.push({ title: 'Our shared Drive folder', description: 'Your agreement and fee statements', link: d.drive });
    documents = documents.concat(d.documents);
    app.innerHTML =
      head('Your Vive Libre partner page', 'Hello ' + (d.greeting || '') + '.', 'Thank you for the clients you\'ve introduced to us. This page shows each introduction, where it has got to and what we owe you. We update it whenever something changes.',
        '<span>Partner: <strong>' + esc(d.business) + '</strong></span>' + (d.lastUpdated ? '<span>Last updated: <strong>' + esc(d.lastUpdated) + '</strong></span>' : '') +
        '<a class="signout" href="/portal/partners/' + esc(d.username) + '/logout">Sign out</a>') +
      nav([['introduce', 'Introduce a client'], ['introductions', 'Your introductions'], ['agreement', 'Your agreement'], ['share', 'To share with clients'], ['team', 'Your contacts']], 'Partner page sections') +
      '<main>' +
      '<section class="p-section" id="introduce"><div class="wrap two"><div><h2>Introduce a client</h2><p class="sub">Send us their details once they\'ve agreed to hear from us.</p>' +
      '<ol class="steps"><li>Send us their name, contact details and where they\'re thinking of buying, using the form or by email or WhatsApp.</li><li>We register the introduction with you in writing within two working days.</li>' +
      '<li>We offer them a free discovery call. If they instruct us, you\'ll see their progress here, if they\'ve agreed to that.</li><li>We pay your fee once their purchase completes and we\'ve received ours.</li></ol>' +
      '<ul class="docs" style="margin-top:1.4rem"><li><a href="mailto:hello@vivelibrespain.com?subject=' + encodeURIComponent('Introduction from ' + (d.business || '')) + '">Email us <span>hello@vivelibrespain.com</span></a></li>' +
      '<li><a href="https://wa.me/447770447149">WhatsApp Jane <span>+44 7770 447149</span></a></li><li><a href="https://wa.me/34675981829">WhatsApp Estelle <span>+34 675 98 18 29</span></a></li></ul></div>' +
      '<div><h2>Send an introduction</h2>' + (sent ? '<p class="p-notice">Thank you. We\'ve received your introduction and will register it with you in writing within two working days.</p>' : '') +
      (failed ? '<p class="p-notice warn">Sorry, that didn\'t go through. Please try again, or email or WhatsApp us instead.</p>' : '') +
      '<p class="sub">It appears in your introductions straight away.</p>' + form + '</div></div></section>' +
      section('introductions', 'Your introductions', 'We only share a client\'s progress with you when they\'ve agreed to it. Fees are paid once the purchase completes and we\'ve received ours.',
        '<div class="stats"><div class="stat"><div class="v">' + s.introductions + '</div><div class="l">Introductions</div></div><div class="stat"><div class="v">' + s.instructed +
        '</div><div class="l">Instructed us</div></div><div class="stat"><div class="v">' + s.completed + '</div><div class="l">Completed</div></div><div class="stat"><div class="v">' + s.feesPaid +
        '</div><div class="l">Fee paid</div></div></div>' +
        (rows ? '<table class="plan intros"><thead><tr><th>Client</th><th>Introduced</th><th>Where things stand</th><th>Your fee</th></tr></thead><tbody>' + rows + '</tbody></table>' : '<p class="blank">No introductions yet.</p>'), true) +
      '<section class="p-section" id="agreement"><div class="wrap two"><div><h2>Your agreement</h2><p class="sub">The main points. The signed agreement is the one that counts.</p><ul class="terms">' +
      '<li><strong>Signed</strong>' + blank(d.agreementSigned, 'Not yet signed') + '</li><li><strong>Referral fee</strong>' + esc(d.referralFee || 'As set out in your agreement') + '</li>' +
      '<li><strong>When it\'s paid</strong>Once the purchase completes and we\'ve received our fee</li><li><strong>Registering introductions</strong>In writing, within two working days</li>' +
      '<li><strong>Telling clients</strong>We tell our clients about any referral fee we pay or receive</li></ul></div>' +
      '<div><h2>Documents</h2><p class="sub">Kept in a shared Google Drive folder that only you and we can open.</p>' + (documents.length ? docs(documents) : '<p class="blank">We\'ll add your signed agreement here.</p>') + '</div></div></section>' +
      section('share', 'To share with your clients', 'Pages from our website that answer the questions clients usually ask first.', docs([
        { title: 'How we work', description: 'From the first call to settling in', link: '/how-it-works' },
        { title: 'The buying process', description: 'Each step and how long it takes', link: '/buying-process' },
        { title: 'Costs of buying', description: 'Taxes and fees explained', link: '/resources-cost' },
        { title: 'Buying safely', description: 'The checks we make', link: '/how-it-works#buying-safely' },
        { title: 'Areas and homes', description: 'The towns of the Costa Blanca North', link: '/areas' },
        { title: 'Book a discovery call', description: 'Free, with no obligation', link: '/contact' }]), true) +
      section('team', 'Your contacts', 'Message either of us at any time.', '<div class="team">' + PEOPLE + '</div>') +
      '</main>';
  }

  // ---------- our page for one client ----------
  function teamClient(d) {
    var c = d.client;
    var u = c['Username'];
    document.title = 'Team: ' + (c['Client name'] || u) + ' | Vive Libre';
    teamBar('Team only: Jane, Estelle and Alan. The client never sees this page. · <a href="/portal/team">All clients</a> · <a href="/portal/' + esc(u) + '">Client\'s own page</a>' +
      (d.sheetUrl ? ' · <a href="' + url(d.sheetUrl) + '" target="_blank" rel="noopener">Edit in the sheet</a>' : ''));
    var steps = d.checklist.map(function (s) {
      var done = s.items.filter(function (i) { return i.done; }).length;
      return '<div class="step"><h3>' + esc(s.step) + ' <span class="count-done">' + done + ' of ' + s.items.length + ' done</span>' +
        (stageNo(s.stage) === stageNo(c['Stage']) ? ' <span class="pill">Current stage</span>' : '') + '</h3>' +
        (s.doneWhen ? '<p class="done-when"><strong>Done when:</strong> ' + esc(s.doneWhen) + '</p>' : '') +
        '<ul class="tasks">' + s.items.map(function (i) {
          return '<li' + (i.done ? ' class="done"' : '') + '><span class="tick">' + (i.done ? '✓' : '') + '</span><span class="what">' + esc(i.item) +
            (i.note ? '<span class="note">' + esc(i.note) + '</span>' : '') + '</span></li>';
        }).join('') + '</ul></div>';
    }).join('');
    var notes = function (k) { return (d.notes[k] || []).map(function (n) { return [n.topic, blank(n.notes)]; }); };
    var partnerCell = c['Introduced by (partner username)'] ?
      esc(d.partnerBusiness || c['Introduced by (partner username)']) + ' · <a href="/portal/partners/' + esc(c['Introduced by (partner username)']) + '">their page</a>' +
      '<br><span class="blank">Partner sees progress: ' + (yes(c['Partner can see progress']) ? 'yes' : 'no') + (c['Update for partner'] ? ' · "' + esc(c['Update for partner']) + '"' : '') + '</span>'
      : 'Direct: no referral fee owed';
    var tpl = document.getElementById('purchase-checks');
    app.innerHTML =
      head('Team page' + (/sample/i.test(c['Client name']) ? ' · Sample client' : ''), c['Client name'] || u,
        'Our private record for this client: the full checklist, our notes and everyone involved. Everything here comes from the sheet, so edit it there.',
        '<span>Client stage: <strong>' + esc(c['Stage'] || 'Not set') + '</strong></span><span>Lead: <strong>' + esc(c['Lead'] || 'Not set') + '</strong></span>' +
        (c['Last updated'] ? '<span>Last updated: <strong>' + esc(c['Last updated']) + '</strong></span>' : '') +
        (yes(c['Portal access']) ? '' : '<span><strong>Portal access is off</strong></span>') +
        '<a href="/portal/team">All clients</a><a href="/portal/' + esc(u) + '">Their page</a>' +
        (d.sheetUrl ? '<a href="' + url(d.sheetUrl) + '" target="_blank" rel="noopener">Edit in the sheet</a>' : '') +
        '<a class="signout" href="/portal/team/logout">Sign out</a>', true) +
      nav([['process', 'Checklist'], ['record', 'Client record'], ['fees', 'Fees and agents'], ['discovery', 'Discovery call'], ['homes', 'Homes and checks'],
        ['contacts', 'Contacts'], ['purchase-checks', 'Purchase checks'], ['notes', 'Contact log']], 'Team page sections') +
      '<main>' +
      section('process', 'Checklist', 'Tick items off on the Checklist tab. ' + (steps ? '' : 'This client has no checklist yet: in the sheet, use Vive Libre &gt; Add checklist for a client.'), steps) +
      section('record', 'Client record', 'From the Clients tab and the Record notes on the Client notes tab.', rec([
        ['Lead', blank(c['Lead'])], ['Service level', blank(c['Service level'])], ['Areas', blank(c['Areas'])], ['Budget', blank(c['Budget'])],
        ['Next step', blank(c['Next step (team only)'])], ['Next key date', blank(c['Next key date'])], ['Introduced by', partnerCell]].concat(notes('Record'))), true) +
      section('fees', 'Fees and agents', 'Fees notes, agent registrations and any partner introduction.',
        rec(notes('Fees').length ? notes('Fees') : [['Fees', blank('')]]) +
        '<div class="group"><h3>Agent registrations</h3>' + table([['Agency', 'Agency'], ['Home(s)', 'Home(s)'], ['Registered', 'Registered'], ['Confirmed', 'Confirmed', function (r) { return blank(r['Confirmed'], 'Waiting'); }], ['Expires', 'Expires']], d.registrations, 'None yet.') + '</div>' +
        '<div class="group"><h3>Partner introductions</h3>' + table([['Partner', 'Partner'], ['Introduced', 'Introduced'], ['Registered', 'Registered'], ['Client agreed to share', 'Client agreed to share'], ['Fee status', 'Fee status'], ['Fee amount', 'Fee amount (team only)'], ['Notes', 'Notes (team only)']], d.introductions, 'None: not introduced by a partner.') + '</div>') +
      section('discovery', 'Discovery call notes', 'From the Client notes tab, section "Discovery call".', rec(notes('Discovery call').length ? notes('Discovery call') : [['Notes', blank('', 'Add after the call')]]), true) +
      section('homes', 'Homes and early checks', 'The shortlist the client sees, with our early checks alongside.',
        table([['Home', 'Home'], ['Price', 'Price'], ['Status', 'Status'], ['Our note (client sees)', 'Our note'], ['Early checks (team only)', 'Early checks (team only)']], d.shortlist, 'No homes yet.') +
        '<div class="group"><h3>Tasks on their page</h3>' + table([['For', 'For'], ['Task', 'Task'], ['Status', 'Status'], ['When or note', 'When or note']], d.tasks, 'None yet.') + '</div>' +
        '<div class="group"><h3>Visit plan</h3>' + table([['When', 'When'], ['What', 'What'], ['With', 'With']], d.visit, 'None yet.') + '</div>') +
      section('contacts', 'Purchase contacts', 'Only those marked "Show to client" appear on the client\'s page.',
        table([['Role', 'Role'], ['Name and firm', 'Name and firm', function (r) { return blank(r['Name and firm']); }], ['Phone', 'Phone'], ['Email', 'Email'], ['Notes', 'Notes'], ['Client sees', 'Show to client']], d.contacts, 'None yet.'), true) +
      (tpl ? tpl.innerHTML : '') +
      section('notes', 'Contact log', 'Every conversation, newest first. Add a line on the Contact log tab after every call, meeting or message that matters.',
        table([['Date', 'Date'], ['Who', 'Who'], ['With', 'With'], ['How', 'How'], ['Outcome', 'Outcome'], ['Next step', 'Next step']], d.log, 'Nothing logged yet.'), true) +
      '</main>';
  }


  // ---------- partner recruitment (team home) ----------
  var PROSPECT_STAGES = [
    { name: '1. To research' }, { name: '2. To contact' }, { name: '3. Contacted' }, { name: '4. In conversation' },
    { name: '5. Agreement sent' }, { name: '6. Signed up' }, { name: 'Not now' }, { name: 'Not suitable' }];
  var prospectFilter = 'open';
  function prospects(list, stages) {
    var box = document.getElementById('prospects-body');
    if (!box) return;
    stages = stages && stages.length ? stages : PROSPECT_STAGES;
    list = list.filter(function (p) { return p['Business']; });
    var order = {};
    stages.forEach(function (s, i) { order[s.name] = i; });
    var pri = { high: 0, medium: 1, low: 2 };
    list.sort(function (a, b) {
      return ((order[a['Stage']] != null ? order[a['Stage']] : 99) - (order[b['Stage']] != null ? order[b['Stage']] : 99)) ||
        ((pri[String(a['Priority']).toLowerCase()] != null ? pri[String(a['Priority']).toLowerCase()] : 3) - (pri[String(b['Priority']).toLowerCase()] != null ? pri[String(b['Priority']).toLowerCase()] : 3)) ||
        String(a['Business']).localeCompare(String(b['Business']));
    });
    var closed = function (p) { return /^6\.|signed|not suitable/i.test(p['Stage'] || ''); };
    var today = new Date(); today.setHours(23, 59, 59, 0);
    var due = list.filter(function (p) { var t = Date.parse(p['Follow-up date'] || ''); return t && t <= today.getTime() && !closed(p); });
    function draw() {
      var shown = list.filter(function (p) {
        if (prospectFilter === 'all') return true;
        if (prospectFilter === 'open') return !closed(p) && !/^not now/i.test(p['Stage'] || '');
        if (prospectFilter === 'due') return due.indexOf(p) >= 0;
        return p['Stage'] === prospectFilter;
      });
      var chip = function (key, label, n) {
        return '<button type="button" class="chip' + (prospectFilter === key ? ' on' : '') + '" data-f="' + esc(key) + '">' + esc(label) + ' <b>' + n + '</b></button>';
      };
      var open = list.filter(function (p) { return !closed(p) && !/^not now/i.test(p['Stage'] || ''); }).length;
      box.innerHTML =
        '<div class="counts">' + stages.map(function (s) {
          var n = list.filter(function (p) { return p['Stage'] === s.name; }).length;
          return '<div class="count" title="' + esc(s.text || '') + '"><b>' + n + '</b><span>' + esc(stageName(s.name) || s.name) + '</span></div>';
        }).join('') + '</div>' +
        (due.length ? '<p class="p-notice warn"><strong>Follow-ups due:</strong> ' + due.map(function (p) { return esc(p['Business']) + (p['Owner'] ? ' (' + esc(p['Owner']) + ')' : ''); }).join(', ') + '</p>' : '') +
        '<div class="chips">' + chip('open', 'Still to win', open) + (due.length ? chip('due', 'Follow-up due', due.length) : '') +
        stages.map(function (s) { var n = list.filter(function (p) { return p['Stage'] === s.name; }).length; return n ? chip(s.name, stageName(s.name) || s.name, n) : ''; }).join('') +
        chip('all', 'All', list.length) + '</div>' +
        table([
          ['Business', 'Business', function (p) { return '<strong>' + esc(p['Business']) + '</strong><br><span style="font-size:0.82rem;color:var(--ink-mute)">' + esc([p['Group'], p['Area / coverage']].filter(Boolean).join(' · ')) + '</span>'; }],
          ['Priority', 'Priority', function (p) { var v = String(p['Priority'] || ''); return v ? '<span class="pill' + (/high/i.test(v) ? '' : /low/i.test(v) ? ' off' : ' warm') + '">' + esc(v) + '</span>' : ''; }],
          ['Stage', 'Stage', function (p) { var v = p['Stage'] || ''; return '<span class="pill' + (/^6\.|signed/i.test(v) ? '' : /not /i.test(v) ? ' off' : ' warm') + '">' + esc(stageName(v) || v || 'Not set') + '</span>'; }],
          ['Next step', 'Next step', function (p) { return esc(p['Next step']) + (p['Notes (what was said)'] ? '<br><span style="font-size:0.82rem;color:var(--ink-mute)">' + esc(p['Notes (what was said)']) + '</span>' : ''); }],
          ['Owner', 'Owner', function (p) { return blank(p['Owner'], '—'); }],
          ['Last contact', 'Last contact', function (p) { return blank(p['Last contact'], 'None yet'); }],
          ['Follow-up', 'Follow-up date', function (p) { return due.indexOf(p) >= 0 ? '<span class="pill warm">' + esc(p['Follow-up date']) + '</span>' : esc(p['Follow-up date']); }],
          ['Contact', 'Phone', function (p) {
            var bits = [];
            if (p['Email'] && /@/.test(p['Email'])) bits.push(esc(p['Email'].split(/[;,]\s*/)[0]));
            if (p['Phone'] && /\d/.test(p['Phone'])) bits.push(esc(p['Phone']));
            if (url(p['Contact page'])) bits.push('<a href="' + url(p['Contact page']) + '" target="_blank" rel="noopener">Contact page</a>');
            if (!('Phone' in p)) return '<span class="blank">In the sheet</span>';
            return bits.join('<br>') || '<span class="blank">To find</span>';
          }]], shown, 'None at this stage.');
      Array.prototype.forEach.call(box.querySelectorAll('.chip'), function (b) {
        b.addEventListener('click', function () { prospectFilter = b.getAttribute('data-f'); draw(); });
      });
    }
    draw();
  }
  if (view === 'team') {
    try { var snap = document.getElementById('prospects-data'); if (snap) prospects(JSON.parse(snap.textContent), null); } catch (e) { /* ignore */ }
  }

  // ---------- team home: live tables on top of the static page ----------
  function teamHome(d) {
    var clients = d.clients.filter(function (c) { return c['Username']; });
    var active = clients.filter(function (c) { return !c['Completed on']; });
    var by = function (n) { return active.filter(function (c) { return n.indexOf(stageNo(c['Stage'])) >= 0; }).length; };
    var counts = document.querySelector('#clients .counts');
    if (counts) counts.innerHTML = [[active.length, 'Active clients'], [by([1]), 'Getting ready'], [by([2]), 'Finding a home'], [by([3]), 'Agreeing a purchase'], [by([4, 5]), 'Completing or settling in']]
      .map(function (x) { return '<div class="count"><b>' + x[0] + '</b><span>' + x[1] + '</span></div>'; }).join('');
    var sum = document.querySelector('#clients .sumtable tbody');
    if (sum) sum.innerHTML = clients.map(function (c) {
      var u = esc(c['Username']);
      return '<tr><td><strong>' + esc(c['Client name'] || c['Username']) + '</strong>' + (yes(c['Portal access']) ? '' : ' <span class="pill off">Portal off</span>') +
        '<br><span style="font-size:0.82rem;color:var(--ink-mute)">' + esc([c['Areas'], c['Budget']].filter(Boolean).join(' · ')) + '</span></td>' +
        '<td>' + esc(c['Lead']) + '</td><td><span class="pill warm">' + esc(c['Stage']) + '</span></td>' +
        '<td>' + esc(c['Service level']) + (c['Introduced by (partner username)'] ? '<br><span style="font-size:0.82rem;color:var(--ink-mute)">Via ' + esc(c['Introduced by (partner username)']) + '</span>' : '') + '</td>' +
        '<td>' + esc(c['Next step (team only)']) + '</td><td>' + esc(c['Next key date']) + '</td><td>' + esc(c['Last updated']) + '</td>' +
        '<td><a href="/portal/team/' + u + '">Our page</a><br><a href="/portal/' + u + '">Their page</a></td></tr>';
    }).join('') || '<tr><td colspan="8"><span class="blank">No clients yet. Add a row on the Clients tab.</span></td></tr>';
    var feeHead = document.querySelector('#clients .sumtable thead tr th:nth-child(4)');
    if (feeHead) feeHead.textContent = 'Service';
    var reg = document.querySelector('#agents table.rec tbody');
    if (reg) reg.innerHTML = d.registrations.map(function (r) {
      return '<tr><td>' + esc(r['Client name']) + '</td><td>' + esc(r['Agency']) + '</td><td>' + esc(r['Home(s)']) + '</td><td>' + esc(r['Registered']) + '</td><td>' +
        (r['Confirmed'] ? esc(r['Confirmed']) : '<span class="pill warm">Waiting</span>') + '</td><td>' + esc(r['Expires']) + '</td></tr>';
    }).join('') || '<tr><td colspan="6"><span class="blank">None yet</span></td></tr>';
    var lead = document.querySelector('.portal-head .meta');
    if (lead && d.sheetUrl && !lead.querySelector('.sheet-link')) {
      var a = document.createElement('a');
      a.className = 'sheet-link'; a.href = d.sheetUrl; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Edit in the sheet';
      lead.insertBefore(a, lead.querySelector('.signout'));
    }
    var stamp = document.querySelector('.portal-head .meta strong');
    if (stamp) stamp.textContent = 'live from the sheet';
    if (d.prospects) prospects(d.prospects, d.prospectStages);
    var intro = document.getElementById('partners');
    var html = '<div class="wrap"><h2>Partners and introductions</h2><p class="sub">From the Partners and Introductions tabs. A partner sees a client\'s stage only when the client agreed to share and "Partner can see progress" is Yes.</p>' +
      table([['Partner', 'Business', function (p) { return '<strong>' + esc(p['Business']) + '</strong><br><span style="font-size:0.82rem;color:var(--ink-mute)">' + esc(p['Type']) + '</span>'; }],
        ['Contact', 'Contact name', function (p) { return esc(p['Contact name']) + '<br><span style="font-size:0.82rem">' + esc([p['Email'], p['Phone']].filter(Boolean).join(' · ')) + '</span>'; }],
        ['Agreement signed', 'Agreement signed', function (p) { return blank(p['Agreement signed'], 'Not yet'); }],
        ['Introductions', 'Username', function (p) { return String(d.introductions.filter(function (i) { return String(i['Partner']).toLowerCase() === String(p['Username']).toLowerCase(); }).length); }],
        ['Page', 'Username', function (p) { return '<a href="/portal/partners/' + esc(p['Username']) + '">Their page</a>' + (yes(p['Portal access']) ? '' : '<br><span class="pill off">Portal off</span>'); }]], d.partners, 'No partners yet.') +
      '<div class="group"><h3>All introductions</h3>' + table([['Partner', 'Partner'], ['Client', 'Client name'], ['Area', 'Area'], ['Introduced', 'Introduced'],
        ['Registered', 'Registered', function (r) { return r['Registered'] ? esc(r['Registered']) : '<span class="pill warm">To register</span>'; }],
        ['Instructed us', 'Instructed us'], ['Completed', 'Completed'], ['Fee status', 'Fee status'], ['Fee amount', 'Fee amount (team only)']], d.introductions.slice().reverse(), 'None yet.') + '</div></div>';
    if (!intro) {
      intro = document.createElement('section');
      intro.className = 'p-section bg-sand';
      intro.id = 'partners';
      var after = document.getElementById('agents');
      after.parentNode.insertBefore(intro, after.nextSibling);
      var navList = document.querySelector('.p-nav ul');
      var li = document.createElement('li');
      li.innerHTML = '<a href="#partners">Partners</a>';
      if (navList) navList.insertBefore(li, navList.children[2] || null);
    }
    intro.innerHTML = html;
  }

  function problem(text) {
    if (view === 'team') return;
    app.innerHTML = '<div class="p-loading"><p>' + text + '</p><p style="margin-top:1rem"><a href="/portal-login">Back to sign in</a></p></div>';
  }

  fetch(base + '/data', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
    .then(function (r) {
      if (r.redirected && !/\/data$/.test(new URL(r.url).pathname)) { location.href = '/portal-login'; return null; }
      if (r.status === 404 && view === 'team') return null;
      return r.json();
    })
    .then(function (d) {
      if (!d) return;
      if (d.error === 'paused') return problem('This page isn\'t available at the moment. Please contact Jane or Estelle.');
      if (d.error) return problem('We couldn\'t load this page just now. Please refresh in a minute, or contact Jane or Estelle.');
      if (view === 'client') client(d);
      else if (view === 'partner') partner(d);
      else if (view === 'teamclient') teamClient(d);
      else if (view === 'team') teamHome(d);
      if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
    })
    .catch(function () { problem('We couldn\'t load this page just now. Please refresh in a minute, or contact Jane or Estelle.'); });
})();
