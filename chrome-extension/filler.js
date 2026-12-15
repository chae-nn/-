// 구글 폼 편집 화면에서 설문 항목을 자동으로 입력하는 스크립트.
// 팝업(popup.js)이 이 파일을 편집 화면에 넣은 뒤 window.__mdFormFill(survey, opts)를 호출합니다.
(() => {
  if (window.__mdFormFill) return;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const FLUSH = 1000; // 구글 폼이 입력을 저장하는 데 걸리는 시간(ms)

  async function waitFor(fn, timeout = 4000, step = 60) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const v = fn();
      if (v) return v;
      await sleep(step);
    }
    return null;
  }

  // 화면 위쪽에 진행 상황 알림을 띄웁니다.
  function toast(text, done) {
    let el = document.getElementById("__mdform_toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "__mdform_toast";
      el.style.cssText =
        "position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483647;" +
        "background:#0f6f7c;color:#fff;font:600 14px/1.4 -apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;" +
        "padding:10px 18px;border-radius:99px;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:90vw;text-align:center;pointer-events:none;";
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.background = done === "error" ? "#b3261e" : done ? "#2e7d32" : "#0f6f7c";
    if (done) setTimeout(() => el.remove(), done === "error" ? 8000 : 4000);
  }

  // 글상자(입력칸·편집 가능한 칸)의 내용을 바꿔 넣고, 구글 폼이 저장하도록 잠시 뒤 칸을 벗어납니다.
  async function setText(el, text) {
    el.focus();
    if (el.isContentEditable) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      el.select();
    }
    document.execCommand("insertText", false, text);
    await sleep(300);
    el.blur();
    await sleep(150);
  }

  // 마우스로 누른 것처럼 클릭 이벤트를 보냅니다.
  function press(el) {
    const o = { bubbles: true, cancelable: true, view: window };
    ["mousedown", "mouseup", "click"].forEach((t) => el.dispatchEvent(new MouseEvent(t, o)));
  }

  const isVisible = (el) => !!(el && el.offsetParent !== null);
  // 편집 화면의 항목(질문·제목 블록) 카드. 바깥 묶음 카드는 빼고 가장 안쪽 카드만 셉니다.
  const cardsOf = () =>
    [...document.querySelectorAll("[data-item-id]")].filter(
      (c) => isVisible(c) && c.querySelector('[jsname="yrriRe"]') && !c.querySelector("[data-item-id]")
    );
  const idOf = (c) => c.getAttribute("data-item-id");
  const titleBox = (card) => card.querySelector('[jsname="yrriRe"][role="textbox"]');
  const optInputs = (card) => [...card.querySelectorAll('input[aria-label="옵션 값"]')];
  const byLabel = (label, root = document) => root.querySelector(`[aria-label="${label}"]`);

  // 새 항목이 생길 때까지 기다린 뒤 마지막 카드를 돌려줍니다.
  async function addItem(buttonLabel) {
    const known = new Set(cardsOf().map(idOf));
    const btn = byLabel(buttonLabel);
    if (!btn) throw new Error(`'${buttonLabel}' 버튼을 찾지 못했어요. 구글 폼 편집 화면인지 확인해 주세요.`);
    press(btn);
    const card = await waitFor(() => cardsOf().find((c) => !known.has(idOf(c))));
    if (!card) throw new Error(`'${buttonLabel}' 뒤에 새 항목이 생기지 않았어요.`);
    await sleep(250);
    return card;
  }

  // 질문 유형을 바꿉니다. (객관식 질문 / 체크박스 / 장문형)
  async function setType(card, label) {
    const box = card.querySelector('[role="listbox"][aria-label="질문 유형"]');
    if (!box) throw new Error("질문 유형 선택칸을 찾지 못했어요.");
    press(box);
    const opt = await waitFor(() =>
      [...document.querySelectorAll('[role="option"]')].find(
        (o) => isVisible(o) && o.textContent.trim() === label
      )
    );
    if (!opt) throw new Error(`질문 유형 '${label}'을(를) 찾지 못했어요.`);
    press(opt);
    await sleep(350);
  }

  // 선택지 칸을 먼저 모두 만든 뒤 글자를 채웁니다.
  // (칸을 만들 때 아직 저장되지 않은 글자가 사라지는 것을 막기 위해서입니다.)
  async function fillOptions(card, options) {
    const first = await waitFor(() => optInputs(card)[0]);
    if (!first) throw new Error("선택지 입력칸을 찾지 못했어요.");
    for (let k = 1; k < options.length; k++) {
      const count = optInputs(card).length;
      const add = byLabel("옵션 추가", card);
      if (!add) throw new Error("'옵션 추가' 입력칸을 찾지 못했어요.");
      add.focus();
      press(add);
      const ok = await waitFor(() => optInputs(card).length > count);
      if (!ok) throw new Error(`선택지 ${k + 1}번 칸이 생기지 않았어요.`);
      await sleep(120);
    }
    const inputs = optInputs(card);
    for (let k = 0; k < options.length; k++) {
      await setText(inputs[k], options[k]);
    }
  }

  async function setRequired(card) {
    const cb = card.querySelector('[role="checkbox"][aria-label="필수"]');
    if (cb && cb.getAttribute("aria-checked") !== "true") press(cb);
    await sleep(80);
  }

  // 처음부터 들어 있는 내용 없는 빈 항목을 지웁니다. (순서가 꼬이지 않게)
  // 내용이 있는 기존 질문은 건드리지 않습니다.
  async function removeBlankItems() {
    for (const card of cardsOf()) {
      const t = titleBox(card);
      const txt = t ? t.innerText.trim() : "";
      const blank = txt === "" || txt === "제목 없는 질문" || txt === "제목 없음";
      const customOption = optInputs(card).some((o) => o.value && o.value !== "옵션 1");
      if (!blank || customOption) continue;
      const del = byLabel("질문 삭제", card);
      if (del) {
        press(del);
        await sleep(400);
      }
    }
  }

  window.__mdFormFill = async function (survey, opts = {}) {
    const required = opts.required !== false;
    const total = survey.items.length;
    const warnings = [];
    try {
      toast("설문 입력 준비 중...");
      await sleep(300);

      // 제목과 설명
      const heads = [...document.querySelectorAll('[jsname="yrriRe"][role="textbox"]')].filter(isVisible);
      if (survey.title && heads[0]) await setText(heads[0], survey.title);
      if (survey.description && heads[1]) await setText(heads[1], survey.description);
      await sleep(FLUSH); // 제목·설명이 저장될 시간

      await removeBlankItems();

      let done = 0;
      for (const item of survey.items) {
        done++;
        if (item.kind === "section") {
          toast(`(${done}/${total}) 구역: ${item.title}`);
          const card = await addItem("제목 및 설명 추가");
          const t = titleBox(card);
          if (!t) throw new Error("구역 제목 칸을 찾지 못했어요.");
          await setText(t, item.title);
          await sleep(FLUSH);
          continue;
        }

        toast(`(${done}/${total}) 질문 입력 중: ${item.title.slice(0, 24)}`);
        const card = await addItem("질문 추가");
        const t = titleBox(card);
        if (!t) throw new Error("질문 제목 칸을 찾지 못했어요.");
        await setText(t, item.title);
        await sleep(150);

        if (item.type === "paragraph") {
          await setType(card, "장문형");
        } else if (item.type === "checkbox") {
          await setType(card, "체크박스");
          await fillOptions(card, item.options);
        } else {
          await setType(card, "객관식 질문");
          await fillOptions(card, item.options);
        }
        if (item.max) warnings.push(`'${item.title.slice(0, 20)}…'의 최대 ${item.max}개 제한은 구글 폼 '응답 검증'에서 직접 설정해 주세요.`);
        const wantRequired = item.required !== undefined ? item.required : required;
        if (wantRequired && item.type !== "paragraph") await setRequired(card);
        await sleep(FLUSH); // 이 질문이 저장된 뒤에 다음 항목을 만듭니다.
      }

      await removeBlankItems(); // 구글 폼이 자동으로 만든 빈 질문 정리
      await sleep(FLUSH);
      toast(`완료! 질문 ${survey.items.filter((i) => i.kind === "question").length}개를 넣었어요.`, true);
      return { ok: true, warnings };
    } catch (e) {
      toast("입력 중 문제가 생겼어요: " + e.message, "error");
      return { ok: false, error: e.message, warnings };
    }
  };
})();
