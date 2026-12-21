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

  // PC（左右の固定カラムを表示する幅。CSS の mq(pc) と同じ条件）と SP で、ピン留めの位置を分ける
  mm.add(
    {
      motion: '(prefers-reduced-motion: no-preference)',
      pc: '(min-width: 1024px)',
    },
    (context) => {
      if (!context.conditions.motion) return undefined;
      const isPC = context.conditions.pc;

      // ---------------------------------------------------------
      // レイアウト用の値（リサイズ・リフレッシュごとに再計算）
      // ---------------------------------------------------------
      const viewportHeight = () => window.innerHeight;

      // ピン留め中に「画面の上端」になるステージ内の位置（ステージ上端からの距離）
      //  - SP：ステージの下端を画面の下端に揃える（従来どおり）
      //  - PC：カードのエリア（.worries-box）の中心を画面の中央に揃える
      const pinOffset = () => {
        if (!isPC) return stage.offsetHeight - viewportHeight();
        return box.offsetTop + box.offsetHeight / 2 - viewportHeight() / 2;
      };

      // CSS 側（ステージの高さ・.solution の重なり位置）と JS 側で同じ値を使う
      //  --solution-shift（PC のみ使用）：拡大後のカード＝画面の上端に .solution の上端を合わせる
      const setStageHeight = () => {
        root.style.setProperty('--stage-vh', `${viewportHeight()}px`);
        if (isPC) {
          root.style.setProperty('--solution-shift', `${pinOffset() - stage.offsetHeight}px`);
        }
      };

      // 拡大後のカード：ステージ（中央カラム）の幅 × 画面の高さ。
      // 座標は .worries-box を基準にした left / top
      const expandedRect = () => {
        const stageRect = stage.getBoundingClientRect();
        const boxRect = box.getBoundingClientRect();
        const visibleTop = pinOffset(); // ピン中に画面上端となるステージ内の位置
        const bleed = 1; // 小数点の丸めで端に隙間が出ないよう 1px ずつはみ出させる
        return {
          left: stageRect.left - boxRect.left - bleed,
          top: visibleTop - (boxRect.top - stageRect.top) - bleed,
          width: stageRect.width + bleed * 2,
          height: viewportHeight() + bleed * 2,
        };
      };

      // カード内の文字の拡大後の font-size
      //  - 枠と同じ時間・イージングで拡大するが、拡大率はカード本体より控えめにする
      //    （カードの拡大率に合わせると文字が画面いっぱいに巨大化して圧迫感が出るため、最大 TEXT_MAX_SCALE 倍）
      //  - 最終状態で左右に side-padding（20px）の余白が残る大きさも上限にする
      const TEXT_MAX_SCALE = 1.75; // 16px → 28px
      const textBaseSize = parseFloat(getComputedStyle(lastCardText).fontSize);
      const cardBaseWidth = lastCard.offsetWidth;
      const sidePadding = 20;
      const expandedTextSize = () => {
        const currentSize = parseFloat(getComputedStyle(lastCardText).fontSize);
        const textWidthPerPx = lastCardText.offsetWidth / currentSize; // 1px あたりの文字幅（大きさに依存しない）
        const frameWidth = expandedRect().width;
        const byRatio = textBaseSize * Math.min(frameWidth / cardBaseWidth, TEXT_MAX_SCALE);
        const byFit = (frameWidth - sidePadding * 2) / textWidthPerPx;
        return Math.min(byRatio, byFit);
      };

      // .solution 表示後のカードの高さ：.solution の下端まで（画面より短い場合は画面の高さ）。
      // カードの上端は .solution の上端より bleed ぶん上にあるので、その分を足す
      const frameHeight = () => Math.max(solution.offsetHeight + 1, viewportHeight() + 2);

      root.classList.add('is-animated');
      root.classList.toggle('is-pc', isPC);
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
      // スクロールへの追従：
      //  - scrub は「スクロール位置に追いつくまでの秒数」。大きいほど遅れて動き、小さいほどホイールの刻みが出やすい。
      //    0.8 → 0.6 秒にして、速いスクロールでの遅れを減らしつつ、ゆっくり（ホイールの刻み）でも段差なく追従させる
      //  - イージング指定のない tween（フェード等）は sine.inOut にして、動き出し・止まり際の急な変化をなくす
      const tl = gsap.timeline({
        defaults: { ease: 'sine.inOut' },
        scrollTrigger: {
          trigger: stage,
          // SP：ステージ下端＝画面下端（従来どおり） / PC：カードのエリアの中心＝画面の中央
          start: isPC ? () => `top+=${pinOffset()} top` : 'bottom bottom',
          end: () => `+=${Math.round(viewportHeight() * 5.3)}`,
          pin: root,
          scrub: 0.6,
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
        root.classList.remove('is-animated', 'is-pc');
        root.style.removeProperty('--stage-vh');
        root.style.removeProperty('--solution-shift');
      };
    }
  );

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
 * .area__en / .support__title / .reason__title：画面に入ったら、左から1文字ずつふわっと表示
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

  const targets = gsap.utils.toArray('.area__en, .support__title, .reason__title');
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

/**
 * FV：読み込み時に順番に表示（スクロール連動なし・1回だけ）
 *  1. 「女性専用×24時間ジム」と smil のロゴ：ふわっとフェードイン + 軽く浮き上がる
 *  2. 「キレイも健康も。わたしのペースで」：.area__en と同じ文字アニメーションで1文字ずつ表示
 *  3. 「忙しい毎日に、続けられる場所を。」：同上（2 がほぼ表示し終わってから）
 *  4. 下部の4つの丸：同時にふわっとフェードイン（3 がほぼ表示し終わってから）
 *  - 文字アニメーションの値（初期状態・時間・イージング・間隔）は .area__en の処理と同じ
 *    （既存の処理は共通化のために書き換えず、FV 専用にここで同じ値を使う）
 *  - 読み上げ用の文を .u-visually-hidden で1つだけ持たせ、完了後は元のテキスト（HTML）に戻す
 *  - prefers-reduced-motion: reduce のときはアニメーションせず、そのまま表示
 *  - JS 実行前に一瞬表示されないよう、<head> で html に .is-fv-pending を付けて隠しておき、
 *    初期状態を設定してから外す
 */
(() => {
  'use strict';

  const root = document.documentElement;
  const fv = document.querySelector('.fv');

  if (!fv || !window.gsap) {
    root.classList.remove('is-fv-pending');
    return;
  }

  const brand = fv.querySelectorAll('.fv__catch, .fv__logo');
  const texts = [fv.querySelector('.fv__title'), fv.querySelector('.fv__lead')].filter(Boolean);
  const features = fv.querySelectorAll('.fv__feature');

  // 要素内のテキストを1文字ずつの span に分割（<br> などの構造はそのまま残す。.area__en の処理と同じ）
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

    const charGroups = texts.map((element) => {
      const label = element.innerText.replace(/\s*\n\s*/g, ' ').trim();
      originals.set(element, element.innerHTML);

      const chars = splitChars(element);
      const hiddenLabel = document.createElement('span');
      hiddenLabel.className = 'u-visually-hidden';
      hiddenLabel.textContent = label;
      element.append(hiddenLabel);
      return { element, chars };
    });

    // 初期状態
    gsap.set(brand, { autoAlpha: 0, y: 16 });
    charGroups.forEach(({ chars }) => {
      gsap.set(chars, { autoAlpha: 0, x: -4, y: 3, filter: 'blur(3px)' });
    });
    gsap.set(features, { autoAlpha: 0, y: 10 });
    root.classList.remove('is-fv-pending');

    // 順番は 1 → 2 → 3 → 4 のまま。各演出の速さ・動きは変えず、待ち時間だけを詰める
    //  - 再生開始までの待ち：0.3 秒 → 0.1 秒
    //  - 次の演出は、前の演出が見た目上ほぼ表示し終わった時点（イージングの最後のゆるやかな部分）で始める
    const START_DELAY = 0.1;
    const OVERLAP = {
      title: 0.35, // ロゴ表示の終わりの 0.35 秒と重ねる
      lead: 0.2, // メインテキストの最後の文字の終わりの 0.2 秒と重ねる
      features: 0.3, // リード文の最後の文字の終わりの 0.3 秒と重ねる
    };
    const tl = gsap.timeline({ delay: START_DELAY });

    // 1. キャッチ + ロゴ
    tl.to(brand, {
      autoAlpha: 1,
      y: 0,
      duration: 0.9,
      ease: 'power2.out',
      stagger: 0.15,
      clearProps: 'all',
    });

    // 2・3. メインテキスト → リード文（.area__en と同じ動き・速さ）
    charGroups.forEach(({ element, chars }, index) => {
      tl.to(chars, {
        autoAlpha: 1,
        x: 0,
        y: 0,
        filter: 'blur(0px)',
        duration: 0.45,
        ease: 'power2.out',
        stagger: 0.04,
        clearProps: 'all',
        onComplete: () => restore(element),
      }, `-=${index === 0 ? OVERLAP.title : OVERLAP.lead}`);
    });

    // 4. 4つの丸（同時に）
    tl.to(features, {
      autoAlpha: 1,
      y: 0,
      duration: 0.9,
      ease: 'power2.out',
      clearProps: 'all',
    }, `-=${OVERLAP.features}`);

    return () => {
      tl.kill();
      Array.from(originals.keys()).forEach(restore);
      gsap.set([...brand, ...features], { clearProps: 'all' });
    };
  });

  // 動きを減らす設定のとき（上の処理が動かないとき）も確実に表示する
  root.classList.remove('is-fv-pending');
})();

