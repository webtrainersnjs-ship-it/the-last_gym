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
 *       カード内の文字も同じ進行度・同じイージングで font-size を拡大し、枠と一体で大きくする
 *       （文字の大きさはカードの幅に比例。最終的に左右 20px の余白に収まる大きさを上限にする）
 *       ほかのカードはフェードアウト
 *  - ③ 枠が画面いっぱいになったら、カードの内側で悩みの文字をフェードアウト
 *  - ④ カードは消さずにそのまま .solution の枠として残し、その上に .solution の背景（Figma どおり）をフェードイン。
 *       上部のピンクはカードと同じ配色なので、カードの面がそのまま .solution の背景につながる。
 *       その内側に .solution（同じ DOM。複製しない）の見出し → 縦ライン → その他のコンテンツを順に表示
 *       カードの下端は .solution の下端まで伸ばすので、ピン解除後にスクロールしても
 *       .solution の中身がカードの枠からはみ出さない（伸びる部分は画面の外なので見えない）
 *     .solution は CSS で「拡大後のカードと同じ位置（画面の高さぶん上）」に重ね、背景の不透明度を --solution-bg で制御。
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

    // カード内の文字の拡大後の font-size
    //  - カードの幅の拡大率に比例させる（枠と文字が同じ比率で大きくなる）
    //  - ただし最終状態で左右に side-padding（20px）の余白が残る大きさを上限にする
    const textBaseSize = parseFloat(getComputedStyle(lastCardText).fontSize);
    const cardBaseWidth = lastCard.offsetWidth;
    const sidePadding = 20;
    const expandedTextSize = () => {
      const currentSize = parseFloat(getComputedStyle(lastCardText).fontSize);
      const textWidthPerPx = lastCardText.offsetWidth / currentSize; // 1px あたりの文字幅（大きさに依存しない）
      const frameWidth = expandedRect().width;
      const byRatio = textBaseSize * (frameWidth / cardBaseWidth);
      const byFit = (frameWidth - sidePadding * 2) / textWidthPerPx;
      return Math.min(byRatio, byFit);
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
    gsap.set(solution, { '--solution-bg': 0 });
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
        end: () => `+=${Math.round(viewportHeight() * 5.3)}`,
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
      )
      // カード内の文字も、枠と同じ時間・同じイージングで拡大（＝枠の拡大と同期）
      .to(
        lastCardText,
        { fontSize: () => expandedTextSize(), duration: 1.6, ease: 'power2.inOut' },
        'expand'
      );

    // ③ 画面いっぱいに広がった状態で文字を少し見せてから、カードの内側でフェードアウト（カード自体は消さない）
    tl.addLabel('switch', 'expand+=1.75')
      .to(lastCardText, { autoAlpha: 0, y: -16, duration: 0.5 }, 'switch');

    // ④ カードを .solution の枠として残したまま、その内側に .solution を展開
    //    カードの下端は画面の外で .solution の下端まで伸ばす（見えている枠は画面いっぱいのまま）
    tl.addLabel('reveal', 'switch+=0.4')
      .to(lastCard, { height: () => frameHeight(), duration: 0.8 }, 'reveal')
      // .solution の背景（Figma：上部ピンク＋白い波形 / 白）をカードの上にフェードイン
      .to(solution, { '--solution-bg': 1, duration: 0.7 }, 'reveal')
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

/**
 * よくある質問：アコーディオン
 *  - 質問は <button>。aria-expanded / aria-controls で回答（role="region"）と関連付け
 *  - 各質問は独立して開閉（ほかの質問は自動で閉じない）
 *  - 開閉は GSAP で高さと不透明度をなめらかに変化させる（prefers-reduced-motion: reduce のときは即時）
 *  - JS が動かない環境では、HTML のとおり回答を表示したまま（aria-expanded="true"）
 */
