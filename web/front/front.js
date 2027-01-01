// The front page in the browser. Draws the edition the server put in the page, then asks for a new one when the
// live feed reports news. Every word from the world is set as text, never as markup: players choose names.
(function () {
  'use strict';
  var GAP = 15000;        // at most one new edition in this time
  var LOOK = 60000;       // and one look a minute, should the live feed be gone
  var SVG = 'http://www.w3.org/2000/svg';
  var byId = function (id) { return document.getElementById(id); };

  var first = JSON.parse(byId('edition').textContent);
  var pictures = first.art;

  function make(tag, text) {
    var node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function show(id, value) { byId(id).textContent = value; byId(id).hidden = !value; }

  // Times come in UTC and are shown in the reader's own time zone.
  var clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
  var calendar = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' });
  function setTime(node, at) { node.textContent = clock.format(new Date(at)); node.setAttribute('datetime', at); return node; }

  function picture(name) {
    var art = pictures[name];
    var svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('shape-rendering', 'crispEdges');
    art.rows.forEach(function (row, y) {
      for (var x = 0; x < row.length; x++) {
        if (row[x] === '.') continue;
        var pixel = document.createElementNS(SVG, 'rect');
        pixel.setAttribute('x', x);
        pixel.setAttribute('y', y);
        pixel.setAttribute('width', 1);
        pixel.setAttribute('height', 1);
        pixel.setAttribute('fill', 'var(--' + art.colors[row[x] - 1] + ')');
        svg.appendChild(pixel);
      }
    });
    return svg;
  }

  function fillLines(list, lines) {
    list.textContent = '';
    lines.forEach(function (line) {
      var item = make('li');
      item.appendChild(setTime(make('time'), line.at));
      item.appendChild(make('span', line.text));
      list.appendChild(item);
    });
    list.hidden = !lines.length;
    return list;
  }

  // One function per part of the page; each runs only when its own data changed.
  var parts = {
    bar: function (bar) { show('bar-town', bar.town); show('bar-ruler', bar.ruler); show('bar-alive', bar.alive); },
    generatedAt: function (at) { byId('bar-date').textContent = calendar.format(new Date(at)) + ', ' + clock.format(new Date(at)); },
    lead: function (lead, before) {
      show('lead-headline', lead.headline);
      show('lead-body', lead.body);
      var art = byId('lead-art');
      art.textContent = '';
      art.hidden = !lead.art;
      if (lead.art) art.appendChild(picture(lead.art));
      // a story told in lines has its times there
      var time = byId('lead-time');
      time.hidden = !lead.at || lead.lines.length > 0;
      if (lead.at) setTime(time, lead.at);
      byId('lead-telling').hidden = time.hidden && !lead.body;
      fillLines(byId('lead-lines'), lead.lines);
      if (!before || before.headline === lead.headline) return;
      var box = byId('lead');
      box.classList.remove('fresh');
      void box.offsetWidth;            // lets the same animation run again
      box.classList.add('fresh');
    },
    ad: function (ad) { show('ad-title', ad.title); show('ad-text', ad.text); show('ad-button', ad.button); show('ad-note', ad.note); },
    stories: function (stories) {
      var box = byId('stories');
      box.textContent = '';
      box.hidden = !stories.length;
      stories.forEach(function (story) {
        var article = make('article');
        article.appendChild(picture(story.art));
        var title = make('h2', story.headline);
        title.className = 'display';
        article.appendChild(title);
        if (story.body) article.appendChild(make('p', story.body));
        if (story.lines.length) {
          var list = make('ol');
          list.className = 'lines';
          article.appendChild(fillLines(list, story.lines));
        } else {
          article.appendChild(setTime(make('time'), story.at));
        }
        box.appendChild(article);
      });
    },
    day: function (day) {
      byId('day-box').hidden = !day;
      var text = byId('day');
      text.textContent = '';
      if (!day) return;
      var count = function (n, after) {
        var number = make('span', n.toLocaleString('en-US'));
        number.className = 'number';
        text.appendChild(number);
        text.appendChild(make('span', after));
      };
      byId('day-title').textContent = day.title;
      count(day.deaths, day.deaths === 1 ? ' death, ' : ' deaths, ');
      count(day.weddings, day.weddings === 1 ? ' wedding, ' : ' weddings, ');
      count(day.births, (day.births === 1 ? ' birth.' : ' births.') + (day.note ? ' ' + day.note : ''));
    },
    justIn: function (items) { fillLines(byId('just-in'), items); byId('just-in-box').hidden = !items.length; }
  };

  var shown = {};
  function draw(edition) {
    Object.keys(parts).forEach(function (name) {
      if (JSON.stringify(shown[name]) === JSON.stringify(edition[name])) return;
      var before = shown[name];
      shown[name] = edition[name];
      parts[name](edition[name], before);
    });
  }
  draw(first.edition);

  // ------------------------------------------------------------ following the news

  var last = 0;
  var asked = 0;
  var drawn = 0;          // the latest request whose answer is on the page
  var waiting = false;
  var missed = false;

  function refresh() {
    if (document.hidden) { missed = true; return; }
    var left = last + GAP - Date.now();
    if (left > 0) {
      if (!waiting) { waiting = true; setTimeout(function () { waiting = false; refresh(); }, left); }
      return;
    }
    last = Date.now();
    var mine = ++asked;
    fetch('/api/front')
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (edition) { if (edition && edition.lead && mine > drawn) { drawn = mine; draw(edition); } })
      .catch(function () { /* the page stays as it is; the next look tries again */ });
  }

  if (window.EventSource) new EventSource('/api/dash/feed').addEventListener('news', refresh);
  setInterval(refresh, LOOK);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !missed) return;
    missed = false;
    refresh();
  });
}());