/**
 * 入会の流れ（.flow__slider）：前後のカードを小さく表示
 *  - スライダーの移動・切り替え（横スクロール + scroll-snap）はそのまま
 *  - スナップ位置の基準はスライドの枠（li.flow__slide）。縮小・移動は中のカード（.flow__item）にだけかける
 *    （枠ごと変形すると、ブラウザが変形後の位置でスナップしてしまうため）
 *  - 各スライドの中心と、スライダーの中心との距離に応じて縮小（中央：等倍 / 隣：NEXT_SCALE 倍）
 *  - 縮小したカードは中央のカードに少し寄せ、画面の端から一部がのぞくようにする
 */
(() => {
  'use strict';

  const slider = document.querySelector('.flow__slider');
  if (!slider) return;
  const slides = Array.from(slider.children);
  if (slides.length === 0) return;

  const NEXT_SCALE = 0.8; // 隣のカードの大きさ
  const VISUAL_GAP = 20; // 中央のカードと、縮小した隣のカードとの見た目の間隔（px）

  let ticking = false;

  const update = () => {
    ticking = false;
    const sliderRect = slider.getBoundingClientRect();
    const center = sliderRect.left + sliderRect.width / 2;
    const width = slides[0].offsetWidth;
    const step = width + (parseFloat(getComputedStyle(slider).columnGap) || 0); // スライド1枚ぶんの移動量
    // 縮小した隣のカードを、中央のカードから VISUAL_GAP の位置まで寄せる量
    const pull = step - (width / 2 + VISUAL_GAP + (width * NEXT_SCALE) / 2);

    slides.forEach((slide) => {
      const card = slide.firstElementChild;
      if (!card) return;
      const rect = slide.getBoundingClientRect(); // 枠は変形していないので、そのままの位置
      const distance = rect.left + rect.width / 2 - center;
      const t = Math.min(Math.abs(distance) / step, 1); // 0：中央 〜 1：隣以降
      card.style.scale = String(1 - (1 - NEXT_SCALE) * t);
      card.style.translate = `${-Math.sign(distance) * pull * t}px 0`;
    });
  };

  const requestUpdate = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };

  slider.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  window.addEventListener('load', requestUpdate);
  update();
})();

