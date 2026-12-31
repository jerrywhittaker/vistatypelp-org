/* VistaType LP — the current version, on the front page.
 *
 * As written, the front page says nothing about which version is current and
 * its download buttons go to the releases page on GitHub. This file looks up
 * the newest release and, only once it has a good answer, fills in the version,
 * the date and the direct links. If anything at all goes wrong it leaves the
 * page alone, so the plain link is what a reader gets.
 *
 * The "Version & Updates" button in VistaType LP opens this page with the
 * reader's own number in the address, as /?version=3.1. When there is one, this
 * also says how it compares.
 *
 * No version number is written here or in the page, and none ever should be.
 */
(function () {
  'use strict';

  var FROM_THIS_SITE = '/latest-release.json';
  var FROM_GITHUB = 'https://api.github.com/repos/jerrywhittaker/vistatype-lp/releases/latest';
  var PROJECT = 'https://github.com/jerrywhittaker/vistatype-lp/releases/';
  var KEY = 'vistatypelp-release';
  var KEEP = 15 * 60 * 1000;   /* fifteen minutes */
  var PATIENCE = 4000;         /* four seconds, for each place asked */

  /* ---------- version numbers ---------- */

  /* "3.1" becomes [3, 1]. Two, three or four numbers with periods between them,
     and anything else is null. Only numbers come out of here, so nothing typed
     into the address can reach the page. */
  function parts(text) {
    if (!/^\d{1,6}(\.\d{1,6}){1,3}$/.test(text || '')) { return null; }
    return text.split('.').map(Number);
  }

  /* Below zero if a is older than b, zero if they are the same, above zero if a
     is newer. A missing part counts as 0, so 3.1 and 3.1.0 are the same. */
  function compare(a, b) {
    for (var i = 0; i < 4; i++) {
      var difference = (a[i] || 0) - (b[i] || 0);
      if (difference) { return difference; }
    }
    return 0;
  }

  /* ---------- the answer from GitHub ---------- */

  /* Turns GitHub's answer into what the page needs, or null if it is not one
     that can be relied on. */
  function understand(answer) {
    if (!answer || !Array.isArray(answer.assets)) { return null; }

    var version = parts(String(answer.tag_name).replace(/^v/i, ''));
    var published = new Date(answer.published_at);
    if (!version || !answer.published_at || isNaN(published) || !trusted(answer.html_url)) {
      return null;
    }

    var release = {
      version: version.join('.'),
      parts: version,
      /* Eastern time, so everyone everywhere is shown the same date. */
      date: published.toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/New_York'
      }),
      page: answer.html_url,
      installer: null,
      guides: {}
    };

    answer.assets.forEach(function (file) {
      if (!file || !file.name || !trusted(file.browser_download_url)) { return; }
      if (file.name.indexOf('Braille.Macros.Setup') !== -1 && /\.exe$/i.test(file.name)) {
        release.installer = { name: file.name, url: file.browser_download_url };
      }
      release.guides[file.name] = file.browser_download_url;
    });
    return release;
  }

  /* Links are only ever made to VistaType LP's own releases. */
  function trusted(address) {
    return typeof address === 'string' && address.indexOf(PROJECT) === 0;
  }

  function ask(address) {
    var stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, PATIENCE);

    return fetch(address, { signal: stop.signal }).then(function (response) {
      if (!response.ok) { throw new Error('Answered ' + response.status); }
      return response.json();
    }).then(function (answer) {
      clearTimeout(timer);
      if (!understand(answer)) { throw new Error('Not a usable answer'); }
      return answer;
    }, function (problem) {
      clearTimeout(timer);
      throw problem;
    });
  }

  /* The usual way is to ask this site, which keeps GitHub's answer for
     everyone. GitHub can still refuse it, because Cloudflare's addresses are
     shared with other web sites. Then the reader's browser asks GitHub itself,
     and keeps that answer for fifteen minutes too. */
  function lookUp() {
    return ask(FROM_THIS_SITE).catch(function () {
      var kept = recall();
      if (kept) { return kept; }
      return ask(FROM_GITHUB).then(function (answer) {
        keep(answer);
        return answer;
      });
    });
  }

  function recall() {
    try {
      var kept = JSON.parse(localStorage.getItem(KEY));
      var age = Date.now() - kept.when;
      return age >= 0 && age < KEEP && understand(kept.answer) ? kept.answer : null;
    } catch (e) {
      return null;   /* nothing kept, or storage is turned off */
    }
  }

  function keep(answer) {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        when: Date.now(),
        answer: {
          tag_name: answer.tag_name,
          published_at: answer.published_at,
          html_url: answer.html_url,
          assets: answer.assets.map(function (file) {
            return { name: file.name, browser_download_url: file.browser_download_url };
          })
        }
      }));
    } catch (e) { /* it will be asked again next time, and that is all */ }
  }

  /* ---------- the page ---------- */

  function byId(id) { return document.getElementById(id); }

  function link(text, address) {
    var a = document.createElement('a');
    a.textContent = text;
    a.href = address;
    return a;
  }

  /* Points a link at a file and uncovers the line it is on. */
  function uncover(id, address) {
    if (!address) { return; }
    byId(id).href = address;
    byId(id).parentNode.hidden = false;
  }

  function show(release) {
    var target = release.installer ? release.installer.url : release.page;

    byId('version-line').textContent =
      'Current version: ' + release.version + ', released ' + release.date;
    byId('version-line').hidden = false;

    var buttons = document.querySelectorAll('.get-installer');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].href = target;
      buttons[i].textContent = release.installer
        ? 'Download VistaType LP ' + release.version
        : 'See version ' + release.version + ' on GitHub';
    }

    uncover('guide-lp', release.guides['VistaType-LP-Large-Print-Guide.pdf']);
    uncover('guide-brl', release.guides['VistaType-LP-Braille-Guide.pdf']);
    uncover('whats-new', release.page);
    byId('release-links').hidden = false;

    /* The Download section names the file to look for. Name the real one, or
       say nothing when there is not one to look for. */
    if (release.installer) {
      byId('installer-name').textContent = 'The installer is named ';
      var name = document.createElement('strong');
      name.textContent = release.installer.name;
      byId('installer-name').appendChild(name);
      byId('installer-name').appendChild(document.createTextNode('.'));
    } else {
      byId('installer-name').hidden = true;
    }

    compareWithReader(release, target);
  }

  function compareWithReader(release, target) {
    var theirs = parts(new URLSearchParams(location.search).get('version'));
    if (!theirs) { return; }

    var message = document.createElement('p');
    var have = 'You have version ' + theirs.join('.');
    var order = compare(theirs, release.parts);

    if (order === 0) {
      message.textContent = have + '. That is the current version.';
    } else if (order > 0) {
      message.textContent = have + ', a test version. The current released version is ' +
        release.version + '.';
    } else {
      message.textContent = have + '. Version ' + release.version + ' is available. ';
      message.appendChild(link(
        release.installer ? 'Download version ' + release.version
                          : 'See version ' + release.version + ' on GitHub',
        target));
    }

    /* This box is in the page from the start, empty, and marked as one to be
       read aloud when something is put in it. */
    byId('version-message').appendChild(message);
  }

  /* A browser too old for these keeps the plain link. */
  if (window.fetch && window.AbortController && window.URLSearchParams) {
    lookUp().then(understand).then(show).catch(function () { /* the plain link stays */ });
  }
})();