(() => {
  'use strict';

  const buttons = document.querySelectorAll('.js-faq-button');
  if (buttons.length === 0) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canAnimate = () => Boolean(window.gsap) && !reducedMotion.matches;

  buttons.forEach((button) => {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    if (!panel) return;

    const setOpen = (open, animate) => {
      button.setAttribute('aria-expanded', String(open));

      if (!animate || !canAnimate()) {
        if (window.gsap) gsap.killTweensOf(panel);
        panel.hidden = !open;
        panel.style.removeProperty('height');
        panel.style.removeProperty('opacity');
        return;
      }

      // 開閉の途中で再度押された場合も、いまの高さから続けて動かす
      const currentHeight = panel.hidden ? 0 : panel.getBoundingClientRect().height;
      const currentOpacity = panel.hidden ? 0 : Number(getComputedStyle(panel).opacity);
      gsap.killTweensOf(panel);

      if (open) {
        panel.hidden = false;
        gsap.fromTo(
          panel,
          { height: currentHeight, opacity: currentOpacity },
          { height: 'auto', opacity: 1, duration: 0.45, ease: 'power2.out', clearProps: 'height,opacity' }
        );
      } else {
        gsap.fromTo(
          panel,
          { height: currentHeight, opacity: currentOpacity },
          {
            height: 0,
            opacity: 0,
            duration: 0.35,
            ease: 'power2.inOut',
            onComplete: () => {
              panel.hidden = true;
              gsap.set(panel, { clearProps: 'height,opacity' });
            },
          }
        );
      }
    };

    // 初期状態：すべて閉じる
    setOpen(false, false);

    button.addEventListener('click', () => {
      setOpen(button.getAttribute('aria-expanded') !== 'true', true);
    });
  });
})();

/**
 * .area__en / .support__title：画面に入ったら、左から1文字ずつふわっと表示
 *  - 文字を <span class="u-char" aria-hidden="true"> に分割し、読み上げ用に元の文を
 *    .u-visually-hidden で1つだけ持たせる（文字ごとに区切って読まれないようにする）
 *  - opacity + transform（＋わずかなぼかし）を、文字ごとに少しずつずらして変化させる（参考動画のテンポに合わせる）
 *  - ScrollTrigger（once）で1回だけ発火。完了後は元のテキスト（HTML）に戻す
 *  - prefers-reduced-motion: reduce のときはアニメーションせず、そのまま表示
 */
(() => {
  'use strict';

  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  const targets = gsap.utils.toArray('.area__en, .support__title');
  if (targets.length === 0) return;

  // 要素内のテキストを1文字ずつの span に分割（<br> や行ごとの span などの構造はそのまま残す）
  const splitChars = (element) => {
    const chars = [];
    const walk = (node) => {
      Array.from(node.childNodes).forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const fragment = document.createDocumentFragment();
          Array.from(child.textContent).forEach((char) => {
            if (/\s/.test(char)) {
              fragment.append(char);
              return;
            }
            const span = document.createElement('span');
            span.className = 'u-char';
            span.setAttribute('aria-hidden', 'true');
            span.textContent = char;
            fragment.append(span);
            chars.push(span);
          });
          child.replaceWith(fragment);
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          walk(child);
        }
      });
    };
    walk(element);
    return chars;
  };

  const mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const originals = new Map();

    const restore = (element) => {
      if (!originals.has(element)) return;
      element.innerHTML = originals.get(element);
      originals.delete(element);
    };

    targets.forEach((element) => {
      // 読み上げ用の文（改行は空白に）
      const label = element.innerText.replace(/\s*\n\s*/g, ' ').trim();
      originals.set(element, element.innerHTML);

      const chars = splitChars(element);
      const hiddenLabel = document.createElement('span');
      hiddenLabel.className = 'u-visually-hidden';
      hiddenLabel.textContent = label;
      // 末尾に追加する（先頭に入れると、行の :nth-child() 指定がずれるため）
      element.append(hiddenLabel);

      // 表示前の状態は gsap.set で明示的に指定する
      // （from + scrollTrigger だと、ScrollTrigger の再計算のタイミングによって初期状態が外れることがあるため）
      gsap.set(chars, { autoAlpha: 0, x: -4, y: 3, filter: 'blur(3px)' });

      // 参考動画：1文字ずつ約 0.03〜0.04 秒間隔で、わずかなぼかし・ずれから素早く定位置に収まる
      gsap.to(chars, {
        autoAlpha: 1,
        x: 0,
        y: 0,
        filter: 'blur(0px)',
        duration: 0.45,
        ease: 'power2.out',
        stagger: 0.04,
        clearProps: 'all',
        scrollTrigger: {
          trigger: element,
          start: 'top 85%',
          once: true,
        },
        onComplete: () => restore(element),
      });
    });

    // 設定の切り替えなどで途中解除されたときも、元のテキストに戻す
    return () => {
      Array.from(originals.keys()).forEach(restore);
    };
  });
})();
