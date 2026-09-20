/* VistaType LP — the Colors switch in the bar at the top of every page.
 *
 * The site follows the reader's own machine on its own, with no help from this
 * file. The stylesheet asks the browser which way the system is set, and the
 * artwork asks the same question for itself. All this file adds is a way to
 * overrule that from the page, for a reader whose computer is set one way but
 * who wants this site the other.
 *
 * The choice is remembered by that one browser on that one machine. Nothing is
 * sent anywhere and there are no cookies.
 *
 * With JavaScript turned off, none of this runs, the switch is never shown, and
 * the site behaves exactly as it did before the switch existed.
 */
(function () {
  'use strict';

  var KEY = 'vistatypelp-colors';
  var page = document.documentElement;

  /* Lets the stylesheet show the switch. This runs while the page is still
     being read in, before anything has been drawn. */
  page.className += (page.className ? ' ' : '') + 'js';

  function remembered() {
    try {
      var saved = localStorage.getItem(KEY);
      return saved === 'light' || saved === 'dark' ? saved : 'system';
    } catch (e) {
      /* Private browsing, or storage turned off. Follow the machine. */
      return 'system';
    }
  }

  function remember(choice) {
    try {
      if (choice === 'system') {
        localStorage.removeItem(KEY);
      } else {
        localStorage.setItem(KEY, choice);
      }
    } catch (e) {
      /* Nothing to be done, and nothing worth bothering the reader about. The
         page still changes; it just will not still be that way next visit. */
    }
  }

  /* Three things pick light or dark for themselves by asking the browser about
     the machine's setting, and none of them can see a choice made on the page:
     the two tags that tell the browser what color to paint its own trim, and
     the second drawing of Jerry's mark inside each <picture>.

     So when there is a choice, their questions are rewritten — the one that
     belongs to the chosen appearance is told to always match, and the other
     never to. Going back to System puts the original questions back, which is
     why each one is kept the first time it is touched. */
  function retune(tags, choice) {
    for (var i = 0; i < tags.length; i++) {
      var tag = tags[i];
      var asked = tag.getAttribute('data-asked');

      if (asked === null) {
        asked = tag.getAttribute('media') || '';
        tag.setAttribute('data-asked', asked);
      }

      if (choice === 'system') {
        tag.setAttribute('media', asked);
      } else {
        var isTheDarkOne = asked.indexOf('dark') !== -1;
        tag.setAttribute('media', (choice === 'dark') === isTheDarkOne ? 'all' : 'not all');
      }
    }
  }

  function apply(choice) {
    if (choice === 'system') {
      page.removeAttribute('data-theme');
    } else {
      page.setAttribute('data-theme', choice);
    }

    retune(document.querySelectorAll('meta[name="theme-color"]'), choice);
    retune(document.querySelectorAll('picture source[media]'), choice);
  }

  function connect() {
    var choice = remembered();
    var box = document.querySelector('.theme-switch');

    if (box) {
      var chosen = box.querySelector('input[value="' + choice + '"]');
      if (chosen) { chosen.checked = true; }

      box.addEventListener('change', function (event) {
        remember(event.target.value);
        apply(event.target.value);
      });
    }

    /* Again, because the pictures are only now in the page. */
    apply(choice);
  }

  /* The colors go on immediately, before the page is drawn, so nobody sees it
     flash the wrong way round. The switch is wired up once the rest of the
     page has been read in. */
  apply(remembered());

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', connect);
  } else {
    connect();
  }
})();
