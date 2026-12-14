/**
 * smil様 LP
 * お悩みカード → 最後のカードが画面いっぱいに拡大 → そのカードの内側に .solution が展開される
 *
 * 仕組み（参考デモ「円弧アニメーション」の ②〜④ の考え方を応用）
 *  - GSAP + ScrollTrigger。1本の Timeline を scrub でスクロール量と連動させる
 *  - .worries-solution 全体を pin し、ステージ（.worries）の下端が画面下端に揃った位置から固定
 *  - ① 悩みカードを1枚ずつ表示
 *  - ② 最後のカードの left / top / width / height / 回転 をアニメーションさせ、
 *       カードの枠そのものを画面（中央カラム幅 × 画面の高さ）いっぱいまで広げる
 *       （scale ではなく枠を広げるので、カード内の文字の大きさは変わらない）
 *       ほかのカードはフェードアウト
 *  - ③ 枠が画面いっぱいになったら、カードの内側で悩みの文字をフェードアウト
 *  - ④ カードは消さずにそのまま .solution の背景（枠）として残し、
 *       その内側に .solution（同じ DOM。複製しない）の見出し → 縦ライン → その他のコンテンツを順に表示
 *       カードの下端は .solution の下端まで伸ばすので、ピン解除後にスクロールしても
 *       .solution の中身がカードの枠からはみ出さない（伸びる部分は画面の外なので見えない）
 *     .solution は CSS で「拡大後のカードと同じ位置（画面の高さぶん上）」に重ね、背景を透過させてある。
 *     ピン解除後はそのまま通常スクロールで続きへ進む（位置ずれ・二重表示なし）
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
  const solutionHead = root.querySelector('.js-solution-head');
  const solutionHeading = root.querySelector('.js-solution-heading');
  const solutionItems = gsap.utils.toArray('.js-solution-item', root);
  if (!stage || !box || cards.length === 0 || !solution || !solutionHead) return;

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

    // .solution 表示後のカードの高さ：.solution の下端まで（画面より短い場合は画面の高さ）。
    // カードの上端は .solution の上端より bleed ぶん上にあるので、その分を足す
    const frameHeight = () => Math.max(solution.offsetHeight + 1, viewportHeight() + 2);

    root.classList.add('is-animated');
    setStageHeight();
    ScrollTrigger.addEventListener('refreshInit', setStageHeight);

    // ---------------------------------------------------------
    // 初期状態
    // ---------------------------------------------------------
    // .solution 自体は透過したまま表示しておき（背景はカードが受け持つ）、中身だけを隠しておく
    gsap.set(cards, { autoAlpha: 0, y: 48, scale: 0.86 });
    gsap.set(solutionHead, { autoAlpha: 0, '--head-line': 0 });
    gsap.set(solutionItems, { autoAlpha: 0, y: 32 });

    // ---------------------------------------------------------
    // Timeline（カード表示 → 拡大 → 中身の切り替え → .solution 表示）
    // ---------------------------------------------------------
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: stage,
        start: 'bottom bottom',
        end: () => `+=${Math.round(viewportHeight() * 5)}`,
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
      .to(
        lastCard,
        {
          left: () => expandedRect().left,
          top: () => expandedRect().top,
          width: () => expandedRect().width,
          height: () => expandedRect().height,
          rotation: 0, // 付箋の傾きを戻す（CSS の rotate は GSAP が transform に取り込む）
          '--card-alpha': 1, // 半透明の付箋 → 不透明な面にして背面を隠す
          boxShadow: '0px 0px 0px rgba(0, 0, 0, 0)', // 画面いっぱいになったら影は不要
          duration: 1.6,
          ease: 'power2.inOut',
        },
        'expand'
      );

    // ③ 拡大したカードの内側で、悩みの文字をフェードアウト（カード自体は消さない）
    tl.addLabel('switch', 'expand+=1.3')
      .to(lastCardText, { autoAlpha: 0, y: -16, duration: 0.5 }, 'switch');

    // ④ カードを .solution の枠として残したまま、その内側に .solution を展開
    //    カードの下端は画面の外で .solution の下端まで伸ばす（見えている枠は画面いっぱいのまま）
    tl.addLabel('reveal', 'switch+=0.4')
      .to(lastCard, { height: () => frameHeight(), duration: 0.8 }, 'reveal')
      .fromTo(solutionHead, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.7 }, 'reveal')
      .from(solutionHeading, { y: 32, duration: 0.7, ease: 'power2.out' }, 'reveal')
      .to(solutionHead, { '--head-line': 1, duration: 0.5, ease: 'power1.inOut' }, 'reveal+=0.5')
      .to(
        solutionItems,
        { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power2.out', stagger: 0.25 },
        'reveal+=0.8'
      )
      .to({}, { duration: 0.4 }); // 読ませる間 → ピン解除して通常スクロールへ

    return () => {
      ScrollTrigger.removeEventListener('refreshInit', setStageHeight);
      root.classList.remove('is-animated');
      root.style.removeProperty('--stage-vh');
    };
  });

  // 画像・Web フォントの読み込みで高さが変わるため、読み込み完了後に再計算
  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
