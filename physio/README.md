# 인체생리학 퀴즈 (빈칸 + 원본)

순수 정적 사이트(HTML/CSS/JS, 빌드 없음). 폰에서 쓰기 좋게 만든 빈칸 퀴즈 게임이야.

- `index.html` 진입점
- `app.js` 게임 로직 / `style.css` 스타일
- `data/chapters.js` 장 목록 (홈 화면 카드)
- `data/ch6.js`, `data/ch8.js`, `data/ch9.js`, `data/ch10.js` 장별 문제 데이터 (장마다 파일 하나)
- `tools/gen_chapter.js` 정답이 <mark>로 표시된 HTML에서 data/<장id>.js 를 만드는 변환 스크립트 (`node tools/gen_chapter.js 원본.html ch8`)

## 과제 세트

장마다 `data/ch6w.js`, `ch8w.js`, `ch9w.js`, `ch10w.js` (과제)가 따로 있어. `data/chapters.js`의 `wrong: 'ch6w'` 가 장과 연결해 주고, 장 메뉴 위쪽 탭으로 "요약 문제 / 과제"을 고르면 돼. 기록은 세트별로 따로 저장돼(`physioQuiz.v1.ch6w`). 문제의 `ref`(예: 과제07-2)는 작은 배지로, `tag`는 회색 배지로 나와. 데이터는 `node tools/gen_wrong.js` 로 `오답/과제오답_선택형_정답.html` 에서 만들어.

## 장 추가하는 법 (예: 11장)

1. `data/ch11.js` 를 만든다. 형식은 `data/ch6.js` 와 같아:

```js
window.CHAPTER_DATA = window.CHAPTER_DATA || {};
window.CHAPTER_DATA.ch11 = {
  id: 'ch11',
  title: '11장 ...',
  footnote: '(선택) 장 메뉴/결과 화면 아래에 보여줄 메모',
  sections: [
    { id: 's1', title: '11.1~11.3', desc: '짧은 설명', items: [
      { n: 1, parts: [ { o: ['보기A', '보기B'], a: 0 }, '는 정보를 ', { o: ['보기C', '보기D'], a: 1 }, '로 전달한다.' ] },
      { n: 2, parts: [ '...' ], note: '(선택) 약어 풀이 등' }
    ] }
  ]
};
```

   - `tag`(예: '강의자료에 없음')를 문제에 넣으면 작은 배지로 표시돼. `parts` 는 문자열(그대로 출력)과 빈칸 객체의 배열이야. 문제당 빈칸 1~3개.
   - 빈칸 객체 `{ o: [A, B], a: 0 }` 에서 `a` 는 정답의 인덱스(0 = 앞, 1 = 뒤). 화면에서는 버튼 순서가 매번 랜덤이야.
   - `n` 은 문제 번호, `note` 는 문제 아래에 작게 나오는 메모(약어 풀네임 등).
2. `index.html` 에 `<script src="data/ch11.js"></script>` 한 줄을 `data/ch6.js` 아래에 추가.
3. `data/chapters.js` 에서 해당 장의 `title` 을 채우고 `ready: true` 로 바꾼다. 끝!

문제 번호 · 섹션 id 는 장 안에서만 겹치지 않으면 돼. 기록(localStorage)은 장 id 별로 따로 저장돼 (`physioQuiz.v1.ch11`).

## 로컬에서 보기

```
python3 -m http.server 8000   # 그리고 http://localhost:8000 열기
```

(`index.html` 을 그냥 더블클릭해서 열어도 돼.)

## GitHub Pages

저장소 Settings → Pages 에서 branch 를 main, 폴더를 / (root) 로 지정하면 배포돼.


## 원본 과제 (5지선다)

홈 상단 탭 **원본 과제**에서 LMS 발문·보기 그대로 풀 수 있어. 데이터는 `data/mcq.js`. 원본 과제 모드에서는 5문제마다 `assets/cats/` 고양이 휴식 화면이 나와.

```
node tools/gen_mcq.js [오답정리 HTML 폴더]
```

기본 소스는 `/workspace/study/physiology/과제0*_오답정리.html` (과제06, 07, 08, 08-2, 09, 10).
각 문항: `{ n, stem, o: [보기...], a: 정답인덱스 }`. 기록 키는 `physioMcq.v1.<id>` (빈칸 `physioQuiz.v1.*` 와 분리).


## 복습 OX·객관식 (모범답안)

홈 상단 탭 **복습 OX·객관식**에서 6·8·9·10장 모범답안 포인트를 OX/객관식으로 풀 수 있어. 데이터는 data/model.js (tools/gen_model.py). 기록 키 physioModel.v1.