/**
 * CASE スライダー（.case-slider）：入会の流れ（.flow__slider）と同じ動き
 *  - 移動・切り替え（横スクロール + scroll-snap）・前後のカードの縮小／寄せ方は .flow__slider の処理と同じ値
 *  - .flow__slider の処理とは別に動かす（互いに干渉しない）
 */
(() => {
  'use strict';

  const slider = document.querySelector('.case-slider');
  if (!slider) return;
  const slides = Array.from(slider.children);
  if (slides.length === 0) return;

  const NEXT_SCALE = 0.8; // 隣のカードの大きさ（.flow__slider と同じ）
  const VISUAL_GAP = 20; // 中央のカードと、縮小した隣のカードとの見た目の間隔（px）（.flow__slider と同じ）

  let ticking = false;

  const update = () => {
    ticking = false;
    const sliderRect = slider.getBoundingClientRect();
    const center = sliderRect.left + sliderRect.width / 2;
    const width = slides[0].offsetWidth;
    const step = width + (parseFloat(getComputedStyle(slider).columnGap) || 0); // スライド1枚ぶんの移動量
    // 縮小した隣のカードを、中央のカードから VISUAL_GAP の位置まで寄せる量
    const pull = step - (width / 2 + VISUAL_GAP + (width * NEXT_SCALE) / 2);

    slides.forEach((slide) => {
      const card = slide.firstElementChild;
      if (!card) return;
      const rect = slide.getBoundingClientRect(); // 枠は変形していないので、そのままの位置
      const distance = rect.left + rect.width / 2 - center;
      const t = Math.min(Math.abs(distance) / step, 1); // 0：中央 〜 1：隣以降
      card.style.scale = String(1 - (1 - NEXT_SCALE) * t);
      card.style.translate = `${-Math.sign(distance) * pull * t}px 0`;
    });
  };

  const requestUpdate = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };

  slider.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  window.addEventListener('load', requestUpdate);
  update();
})();

