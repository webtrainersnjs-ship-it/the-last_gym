// 円弧カードスクロール(GSAP ScrollTrigger)
if (window.gsap && window.ScrollTrigger) {
  gsap.registerPlugin(ScrollTrigger);
  const mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const stage = document.getElementById('c2');
    const cards = gsap.utils.toArray('.c2 .card');
    const lastCard = cards[cards.length - 1];
    const others = cards.slice(0, -1);
    const last = cards.length - 1;
    const hud = document.getElementById('hud');
    const bar = document.getElementById('bar');
    const steps = [...hud.querySelectorAll('li')];

    // 円の半径と、カード同士の角度差を画面サイズから決める
    const R = () => Math.max(innerHeight * 1.35, 900);
    const STEP = () => (lastCard.offsetWidth * 1.3 / R()) * 180 / Math.PI;

    gsap.set(cards, { xPercent: -50, yPercent: -50 });

    // 各段階の開始位置(タイムラインの秒数)
    const marks = [0, last, last + 1, last + 2];
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: stage,
        start: 'top top',
        end: () => '+=' + innerHeight * (last + 3.5),
        pin: true,
        scrub: 0.8,
        invalidateOnRefresh: true,
        onToggle: self => hud.classList.toggle('on', self.isActive),
        onUpdate: self => {
          bar.style.width = (self.progress * 100).toFixed(1) + '%';
          const t = self.progress * tl.duration();
          let p = 0;
          marks.forEach((m, i) => { if (t >= m) p = i; });
          steps.forEach((li, i) => li.classList.toggle('now', i === p));
        },
      },
    });

    // ① 円弧スクロール:全体を回して最後のカードを中央へ
    // 回転の中心をカードの中心から R 下に置き、i 番目を i×STEP 度だけ傾けて円周上に並べる
    tl.fromTo(cards,
      { rotation: i => i * STEP(), transformOrigin: () => `50% ${lastCard.offsetHeight / 2 + R()}px` },
      { rotation: i => (i - last) * STEP(), duration: last });

    // ② 他のカードと背景文字を消し、最後のカードの枠を全画面に広げる
    tl.to(others, { autoAlpha: 0, duration: 0.5 })
      .to('.c2-bg, .c2-head', { autoAlpha: 0, duration: 0.5 }, '<')
      .to(lastCard, {
        width: () => innerWidth, height: () => innerHeight,
        borderRadius: 0, boxShadow: 'none', duration: 1,
      }, '<');

    // ③ 中の絵をぼかし、文字を大きくする
    tl.to('.c2 .plate', { filter: 'blur(14px)', scale: 1.15, duration: 1 })
      .to('.c2 .label', { scale: 1.7, duration: 1 }, '<');

    // ④ カードの中身を消して次のシーンを出す
    tl.to('.c2 .last .inner', { autoAlpha: 0, duration: 0.6 })
      .fromTo('.c2 .next', { autoAlpha: 0, scale: 1.08 }, { autoAlpha: 1, scale: 1, duration: 0.8 }, '-=0.2')
      .to({}, { duration: 0.5 }); // 少し止めてからピンを外す

    return () => hud.classList.remove('on');
  });
}
