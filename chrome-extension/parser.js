// 설문지 마크다운(.md)을 읽어 구글 폼에 넣을 구조로 바꿉니다.
//
// 지원하는 모양 (docs/설문지.md 와 같은 형식)
//   # 설문 제목
//   설명 문장 (제목 아래 ~ 첫 구분선 전까지의 일반 문장)
//   ## 1부. 구역 제목
//   **Q1. 질문 문장**
//   - ① 선택지
//   - ② 선택지
//   (주관식)            ← 선택지 없이 이 줄이 있으면 장문형 질문
//
// 질문 문장에 '모두 선택'·'복수'·'최대 N개'가 있으면 체크박스, 없으면 객관식(하나만 선택)입니다.
function parseSurveyMd(md) {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const survey = { title: "", description: "", items: [] };
  const descLines = [];
  let seenFirstBlock = false; // 첫 구분선/구역/질문을 만나면 설명 수집을 끝냅니다.
  let current = null;

  const cleanOption = (s) =>
    s.replace(/^[①-⑳⓵-⓾]\s*/, "").replace(/^\(?\d+[.)]\s+/, "").trim();

  const finishQuestion = () => {
    if (!current) return;
    const q = current;
    current = null;
    const multi = /모두\s*선택|복수\s*선택|여러\s*개|최대\s*\d+\s*개/.test(q.title);
    const maxMatch = q.title.match(/최대\s*(\d+)\s*개/);
    let type;
    if (q.isParagraph || q.options.length === 0) type = "paragraph";
    else type = multi ? "checkbox" : "radio";

    let title = q.title;
    if (type === "radio") {
      // '(1개 선택)' 같은 안내는 구글 폼이 체크박스로 오해하므로 제목에서 뺍니다.
      title = title.replace(/\s*[(（][^)）]*선택[^)）]*[)）]\s*$/, "").trim();
    }
    survey.items.push({
      kind: "question",
      title,
      type,
      options: q.options,
      max: maxMatch ? Number(maxMatch[1]) : null,
    });
  };

  for (const raw of lines) {
    const line = raw.trim();

    let m;
    if ((m = line.match(/^#\s+(.+)$/)) && !survey.title) {
      survey.title = m[1].trim();
      continue;
    }
    if ((m = line.match(/^##\s+(.+)$/))) {
      finishQuestion();
      seenFirstBlock = true;
      survey.items.push({ kind: "section", title: m[1].trim() });
      continue;
    }
    if ((m = line.match(/^\*\*\s*(?:Q\s*)?\d+[.)]\s*(.+?)\s*\*\*\s*$/i))) {
      finishQuestion();
      seenFirstBlock = true;
      current = { title: m[1].trim(), options: [], isParagraph: false };
      continue;
    }
    if (line === "---") {
      finishQuestion();
      seenFirstBlock = true;
      continue;
    }
    if (current) {
      if ((m = line.match(/^[-*]\s+(.+)$/))) {
        current.options.push(cleanOption(m[1]));
      } else if (/^[(（]\s*주관식\s*[)）]$/.test(line) || /^[(（]\s*서술형\s*[)）]$/.test(line)) {
        current.isParagraph = true;
      }
      continue;
    }
    // 제목 아래의 일반 문장은 설명으로 씁니다. (링크·굵은 글씨 줄은 제외)
    if (!seenFirstBlock && survey.title && line && !/^\*\*/.test(line) && !/\]\(/.test(line) && !/^[#>-]/.test(line)) {
      descLines.push(line);
    }
  }
  finishQuestion();

  survey.description = descLines.join(" ");
  return survey;
}

if (typeof module !== "undefined") module.exports = { parseSurveyMd };