/**
 * SP：固定ヘッダーのメニューボタン
 *  - 右カラムのナビゲーション（#side-menu）を SP ではメニューとして開閉する
 *  - aria-expanded / aria-label を切り替え、アイコンは CSS で ≡ ↔ × に切り替わる
 *  - メニュー内のリンクを押したとき・Esc キー・PC 幅になったときは閉じる
 */
(() => {
  'use strict';

  const button = document.querySelector('.js-menu-button');
  const menu = button && document.getElementById(button.getAttribute('aria-controls'));
  if (!button || !menu) return;

  const pcQuery = window.matchMedia('(min-width: 1024px)');
  const isOpen = () => button.getAttribute('aria-expanded') === 'true';

  const setOpen = (open) => {
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
    menu.classList.toggle('is-open', open);
    document.documentElement.classList.toggle('is-menu-open', open);
  };

  button.addEventListener('click', () => setOpen(!isOpen()));

  menu.addEventListener('click', (event) => {
    if (isOpen() && event.target.closest('a')) setOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) {
      setOpen(false);
      button.focus();
    }
  });

  pcQuery.addEventListener('change', () => setOpen(false));
})();

/**
 * スクロールを促す表示（.scroll-guide）
 *  - .worries の上端が画面に入ったら表示し、それより下へ進んでも表示したままにする
 *  - スクロールを戻して .worries の上端が画面の下へ外れたら、再び非表示にする
 *  - 位置の判定は実際の表示位置で行うため、.worries のピン留め中・ページ内リンクでの移動でも正しく切り替わる
 */
(() => {
  'use strict';

  const guide = document.querySelector('.scroll-guide');
  const worries = document.querySelector('#worries');
  if (!guide || !worries) return;

  let ticking = false;
  const update = () => {
    ticking = false;
    const reached = worries.getBoundingClientRect().top < window.innerHeight;
    guide.classList.toggle('is-visible', reached);
  };
  const requestUpdate = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  window.addEventListener('load', requestUpdate);
  update();
})();

/**
 * 写真の拡大表示（サポート 05）
 *  - .js-zoom-trigger（写真＋「タップで拡大」）をクリック・タップすると、<dialog> で写真を画面中央に拡大表示
 *  - 表示する画像は、クリックした写真と同じ元画像（パス・ファイルはそのまま）
 *  - 閉じる：右上の × ボタン / 写真の外側（黒い背景）のクリック / Escape キー
 *  - 開閉は GSAP でフェード（prefers-reduced-motion: reduce のときは即時）
 *  - 表示中は html に .is-zoom-open を付けて背面のスクロールを止める（スクロール位置はそのまま保たれる）
 */
