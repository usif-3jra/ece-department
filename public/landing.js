/* Portal landing page (landing.html): menu, section reveal, the ring, tagline words. */
(function () {
  document.documentElement.classList.add('js');
  document.addEventListener('DOMContentLoaded', function () {
    var $ = function (q) { return [].slice.call(document.querySelectorAll(q)); };
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Phone menu
    var burger = document.querySelector('.burger'), sheet = document.querySelector('.sheet');
    function menu(open) {
      sheet.classList.toggle('open', open); sheet.inert = !open;
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      document.body.style.overflow = open ? 'hidden' : '';
    }
    burger.addEventListener('click', function () { menu(burger.getAttribute('aria-expanded') !== 'true'); });
    sheet.addEventListener('click', function (e) { if (e.target.closest('a')) menu(false); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheet.classList.contains('open')) { menu(false); burger.focus(); } });
    matchMedia('(min-width: 1021px)').addEventListener('change', function (e) { if (e.matches) menu(false); });

    // Each section rises once
    var up = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); up.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    $('.rise').forEach(function (n) { up.observe(n); });

    // Pointing at a system shows what it does in the middle of the ring
    var hubText = document.querySelector('.hub p'), rest = hubText.textContent;
    $('.leaf').forEach(function (l) {
      function show() { hubText.textContent = l.dataset.say; } function hide() { hubText.textContent = rest; }
      l.addEventListener('pointerenter', show); l.addEventListener('pointerleave', hide);
      l.addEventListener('focus', show); l.addEventListener('blur', hide);
    });

    // Tagline words light up one after another while the section crosses the screen
    var say = document.querySelector('.say');
    if (say && !still) {
      var words = [];
      say.querySelectorAll('span.line').forEach(function (line) {
        var parts = line.textContent.trim().split(/\s+/); line.textContent = '';
        parts.forEach(function (t, i) { var s = document.createElement('span'); s.className = 'w'; s.textContent = t; if (i) line.append(' '); line.append(s); words.push(s); });
      });
      var queued = false;
      var paint = function () {
        queued = false;
        var r = say.getBoundingClientRect(), h = innerHeight;
        var n = Math.round(words.length * (h * .85 - r.top) / (h * .5));
        words.forEach(function (w, i) { w.classList.toggle('on', i < n); });
      };
      addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(paint); } }, { passive: true });
      paint();
    }
  });
})();
