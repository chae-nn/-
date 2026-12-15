// 엑셀(.xlsx) 양식 만들기 / 읽기. 외부 라이브러리 없이 동작합니다.
//   makeTemplateXlsx()        → 작성용 엑셀 양식(Uint8Array)
//   readXlsxRows(arrayBuffer) → 시트의 행 목록(문자열 배열의 배열)
//   rowsToSurvey(rows)        → parser.js 와 같은 모양의 survey 객체
//
// 양식 구조 (시트 이름: "설문지")
//   1행  설문 제목 | (값)
//   2행  설명      | (값)
//   4행  머리글: 구분 | 내용 | 유형 | 필수 | 최대선택 | 선택지1 … 선택지10
//   5행~ 데이터
(function (root) {
  const SHEET_NAME = "설문지";
  const HEADER = ["구분", "내용", "유형", "필수", "최대선택", "선택지1", "선택지2", "선택지3", "선택지4", "선택지5", "선택지6", "선택지7", "선택지8", "선택지9", "선택지10"];
  const MAX_OPTIONS = 10;
  const HEADER_ROW = 4;

  // 양식에 미리 들어 있는 예시 (제주 여행자 불편 조사)
  const SAMPLE = {
    title: "제주 여행자 불편 조사",
    description: "제주 여행 중 겪은 불편을 알아보기 위한 설문입니다. 응답은 앱 기획에만 사용되며, 약 3분이 걸립니다.",
    rows: [
      ["구역", "1부. 기본 정보"],
      ["질문", "어디에서 오셨나요?", "객관식", "O", "", "서울·경기·인천", "부산·경남·대구·경북", "대전·충청·광주·전라", "강원·기타 지역", "해외"],
      ["질문", "누구와 함께 여행하셨나요?", "객관식", "O", "", "혼자", "연인·부부", "친구", "어린 자녀를 동반한 가족", "부모님 등 어르신 동반 가족"],
      ["구역", "2부. 여행 중 불편"],
      ["질문", "제주 여행에서 가장 불편했던 영역은 무엇인가요?", "객관식", "O", "", "이동·교통 (렌터카, 버스, 주차)", "숙소 찾기·예약", "맛집·카페 정보", "관광지·오름 정보 (위치, 난이도, 소요 시간)", "날씨 변화에 따른 일정 조정", "언어·소통", "불편한 점이 없었다"],
      ["질문", "여행 정보를 주로 어디에서 찾으셨나요? (모두 선택)", "체크박스", "O", "", "포털 검색 (네이버, 구글 등)", "지도 앱 (카카오맵, 네이버지도 등)", "SNS (인스타그램, 유튜브 등)", "블로그·후기 사이트", "지인 추천", "현지 안내소·관광 책자"],
      ["질문", "아래 기능 중 앱에 가장 필요하다고 생각하는 것은 무엇인가요? (최대 2개 선택)", "체크박스", "O", "2", "현재 위치 기반 주변 추천", "날씨에 맞춘 일정 추천", "오름·관광지의 실시간 혼잡도와 주차 정보", "이동 시간을 반영한 일정 짜기", "믿을 수 있는 현지인 후기", "다국어 안내"],
      ["구역", "3부. 자유 의견"],
      ["질문", "제주 여행 중 가장 불편했던 순간과, 그때 어떤 도움이 있었으면 좋았을지 자유롭게 적어 주세요.", "장문형", "X"],
    ],
  };

  const HELP = [
    ["엑셀 양식 작성 방법"],
    [""],
    ["1. '설문지' 시트의 1~2행에 설문 제목과 설명을 적습니다."],
    ["2. 5행부터 한 줄에 하나씩 구역(제목 블록)이나 질문을 적습니다. 예시 줄은 지우거나 고쳐 쓰세요."],
    [""],
    ["열 설명"],
    ["구분: '구역' 또는 '질문' 중 하나를 고릅니다. 구역은 1부·2부 같은 제목 블록이고, 내용 칸에 제목만 적습니다."],
    ["내용: 구역 제목 또는 질문 문장입니다."],
    ["유형: 객관식(하나만 선택) / 체크박스(여러 개 선택) / 장문형(길게 적는 주관식) 중 하나. 비우면 선택지가 있으면 객관식, 없으면 장문형으로 처리합니다."],
    ["필수: O 이면 필수 질문, X 이면 선택 질문입니다. 비우면 필수로 처리합니다."],
    ["최대선택: 체크박스에서 '최대 몇 개까지' 고르게 할지 숫자로 적습니다. (구글 폼의 '응답 검증'은 자동으로 걸리지 않으니 입력 후 직접 설정해 주세요.)"],
    ["선택지1~10: 객관식·체크박스의 보기입니다. 앞에서부터 빈칸 없이 채워 주세요. (장문형은 비워 둡니다.)"],
    [""],
    ["주의"],
    ["· 머리글(4행)은 지우거나 순서를 바꾸지 마세요."],
    ["· 질문 문장에 '(1개 선택)' 같은 안내가 있어도 괜찮습니다. 객관식이면 자동으로 빼고 입력합니다."],
    ["· 작성이 끝나면 .xlsx 로 저장하고, 확장프로그램에서 그 파일을 올리세요."],
  ];

  // ---------------------------------------------------------------- 공통 도구
  const enc = new TextEncoder();
  const dec = new TextDecoder("utf-8");

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  const xmlEsc = (s) =>
    String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

  function colLetter(i) {
    // 0 → A, 25 → Z, 26 → AA
    let s = "";
    i += 1;
    while (i > 0) {
      const m = (i - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      i = Math.floor((i - 1) / 26);
    }
    return s;
  }
  function colIndex(letters) {
    let n = 0;
    for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  }

  // ---------------------------------------------------------------- zip 쓰기 (압축 없이 저장)
  function zipStore(files) {
    const chunks = [];
    const central = [];
    let offset = 0;
    const u16 = (n) => [n & 0xff, (n >>> 8) & 0xff];
    const u32 = (n) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
    const DOS_TIME = 0x6000; // 12:00
    const DOS_DATE = ((2025 - 1980) << 9) | (1 << 5) | 1;

    for (const f of files) {
      const name = enc.encode(f.name);
      const data = typeof f.data === "string" ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const local = new Uint8Array([
        ...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(DOS_TIME), ...u16(DOS_DATE),
        ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0),
      ]);
      chunks.push(local, name, data);
      central.push({ name, crc, size: data.length, offset });
      offset += local.length + name.length + data.length;
    }
    const cdStart = offset;
    for (const c of central) {
      const rec = new Uint8Array([
        ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(DOS_TIME), ...u16(DOS_DATE),
        ...u32(c.crc), ...u32(c.size), ...u32(c.size), ...u16(c.name.length), ...u16(0), ...u16(0),
        ...u16(0), ...u16(0), ...u32(0), ...u32(c.offset),
      ]);
      chunks.push(rec, c.name);
      offset += rec.length + c.name.length;
    }
    const cdSize = offset - cdStart;
    chunks.push(new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(central.length), ...u16(central.length), ...u32(cdSize), ...u32(cdStart), ...u16(0)]));
    let total = 0;
    chunks.forEach((c) => (total += c.length));
    const out = new Uint8Array(total);
    let p = 0;
    chunks.forEach((c) => { out.set(c, p); p += c.length; });
    return out;
  }

  // ---------------------------------------------------------------- 양식 만들기
  function cellXml(ref, value, style) {
    if (value === "" || value === null || value === undefined) return style ? `<c r="${ref}" s="${style}"/>` : "";
    const s = style ? ` s="${style}"` : "";
    return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xmlEsc(value)}</t></is></c>`;
  }
  function rowXml(r, values, style, height) {
    const h = height ? ` ht="${height}" customHeight="1"` : "";
    const cells = values.map((v, i) => cellXml(colLetter(i) + r, v, typeof style === "function" ? style(i) : style)).join("");
    return `<row r="${r}"${h}>${cells}</row>`;
  }

  function sheetSurvey() {
    const rows = [];
    rows.push(rowXml(1, ["설문 제목", SAMPLE.title], (i) => (i === 0 ? 3 : 4)));
    rows.push(rowXml(2, ["설명", SAMPLE.description], (i) => (i === 0 ? 3 : 4)));
    rows.push(rowXml(HEADER_ROW, HEADER, 1, 22));
    SAMPLE.rows.forEach((r, k) => {
      const rr = HEADER_ROW + 1 + k;
      const isSection = r[0] === "구역";
      rows.push(rowXml(rr, r, isSection ? 5 : 2));
    });
    const lastRow = 120;
    const widths = [8, 58, 10, 7, 9, ...Array(MAX_OPTIONS).fill(22)];
    const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
    const dv =
      `<dataValidations count="3">` +
      `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="A${HEADER_ROW + 1}:A${lastRow}"><formula1>"구역,질문"</formula1></dataValidation>` +
      `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="C${HEADER_ROW + 1}:C${lastRow}"><formula1>"객관식,체크박스,장문형"</formula1></dataValidation>` +
      `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="D${HEADER_ROW + 1}:D${lastRow}"><formula1>"O,X"</formula1></dataValidation>` +
      `</dataValidations>`;
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<sheetViews><sheetView workbookViewId="0" tabSelected="1"><pane ySplit="${HEADER_ROW}" topLeftCell="A${HEADER_ROW + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
      `<sheetFormatPr defaultRowHeight="18"/>` +
      `<cols>${cols}</cols>` +
      `<sheetData>${rows.join("")}</sheetData>` +
      dv +
      `</worksheet>`
    );
  }

  function sheetHelp() {
    const rows = HELP.map((r, i) => rowXml(i + 1, r, i === 0 ? 6 : r[0] === "열 설명" || r[0] === "주의" ? 3 : 7));
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<sheetFormatPr defaultRowHeight="20"/><cols><col min="1" max="1" width="120" customWidth="1"/></cols>` +
      `<sheetData>${rows.join("")}</sheetData></worksheet>`
    );
  }

  function stylesXml() {
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<fonts count="4">` +
      `<font><sz val="11"/><name val="맑은 고딕"/></font>` +
      `<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="맑은 고딕"/></font>` +
      `<font><b/><sz val="11"/><name val="맑은 고딕"/></font>` +
      `<font><b/><sz val="14"/><color rgb="FF0F6F7C"/><name val="맑은 고딕"/></font>` +
      `</fonts>` +
      `<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>` +
      `<fill><patternFill patternType="solid"><fgColor rgb="FF0F6F7C"/><bgColor indexed="64"/></patternFill></fill>` +
      `<fill><patternFill patternType="solid"><fgColor rgb="FFE3F2F2"/><bgColor indexed="64"/></patternFill></fill>` +
      `<fill><patternFill patternType="solid"><fgColor rgb="FFFFF6E8"/><bgColor indexed="64"/></patternFill></fill>` +
      `</fills>` +
      `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>` +
      `<border><left style="thin"><color rgb="FFCCCCCC"/></left><right style="thin"><color rgb="FFCCCCCC"/></right><top style="thin"><color rgb="FFCCCCCC"/></top><bottom style="thin"><color rgb="FFCCCCCC"/></bottom><diagonal/></border></borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="8">` +
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
      `<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>` +
      `<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` +
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>` +
      `<xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>` +
      `<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>` +
      `</cellXfs>` +
      `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
      `</styleSheet>`
    );
  }

  function makeTemplateXlsx() {
    const files = [
      { name: "[Content_Types].xml", data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
        `<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
        `</Types>` },
      { name: "_rels/.rels", data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { name: "xl/workbook.xml", data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets><sheet name="${SHEET_NAME}" sheetId="1" r:id="rId1"/><sheet name="작성 방법" sheetId="2" r:id="rId2"/></sheets></workbook>` },
      { name: "xl/_rels/workbook.xml.rels", data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
        `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>` +
        `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: "xl/styles.xml", data: stylesXml() },
      { name: "xl/worksheets/sheet1.xml", data: sheetSurvey() },
      { name: "xl/worksheets/sheet2.xml", data: sheetHelp() },
    ];
    return zipStore(files);
  }

  // ---------------------------------------------------------------- 읽기
  async function inflateRaw(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function unzip(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("엑셀(.xlsx) 파일이 아닌 것 같아요.");
    const count = view.getUint16(eocd + 10, true);
    let p = view.getUint32(eocd + 16, true);
    const files = {};
    for (let n = 0; n < count; n++) {
      if (view.getUint32(p, true) !== 0x02014b50) throw new Error("엑셀 파일 구조를 읽지 못했어요.");
      const method = view.getUint16(p + 10, true);
      const compSize = view.getUint32(p + 20, true);
      const nameLen = view.getUint16(p + 28, true);
      const extraLen = view.getUint16(p + 30, true);
      const commentLen = view.getUint16(p + 32, true);
      const localOff = view.getUint32(p + 42, true);
      const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
      const lhNameLen = view.getUint16(localOff + 26, true);
      const lhExtraLen = view.getUint16(localOff + 28, true);
      const dataStart = localOff + 30 + lhNameLen + lhExtraLen;
      files[name] = { method, data: bytes.subarray(dataStart, dataStart + compSize) };
      p += 46 + nameLen + extraLen + commentLen;
    }
    const get = async (name) => {
      const f = files[name];
      if (!f) return null;
      const raw = f.method === 0 ? f.data : f.method === 8 ? await inflateRaw(f.data) : null;
      if (!raw) throw new Error("지원하지 않는 압축 방식이에요.");
      return dec.decode(raw);
    };
    return { get, has: (n) => !!files[n] };
  }

  const parseXml = (text) => new DOMParser().parseFromString(text, "application/xml");
  const textOf = (el) => (el ? el.textContent : "");

  async function readXlsxRows(buffer) {
    const zip = await unzip(buffer);
    // 공유 문자열
    const shared = [];
    if (zip.has("xl/sharedStrings.xml")) {
      const doc = parseXml(await zip.get("xl/sharedStrings.xml"));
      doc.querySelectorAll("si").forEach((si) => {
        let t = "";
        si.querySelectorAll("t").forEach((x) => { if (!x.closest("rPh")) t += x.textContent; });
        shared.push(t);
      });
    }
    // 어느 시트를 읽을지: 이름이 '설문지' 인 시트, 없으면 첫 시트
    let sheetPath = "xl/worksheets/sheet1.xml";
    if (zip.has("xl/workbook.xml") && zip.has("xl/_rels/workbook.xml.rels")) {
      const wb = parseXml(await zip.get("xl/workbook.xml"));
      const rels = parseXml(await zip.get("xl/_rels/workbook.xml.rels"));
      const relMap = {};
      rels.querySelectorAll("Relationship").forEach((r) => (relMap[r.getAttribute("Id")] = r.getAttribute("Target")));
      const sheets = [...wb.querySelectorAll("sheet")];
      const pick = sheets.find((s) => s.getAttribute("name") === SHEET_NAME) || sheets[0];
      if (pick) {
        const rid = pick.getAttribute("r:id") || pick.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
        const target = relMap[rid];
        if (target) sheetPath = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
      }
    }
    const xml = await zip.get(sheetPath);
    if (!xml) throw new Error("시트를 찾지 못했어요.");
    const sheet = parseXml(xml);
    const rows = [];
    sheet.querySelectorAll("sheetData > row").forEach((row) => {
      const r = Number(row.getAttribute("r")) - 1;
      const arr = [];
      row.querySelectorAll("c").forEach((c) => {
        const m = /^([A-Z]+)/.exec(c.getAttribute("r") || "");
        if (!m) return;
        const idx = colIndex(m[1]);
        const t = c.getAttribute("t");
        let v = "";
        if (t === "s") v = shared[Number(textOf(c.querySelector("v")))] || "";
        else if (t === "inlineStr") v = [...c.querySelectorAll("is t")].map((x) => x.textContent).join("");
        else v = textOf(c.querySelector("v"));
        arr[idx] = String(v).trim();
      });
      for (let i = 0; i < arr.length; i++) if (arr[i] === undefined) arr[i] = "";
      rows[r] = arr;
    });
    for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
    return rows;
  }

  // ---------------------------------------------------------------- 행 → survey
  function rowsToSurvey(rows) {
    const survey = { title: "", description: "", items: [] };
    const warnings = [];
    const cell = (r, c) => ((rows[r] && rows[r][c]) || "").toString().trim();

    // 1~3행에서 '설문 제목' / '설명' 찾기
    for (let r = 0; r < Math.min(HEADER_ROW - 1, rows.length); r++) {
      const k = cell(r, 0).replace(/\s/g, "");
      if (k === "설문제목" || k === "제목") survey.title = cell(r, 1);
      if (k === "설명") survey.description = cell(r, 1);
    }

    // 머리글 행 찾기 ('구분' 으로 시작)
    let h = -1;
    for (let r = 0; r < rows.length; r++) if (cell(r, 0) === "구분" && cell(r, 1) === "내용") { h = r; break; }
    if (h < 0) throw new Error("머리글(구분·내용·유형·필수…)을 찾지 못했어요. 내려받은 양식의 4행을 지우지 마세요.");

    for (let r = h + 1; r < rows.length; r++) {
      const kind = cell(r, 0);
      const content = cell(r, 1);
      if (!kind && !content) continue; // 빈 줄
      if (!content) { warnings.push(`${r + 1}행: 내용이 비어 있어 건너뛰었어요.`); continue; }

      if (kind === "구역") { survey.items.push({ kind: "section", title: content }); continue; }
      if (kind && kind !== "질문") { warnings.push(`${r + 1}행: 구분 '${kind}'은(는) 알 수 없어 질문으로 처리했어요.`); }

      const options = [];
      for (let c = 5; c < 5 + MAX_OPTIONS; c++) { const v = cell(r, c); if (v) options.push(v); }

      const typeText = cell(r, 2);
      let type;
      if (/체크|복수/.test(typeText)) type = "checkbox";
      else if (/장문|주관|서술/.test(typeText)) type = "paragraph";
      else if (/객관|단일/.test(typeText)) type = "radio";
      else type = options.length ? "radio" : "paragraph";
      if (type !== "paragraph" && options.length === 0) {
        warnings.push(`${r + 1}행: 선택지가 없어 장문형으로 처리했어요.`);
        type = "paragraph";
      }

      let title = content;
      if (type === "radio") title = title.replace(/\s*[(（][^)）]*선택[^)）]*[)）]\s*$/, "").trim();

      const reqText = cell(r, 3).toUpperCase();
      let required;
      if (reqText === "X" || reqText === "N" || /아니|선택/.test(reqText)) required = false;
      else if (reqText === "O" || reqText === "Y" || /예|필수/.test(reqText)) required = true;

      const maxNum = parseInt(cell(r, 4), 10);
      survey.items.push({
        kind: "question",
        title,
        type,
        options: type === "paragraph" ? [] : options,
        max: type === "checkbox" && maxNum > 0 ? maxNum : null,
        required,
      });
    }
    survey.warnings = warnings;
    return survey;
  }

  const api = { makeTemplateXlsx, readXlsxRows, rowsToSurvey, SAMPLE };
  if (typeof module !== "undefined") module.exports = api;
  root.SurveyXlsx = api;
})(typeof window !== "undefined" ? window : globalThis);