(() => {
  'use strict';

  const triggers = document.querySelectorAll('.js-zoom-trigger');
  const modal = document.querySelector('.js-zoom-modal');
  if (triggers.length === 0 || !modal || typeof modal.showModal !== 'function') return;

  const inner = modal.querySelector('.js-zoom-modal-inner');
  const image = modal.querySelector('.js-zoom-modal-image');
  const closeButton = modal.querySelector('.js-zoom-modal-close');
  if (!inner || !image || !closeButton) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canAnimate = () => Boolean(window.gsap) && !reduceMotion.matches;
  let closing = false;

  const open = (trigger) => {
    const source = trigger.querySelector('img');
    if (source) image.src = source.currentSrc || source.src;
    image.loading = 'eager';

    closing = false;
    document.documentElement.classList.add('is-zoom-open');
    modal.showModal();

    if (canAnimate()) {
      gsap.killTweensOf([modal, inner]);
      gsap.fromTo(modal, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power1.out' });
      gsap.fromTo(inner, { scale: 0.94 }, { scale: 1, duration: 0.4, ease: 'power2.out' });
    }
  };

  const close = () => {
    if (!modal.open || closing) return;
    closing = true;

    if (!canAnimate()) {
      modal.close();
      return;
    }
    gsap.killTweensOf([modal, inner]);
    gsap.to(inner, { scale: 0.94, duration: 0.25, ease: 'power1.in' });
    gsap.to(modal, { opacity: 0, duration: 0.25, ease: 'power1.in', onComplete: () => modal.close() });
  };

  // 閉じ終わったら（Escape の連打などでブラウザが直接閉じた場合も含む）状態を元に戻す
  modal.addEventListener('close', () => {
    closing = false;
    document.documentElement.classList.remove('is-zoom-open');
    if (window.gsap) {
      gsap.killTweensOf([modal, inner]);
      gsap.set([modal, inner], { clearProps: 'opacity,transform' });
    }
  });

  // Escape キー：すぐに閉じず、フェードアウトしてから閉じる
  modal.addEventListener('cancel', (event) => {
    if (!event.cancelable) return;
    event.preventDefault();
    close();
  });

  // 写真の外側（<dialog> 自体＝黒い背景）をクリックしたら閉じる
  modal.addEventListener('click', (event) => {
    if (event.target === modal) close();
  });

  closeButton.addEventListener('click', close);
  triggers.forEach((trigger) => {
    trigger.addEventListener('click', () => open(trigger));
  });
})();

/**
 * 機能スライダー（.machine-slider）：左右の矢印で1枚ずつ横にスライド
 *  - 横スクロール + scroll-snap（SP はそのままスワイプで切り替え）。矢印はスクロール位置を1枚ぶん動かす
 *  - 最初のカードでは「前へ」、最後のカードでは「次へ」の矢印を隠す（端で空白が出ないよう、スライドは端で止める）
 *  - prefers-reduced-motion: reduce のときは、矢印での移動をなめらかにせず即時に切り替える
 */
(() => {
  'use strict';

  const root = document.querySelector('.js-machine-slider');
  if (!root) return;
  const list = root.querySelector('.js-machine-slider-list');
  const prev = root.querySelector('.js-machine-slider-prev');
  const next = root.querySelector('.js-machine-slider-next');
  if (!list || !prev || !next) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const EDGE = 2; // 端と判定する誤差（px）

  const go = (direction) => {
    const width = list.clientWidth;
    const index = Math.round(list.scrollLeft / width) + direction;
    list.scrollTo({ left: index * width, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  };

  let ticking = false;

  const update = () => {
    ticking = false;
    const max = list.scrollWidth - list.clientWidth;
    const atStart = list.scrollLeft <= EDGE;
    const atEnd = list.scrollLeft >= max - EDGE;
    // 押した矢印が隠れるときは、もう一方の矢印にフォーカスを移す（キーボード操作でフォーカスが消えないように）
    if (atStart && document.activeElement === prev) next.focus();
    if (atEnd && document.activeElement === next) prev.focus();
    prev.disabled = atStart;
    next.disabled = atEnd;
  };

  const requestUpdate = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };

  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));
  list.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  window.addEventListener('load', requestUpdate);
  update();
})();

/**
 * 習慣化のテキスト（.habit__text）：画面に入ったら下からふわっと表示（1回だけ）
 *  - opacity + transform（下から上へ）。同時に画面に入ったテキストは、少しずつ時間をずらして順番に表示
 *  - ScrollTrigger（once）で1回だけ発火し、表示後に消えたり繰り返したりしない
 *  - prefers-reduced-motion: reduce のときはアニメーションせず、そのまま表示
 */
(() => {
  'use strict';

  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  const texts = gsap.utils.toArray('.habit__text');
  if (texts.length === 0) return;

  const mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    gsap.set(texts, { autoAlpha: 0, y: 30 });

    const triggers = ScrollTrigger.batch(texts, {
      start: 'top 85%',
      once: true,
      onEnter: (batch) => {
        gsap.to(batch, {
          autoAlpha: 1,
          y: 0,
          duration: 1,
          ease: 'power2.out',
          stagger: 0.25,
          overwrite: true,
          clearProps: 'opacity,visibility,transform',
        });
      },
    });

    // 設定の切り替えなどで途中解除されたときは、そのまま表示
    return () => {
      triggers.forEach((trigger) => trigger.kill());
      gsap.set(texts, { clearProps: 'opacity,visibility,transform' });
    };
  });
})();
