/**
 * 제주 여행자 불편 조사 - 구글 폼 자동 생성 스크립트
 * (내용은 docs/설문지.md 와 같습니다)
 *
 * 사용법
 * 1) https://script.google.com 접속 > 새 프로젝트
 * 2) 이 파일 내용을 Code.gs 에 붙여 넣고 저장
 * 3) 위쪽 함수 선택에서 createJejuSurvey 를 고르고 [실행]
 * 4) 처음 한 번 권한 승인 창이 뜨면 본인 계정으로 허용
 * 5) 아래 [실행 로그]에 나오는 편집 링크·응답자 링크·응답 시트 링크를 확인
 */
function createJejuSurvey() {
  const form = FormApp.create('제주 여행자 불편 조사');
  form.setDescription(
    '제주 여행 중 겪은 불편을 알아보기 위한 설문입니다. ' +
    '응답은 앱 기획에만 사용되며, 약 3분이 걸립니다.'
  );
  form.setProgressBar(true);          // 진행 표시줄
  form.setShowLinkToRespondAgain(false);

  // ---------- 1부. 기본 정보 ----------
  form.addSectionHeaderItem().setTitle('1부. 기본 정보');

  addChoice_(form, '어디에서 오셨나요?', [
    '서울·경기·인천', '부산·경남·대구·경북', '대전·충청·광주·전라', '강원·기타 지역', '해외'
  ]);

  addChoice_(form, '누구와 함께 여행하셨나요?', [
    '혼자', '연인·부부', '친구', '어린 자녀를 동반한 가족', '부모님 등 어르신 동반 가족'
  ]);

  // ---------- 2부. 여행 중 불편 ----------
  form.addSectionHeaderItem().setTitle('2부. 여행 중 불편');

  addChoice_(form, '제주 여행에서 가장 불편했던 영역은 무엇인가요?', [
    '이동·교통 (렌터카, 버스, 주차)',
    '숙소 찾기·예약',
    '맛집·카페 정보',
    '관광지·오름 정보 (위치, 난이도, 소요 시간)',
    '날씨 변화에 따른 일정 조정',
    '언어·소통',
    '불편한 점이 없었다'
  ], '1개 선택');

  addCheckbox_(form, '여행 정보를 주로 어디에서 찾으셨나요?', [
    '포털 검색 (네이버, 구글 등)',
    '지도 앱 (카카오맵, 네이버지도 등)',
    'SNS (인스타그램, 유튜브 등)',
    '블로그·후기 사이트',
    '지인 추천',
    '현지 안내소·관광 책자'
  ], '모두 선택');

  addCheckbox_(form, '정보를 찾을 때 겪은 어려움은 무엇인가요?', [
    '정보가 너무 많아 고르기 어려움',
    '광고성 후기가 많아 믿기 어려움',
    '정보가 오래되어 실제와 다름',
    '여러 앱을 오가야 해서 번거로움',
    '현재 위치 기준의 정보가 부족함',
    '특별한 어려움이 없었다'
  ], '모두 선택');

  addChoice_(form, '이동 중 가장 불편했던 점은 무엇인가요?', [
    '대중교통 배차 간격이 길고 정보가 부정확함',
    '주차 공간을 찾기 어려움',
    '목적지 간 이동 시간을 예측하기 어려움',
    '렌터카·택시를 구하기 어려움',
    '길 찾기가 어려움 (오름 등 비포장 구간 포함)',
    '이동에서 불편한 점이 없었다'
  ], '1개 선택');

  addChoice_(form, '날씨나 현장 상황 때문에 일정을 바꿔야 했던 적이 있나요?', [
    '자주 있었다', '가끔 있었다', '거의 없었다', '전혀 없었다'
  ], '1개 선택');

  // 최대 2개까지만 선택하도록 제한
  const q8 = addCheckbox_(form, '아래 기능 중 앱에 가장 필요하다고 생각하는 것은 무엇인가요?', [
    '현재 위치 기반 주변 추천',
    '날씨에 맞춘 일정 추천',
    '오름·관광지의 실시간 혼잡도와 주차 정보',
    '이동 시간을 반영한 일정 짜기',
    '믿을 수 있는 현지인 후기',
    '다국어 안내'
  ], '최대 2개 선택');
  q8.setValidation(
    FormApp.createCheckboxValidation()
      .setHelpText('최대 2개까지 선택할 수 있어요.')
      .requireSelectAtMost(2)
      .build()
  );

  addChoice_(form, '여행 앱에 대해 어떻게 생각하시나요?', [
    '이런 앱이 있다면 꼭 사용하겠다',
    '괜찮으면 사용해 보겠다',
    '잘 모르겠다',
    '사용하지 않을 것 같다'
  ], '1개 선택');

  // ---------- 3부. 자유 의견 (선택 사항) ----------
  form.addSectionHeaderItem().setTitle('3부. 자유 의견');

  form.addParagraphTextItem()
    .setTitle('제주 여행 중 가장 불편했던 순간과, 그때 어떤 도움이 있었으면 좋았을지 자유롭게 적어 주세요.')
    .setHelpText('선택 사항이에요. 건너뛰어도 괜찮아요.')
    .setRequired(false);

  form.setConfirmationMessage('설문에 참여해 주셔서 감사합니다. 혼저 옵서예!');

  // ---------- 응답을 모아 볼 구글 시트 연결 ----------
  const sheet = SpreadsheetApp.create('제주 여행자 불편 조사 (응답)');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  // 응답을 받으려면 폼이 게시된 상태여야 합니다.
  // 공개할 준비가 되면 아래 주석을 풀고 다시 실행하거나, 폼 화면에서 [게시]를 누르세요.
  // form.setPublished(true);

  Logger.log('편집 링크   : ' + form.getEditUrl());
  Logger.log('응답자 링크 : ' + form.getPublishedUrl());
  Logger.log('응답 시트   : ' + sheet.getUrl());
}

/** 하나만 고르는 필수 문항 (객관식) */
function addChoice_(form, title, choices, helpText) {
  const item = form.addMultipleChoiceItem();
  item.setTitle(title).setChoiceValues(choices).setRequired(true);
  if (helpText) item.setHelpText(helpText);
  return item;
}

/** 여러 개 고르는 필수 문항 (체크박스) */
function addCheckbox_(form, title, choices, helpText) {
  const item = form.addCheckboxItem();
  item.setTitle(title).setChoiceValues(choices).setRequired(true);
  if (helpText) item.setHelpText(helpText);
  return item;
}
