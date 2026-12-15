// 설문지 .md → 구글 폼 자동 입력 (팝업)
const $ = (id) => document.getElementById(id);
const FORM_EDIT_URL = /^https:\/\/docs\.google\.com\/forms\/(?:u\/\d+\/)?d\/[^/]+\/edit/;
const TYPE_LABEL = { radio: "객관식", checkbox: "체크박스", paragraph: "장문형" };

let survey = null;
let tab = null;
const hasChrome = typeof chrome !== "undefined" && chrome.tabs && chrome.scripting;

function showMsg(text, isError) {
  const el = $("msg");
  el.hidden = false;
  el.textContent = text;
  el.classList.toggle("err", !!isError);
}

function updateGo() {
  $("go").disabled = !(survey && survey.items.some((i) => i.kind === "question") && tab && FORM_EDIT_URL.test(tab.url || ""));
}

// 1단계: 지금 보고 있는 탭이 구글 폼 편집 화면인지 확인
async function checkTab() {
  const st = $("tabStatus");
  if (!hasChrome) {
    st.textContent = "크롬 확장프로그램으로 실행해야 확인할 수 있어요.";
    st.className = "status no";
    return;
  }
  // 지금 보고 있는 탭이 구글 폼 편집 화면이면 그 탭을, 아니면 열려 있는 폼 편집 탭을 찾습니다.
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  let t = active;
  if (!(t && FORM_EDIT_URL.test(t.url || ""))) {
    const formTabs = (await chrome.tabs.query({ url: "https://docs.google.com/forms/*" })).filter((x) => FORM_EDIT_URL.test(x.url || ""));
    if (formTabs.length) t = formTabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
  }
  tab = t;
  if (t && FORM_EDIT_URL.test(t.url || "")) {
    st.textContent = "✓ 구글 폼 편집 화면이에요. 준비 완료!";
    st.className = "status ok";
  } else {
    st.innerHTML = "구글 폼 <b>편집 화면</b>(주소가 …/forms/d/…/edit)을 열어 둔 탭에서 이 버튼을 눌러 주세요.<br>새 폼은 forms.google.com 에서 만들 수 있어요.";
    st.className = "status no";
  }
  updateGo();
}

// 2단계: 파일 읽기 → 미리보기 (엑셀 .xlsx 또는 마크다운 .md)
async function loadFile(file) {
  if (!file) return;
  let parsed;
  let isExcel = false;
  try {
    if (/\.xlsx$/i.test(file.name)) {
      isExcel = true;
      const rows = await SurveyXlsx.readXlsxRows(await file.arrayBuffer());
      parsed = SurveyXlsx.rowsToSurvey(rows);
    } else if (/\.xls$/i.test(file.name)) {
      throw new Error("옛 형식(.xls)은 읽을 수 없어요. 엑셀에서 '다른 이름으로 저장'으로 .xlsx 로 저장해 주세요.");
    } else {
      parsed = parseSurveyMd(await file.text());
    }
  } catch (err) {
    survey = null;
    $("preview").hidden = true;
    showMsg("파일을 읽지 못했어요: " + err.message, true);
    updateGo();
    return;
  }
  survey = parsed;
  const qs = survey.items.filter((i) => i.kind === "question");
  const secs = survey.items.filter((i) => i.kind === "section");

  $("drop").classList.add("loaded");
  $("fileLabel").innerHTML = "✓ " + escapeHtml(file.name) + "<br><small>다른 파일을 올리려면 다시 누르세요</small>";
  $("requiredRow").hidden = isExcel;
  $("srcNote").hidden = !isExcel;

  if (qs.length === 0) {
    $("preview").hidden = true;
    survey = null;
    showMsg(isExcel ? "질문을 찾지 못했어요. 5행부터 '구분'에 '질문'을 적고 '내용'을 채웠는지 확인해 주세요." : "질문을 찾지 못했어요. 질문은 **Q1. 질문 문장** 처럼 굵게 쓰고, 선택지는 - 로 시작해야 해요.", true);
    updateGo();
    return;
  }
  if (survey.warnings && survey.warnings.length) showMsg("확인해 주세요:\n" + survey.warnings.join("\n"), true);
  else $("msg").hidden = true;

  $("summary").innerHTML =
    escapeHtml(survey.title || "(제목 없음)") +
    `<small>질문 ${qs.length}개 · 구역 ${secs.length}개 · 선택지 ${qs.reduce((n, q) => n + q.options.length, 0)}개</small>`;
  $("list").innerHTML = survey.items
    .map((i) =>
      i.kind === "section"
        ? `<li class="sec"><span class="t">${escapeHtml(i.title)}</span></li>`
        : `<li><span class="badge ${i.type}">${TYPE_LABEL[i.type]}</span><span class="t">${escapeHtml(i.title)}</span></li>`
    )
    .join("");

  const limited = qs.filter((q) => q.max);
  const warn = $("warn");
  if (limited.length) {
    warn.hidden = false;
    warn.textContent = `※ "최대 N개 선택" 제한(${limited.length}개 질문)은 자동으로 걸리지 않아요. 입력 후 구글 폼의 '응답 검증'에서 설정해 주세요.`;
  } else {
    warn.hidden = true;
  }
  $("preview").hidden = false;
  updateGo();
}

// 엑셀 양식 내려받기
$("dl").addEventListener("click", () => {
  const blob = new Blob([SurveyXlsx.makeTemplateXlsx()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "설문지_양식.xlsx";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  showMsg("'설문지_양식.xlsx'를 내려받았어요. 예시를 고쳐 쓴 뒤 아래에 올려 주세요.");
});

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

$("file").addEventListener("change", (e) => loadFile(e.target.files[0]));
const drop = $("drop");
["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", (e) => loadFile(e.dataTransfer.files[0]));

// 3단계: 구글 폼에 넣기
$("go").addEventListener("click", async () => {
  if (!survey || !tab) return;
  $("go").disabled = true;
  $("go").textContent = "입력 중... (이 창을 닫아도 계속돼요)";
  showMsg("구글 폼 화면 위쪽에 진행 상황이 표시돼요. 끝날 때까지 그 탭을 그대로 두세요.");
  const opts = { required: $("required").checked };
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["filler.js"] });
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (s, o) => window.__mdFormFill(s, o),
      args: [survey, opts],
    });
    const r = res && res.result;
    if (r && r.ok) {
      showMsg("완료! 구글 폼에서 내용을 한 번 확인해 보세요." + (r.warnings && r.warnings.length ? "\n" + r.warnings.join("\n") : ""));
    } else {
      showMsg("입력 중 문제가 생겼어요: " + ((r && r.error) || "알 수 없는 오류"), true);
    }
  } catch (err) {
    showMsg("실행하지 못했어요: " + err.message, true);
  }
  $("go").textContent = "구글 폼에 넣기";
  updateGo();
});

$("openTab").addEventListener("click", (e) => {
  e.preventDefault();
  if (hasChrome) chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") });
});

if (hasChrome && chrome.runtime && chrome.runtime.getManifest) {
  $("ver").textContent = "설문지 → 구글 폼 자동 입력 v" + chrome.runtime.getManifest().version;
}

checkTab();
