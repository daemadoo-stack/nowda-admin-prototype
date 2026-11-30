/* 나우다 관리자 화면설계서 — 페이지 안 목차의 현재 위치 강조
   - [data-toc] 안의 '#아이디' 링크 중, 지금 읽고 있는 절의 링크에 aria-current="location"을 붙인다.
   - 저장소(localStorage 등)를 쓰지 않는다. 이 파일이 없거나 실행되지 않아도 문서는 그대로 읽힌다. */
(function () {
  'use strict';

  var toc = document.querySelector('[data-toc]');
  if (!toc || !('IntersectionObserver' in window)) return;

  var links = Array.prototype.slice.call(toc.querySelectorAll('a[href^="#"]'));
  var linkById = {};
  var targets = [];

  links.forEach(function (a) {
    var id = decodeURIComponent(a.getAttribute('href').slice(1));
    var el = id && document.getElementById(id);
    if (el && !linkById[id]) {
      linkById[id] = a;
      targets.push(el);
    }
  });
  if (!targets.length) return;

  var visible = {};
  var currentId = null;

  function mark(id) {
    if (!id || id === currentId) return;
    currentId = id;
    links.forEach(function (a) { a.removeAttribute('aria-current'); });
    linkById[id].setAttribute('aria-current', 'location');
  }

  function update() {
    for (var i = 0; i < targets.length; i++) {
      if (visible[targets[i].id]) {
        mark(targets[i].id);
        return;
      }
    }
  }

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      visible[entry.target.id] = entry.isIntersecting;
    });
    update();
  }, { rootMargin: '-12% 0px -68% 0px', threshold: 0 });

  targets.forEach(function (el) { observer.observe(el); });
})();
