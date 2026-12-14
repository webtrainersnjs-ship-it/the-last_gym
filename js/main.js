/**
 * smil様 LP
 * お悩みカード → 最後のカードが画面いっぱいに拡大 → カードの内側に .solution が現れる
 *
 * 仕組み（参考デモ「円弧アニメーション」の考え方を応用）
 *  - GSAP + ScrollTrigger。1本の Timeline を scrub でスクロール量と連動させる
 *  - .worries-solution 全体を pin し、ステージ（.worries）の下端が画面下端に揃った位置から固定
 *  - ① 悩みカードを1枚ずつ表示
 *  - ② 最後のカードの left / top / width / height / 回転 をアニメーションさせ、
 *       カードの枠そのものを画面（中央カラム幅 × 画面の高さ）いっぱいまで広げる
 *       ほかのカード・カード内の文字はフェードアウト
 *  - ③ 拡大したカードの内側に .solution（同じ DOM。複製しない）をフェードイン
 *       .solution は CSS で「拡大後のカードと同じ位置（画面の高さぶん上）」に重ねてあるため、
 *       ピン解除後はそのまま通常スクロールで続きへ進む（位置ずれ・二重表示なし）
 *  - prefers-reduced-motion: reduce の場合はアニメーションせず、Figma どおりの静的レイアウト
 */
(() => {
  'use strict';

  const root = document.querySelector('.js-worries-solution');
  if (!root || !window.gsap || !window.ScrollTrigger) return;

  gsap.registerPlugin(ScrollTrigger);

  const stage = root.querySelector('.worries');
  const box = root.querySelector('.js-worries-box');
  const cards = gsap.utils.toArray('.js-worries-card', root);
  const solution = root.querySelector('.js-solution');
  const solutionHeading = root.querySelector('.js-solution-heading');
  if (!stage || !box || cards.length === 0 || !solution) return;

  const lastCard = cards[cards.length - 1];
  const otherCards = cards.slice(0, -1);
  const lastCardText = lastCard.querySelector('.worries-box__text');

  const mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    // ---------------------------------------------------------
    // レイアウト用の値（リサイズ・リフレッシュごとに再計算）
    // ---------------------------------------------------------
    const viewportHeight = () => window.innerHeight;

    // CSS 側（ステージの高さ・.solution の重なり位置）と JS 側で同じ高さを使う
    const setStageHeight = () => {
      root.style.setProperty('--stage-vh', `${viewportHeight()}px`);
    };

    // 拡大後のカード：ステージ（中央カラム）の幅 × 画面の高さ。
    // 座標は .worries-box を基準にした left / top
    const expandedRect = () => {
      const stageRect = stage.getBoundingClientRect();
      const boxRect = box.getBoundingClientRect();
      const visibleTop = stageRect.height - viewportHeight(); // ピン中に画面上端となるステージ内の位置
      const bleed = 1; // 小数点の丸めで端に隙間が出ないよう 1px ずつはみ出させる
      return {
        left: stageRect.left - boxRect.left - bleed,
        top: visibleTop - (boxRect.top - stageRect.top) - bleed,
        width: stageRect.width + bleed * 2,
        height: viewportHeight() + bleed * 2,
      };
    };

    root.classList.add('is-animated');
    setStageHeight();
    ScrollTrigger.addEventListener('refreshInit', setStageHeight);

    // ---------------------------------------------------------
    // 初期状態
    // ---------------------------------------------------------
    gsap.set(cards, { autoAlpha: 0, y: 48, scale: 0.86 });
    gsap.set(solution, { autoAlpha: 0 });

    // ---------------------------------------------------------
    // Timeline（カード表示 → 拡大 → 中身の切り替え → .solution 表示）
    // ---------------------------------------------------------
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: stage,
        start: 'bottom bottom',
        end: () => `+=${Math.round(viewportHeight() * 4.2)}`,
        pin: root,
        scrub: 0.8,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });

    // ① 悩みカードを1枚ずつ表示
    cards.forEach((card, i) => {
      tl.to(card, { autoAlpha: 1, y: 0, scale: 1, duration: 0.6, ease: 'power2.out' }, i * 0.75);
    });

    // 最後のカードを見せる間
    tl.to({}, { duration: 0.5 });

    // ② 最後のカードが手前に迫り、枠ごと画面いっぱいに広がる
    tl.addLabel('expand')
      .set(box, { zIndex: 10 }, 'expand') // 見出し・女性画像より手前へ
      .to(otherCards, { autoAlpha: 0, scale: 0.92, duration: 0.6 }, 'expand')
      .to(lastCardText, { autoAlpha: 0, duration: 0.45 }, 'expand')
      .to(
        lastCard,
        {
          left: () => expandedRect().left,
          top: () => expandedRect().top,
          width: () => expandedRect().width,
          height: () => expandedRect().height,
          rotation: 0, // 付箋の傾きを戻す（CSS の rotate は GSAP が transform に取り込む）
          '--card-alpha': 1, // 半透明の付箋 → 不透明な面にして背面を隠す
          duration: 1.6,
          ease: 'power2.inOut',
        },
        'expand'
      );

    // ③ 拡大したカードの内側に .solution を表示
    tl.addLabel('reveal')
      .to(solution, { autoAlpha: 1, duration: 0.8 }, 'reveal')
      .from(solutionHeading, { y: 32, duration: 0.8, ease: 'power2.out' }, 'reveal')
      .to({}, { duration: 0.4 }); // 見出しを読ませる間 → ピン解除して通常スクロールへ

    return () => {
      ScrollTrigger.removeEventListener('refreshInit', setStageHeight);
      root.classList.remove('is-animated');
      root.style.removeProperty('--stage-vh');
    };
  });

  // 画像・Web フォントの読み込みで高さが変わるため、読み込み完了後に再計算
  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
