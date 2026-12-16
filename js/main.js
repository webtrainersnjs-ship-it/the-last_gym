(function () {
  'use strict';

  /* スワイプ（ドラッグ）検知 */
  function onSwipe(el, callback) {
    var startX = null;
    var startY = null;
    el.addEventListener('pointerdown', function (e) {
      startX = e.clientX;
      startY = e.clientY;
    });
    el.addEventListener('pointerup', function (e) {
      if (startX === null) return;
      var dx = e.clientX - startX;
      var dy = e.clientY - startY;
      startX = null;
      if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) {
        callback(dx < 0 ? 1 : -1);
      }
    });
    el.addEventListener('pointercancel', function () {
      startX = null;
    });
  }

  /* ビフォーアフタースライダー */
  function initBaSlider(root) {
    var track = root.querySelector('.ba__track');
    var panels = root.querySelectorAll('.ba__panel');
    var dots = root.querySelectorAll('.ba__dot');
    var count = panels.length;
    var current = 2; // デザイン上の表示（3枚目）を初期表示

    function go(index) {
      current = (index + count) % count;
      track.style.transform = 'translateX(' + (-100 * current) + '%)';
      dots.forEach(function (dot, i) {
        dot.classList.toggle('is-active', i === current);
        dot.setAttribute('aria-selected', i === current ? 'true' : 'false');
      });
    }

    dots.forEach(function (dot, i) {
      dot.addEventListener('click', function () {
        go(i);
      });
    });
    onSwipe(root.querySelector('.ba__viewport'), function (dir) {
      go(current + dir);
    });

    track.style.transition = 'none';
    go(current);
    track.getBoundingClientRect();
    track.style.transition = '';
  }

  /* 店舗スライダー（中央寄せ・ループ） */
  function initShopSlider(root) {
    var track = root.querySelector('.shop-slider__track');
    var items = Array.prototype.slice.call(track.children);
    var count = items.length;
    var clones = 2;
    var start = 2; // デザイン上の中央表示（3枚目）を初期表示
    var pos;
    var timer = null;
    var interval = 4000;

    items.slice(-clones).reverse().forEach(function (item) {
      track.insertBefore(item.cloneNode(true), track.firstChild);
    });
    items.slice(0, clones).forEach(function (item) {
      track.appendChild(item.cloneNode(true));
    });
    Array.prototype.forEach.call(track.children, function (item, i) {
      if (i < clones || i >= clones + count) item.setAttribute('aria-hidden', 'true');
    });

    function render(animate) {
      var itemWidth = track.children[0].getBoundingClientRect().width;
      var offset = (root.clientWidth - itemWidth) / 2 - pos * itemWidth;
      track.classList.toggle('is-animating', animate);
      track.style.transform = 'translateX(' + offset + 'px)';
    }

    function go(next) {
      pos = next;
      render(true);
    }

    track.addEventListener('transitionend', function () {
      if (pos >= clones + count) {
        pos -= count;
        render(false);
      } else if (pos < clones) {
        pos += count;
        render(false);
      }
    });

    function play() {
      stop();
      timer = setInterval(function () {
        go(pos + 1);
      }, interval);
    }

    function stop() {
      if (timer) clearInterval(timer);
      timer = null;
    }

    onSwipe(root, function (dir) {
      go(pos + dir);
      play();
    });

    window.addEventListener('resize', function () {
      render(false);
    });

    pos = clones + start;
    render(false);
    play();
  }

  /* FAQアコーディオン（各質問を個別に開閉） */
  document.querySelectorAll('.faq__head').forEach(function (head) {
    head.addEventListener('click', function () {
      var item = head.closest('.faq__item');
      var open = item.classList.toggle('is-open');
      head.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });

  document.querySelectorAll('[data-ba-slider]').forEach(initBaSlider);
  document.querySelectorAll('[data-shop-slider]').forEach(initShopSlider);
})();
