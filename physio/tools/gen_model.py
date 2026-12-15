#!/usr/bin/env python3
"""모범답안(goals_qa data) → 퀴즈용 MCQ/TF model.js 생성."""
from __future__ import annotations
import json, re, random, ast
from pathlib import Path

ROOT = Path('/workspace/study/physiology')
DATA = ROOT / 'goals_qa' / 'data'
OUT = ROOT / 'quiz-site' / 'data' / 'model.js'
ITEMS = json.loads((ROOT / 'goals_qa' / 'items.json').read_text())

random.seed(20261216)

CH_META = {
    6: ('m6', '6장', '신경계'),
    8: ('m8', '8장', '근육생리학'),
    9: ('m9', '9장', '심장혈관계'),
    10: ('m10', '10장', '호흡계'),
}

def strip_mark(s: str) -> str:
    s = re.sub(r'==([^=]+)==', r'\1', s)
    s = re.sub(r'\{\{([^}]*)\}\}', r'\1', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s

def has_extra(s: str) -> bool:
    return '강의자료에 없음' in s or '{{' in s and '강의' in s

def clean_kw_line(line: str):
    line = line.strip().lstrip('•').strip()
    line = strip_mark(line)
    if not line or len(line) < 3:
        return None
    # split term : def
    for sep in [': ', '：', ' → ', '→', ' = ', '=']:
        if sep in line:
            a, b = line.split(sep, 1)
            a, b = a.strip(), b.strip()
            if 1 < len(a) <= 40 and 2 < len(b) <= 80:
                return a, b
    return None

def load_D(path: Path):
    ns = {}
    exec(path.read_text(), ns)
    return ns['D']

def chapter_blocks():
    """Return {ch: [(kind, num, dict), ...]} kind in goal|q"""
    # Map items.json order to data files
    # ch06a = 13 goals, ch06b+c = 56 qs, etc.
    files = {
        6: [('goal', DATA/'ch06a.py'), ('q', DATA/'ch06b.py'), ('q', DATA/'ch06c.py')],
        8: [('goal', DATA/'ch08.py')],  # ch08 has goals+qs mixed? check
        9: [('goal', DATA/'ch09a.py'), ('q', DATA/'ch09b.py'), ('q', DATA/'ch09c.py')],
        10: [('goal', DATA/'ch10a.py'), ('q', DATA/'ch10b.py'), ('q', DATA/'ch10c.py')],
    }
    # Verify ch08 structure: 5 goals + 28 qs = 33 dicts — all in one file
    out = {}
    for ch, specs in files.items():
        blocks = []
        g_i = 0
        q_i = 0
        if ch == 8:
            D = load_D(DATA/'ch08.py')
            # first 5 are goals, rest qs (from items.json counts)
            for i, d in enumerate(D):
                if i < 5:
                    g_i += 1
                    blocks.append(('goal', g_i, d))
                else:
                    q_i += 1
                    blocks.append(('q', q_i, d))
        else:
            for kind, path in specs:
                D = load_D(path)
                for d in D:
                    if kind == 'goal':
                        g_i += 1
                        blocks.append(('goal', g_i, d))
                    else:
                        q_i += 1
                        blocks.append(('q', q_i, d))
        out[ch] = blocks
    return out

def src_tag(kind, num, ch):
    return f'목표 {ch}-{num}' if kind == 'goal' else f'Q {ch}-{num}'

def make_tf(stem, ans: bool, explain, src, tag=None):
    return {
        'type': 'tf', 'stem': stem, 'a': bool(ans),
        'explain': explain, 'src': src, 'tag': tag
    }

def make_mcq(stem, options, correct_idx, explain, src, tag=None):
    return {
        'type': 'mcq', 'stem': stem, 'o': options, 'a': int(correct_idx),
        'explain': explain, 'src': src, 'tag': tag
    }

def distractors_from(pool, correct, n=3):
    cands = [x for x in pool if x != correct]
    random.shuffle(cands)
    return cands[:n]

def gen_from_keywords(kind, num, ch, d, term_pool):
    qs = []
    src = src_tag(kind, num, ch)
    tag = '강의자료에 없음' if has_extra(d.get('a','')) else None
    kws = []
    for line in d.get('k') or []:
        pair = clean_kw_line(line)
        if pair:
            kws.append(pair)
    # TF true from keywords
    for term, defin in kws[:4]:
        # skip very long or awkward
        if len(term) > 28 or len(defin) > 55:
            continue
        stem = f'{term}은(는) {defin}.'
        if stem.endswith('..'):
            stem = stem[:-1]
        # avoid double 은는
        stem = stem.replace('은(는) 은', '은').replace('은(는) 는', '는')
        explain = f'{term}: {defin}'
        qs.append(make_tf(stem, True, explain, src, tag))
    # TF false: swap definitions within same item if ≥2 kws
    if len(kws) >= 2:
        (t1, d1), (t2, d2) = kws[0], kws[1]
        if d1 != d2 and len(d2) <= 55 and len(t1) <= 28:
            stem = f'{t1}은(는) {d2}.'
            explain = f'틀림. {t1} → {d1} / {t2} → {d2}'
            qs.append(make_tf(stem, False, explain, src, tag))
    # MCQ: which term matches definition (only when definition is informative)
    for term, defin in kws[:5]:
        if len(defin) < 10 or len(term) > 28 or len(term) < 2:
            continue
        # skip fragment-y defs
        if defin.count(' ') + defin.count('·') + defin.count('/') < 1 and len(defin) < 14:
            if not any(x in defin for x in ['한다', '이다', '역할', '기능', '전달', '조절', '생성', '결합', '위치']):
                continue
        # distractors should be similar length-ish terms from pool
        opts_terms = [term] + distractors_from(term_pool, term, 5)
        opts_terms = [o for o in opts_terms if 1 < len(o) <= 36]
        seen=set(); opts=[]
        for o in opts_terms:
            if o not in seen:
                seen.add(o); opts.append(o)
        if term not in opts or len(opts) < 4:
            continue
        opts = opts[:4]
        random.shuffle(opts)
        ai = opts.index(term)
        stem = f'다음 설명에 해당하는 것은?\n「{defin}」'
        explain = f'{term}: {defin}'
        qs.append(make_mcq(stem, opts, ai, explain, src, tag))
    return qs

def gen_from_box(kind, num, ch, d):
    qs = []
    box = d.get('box')
    if not box:
        return qs
    src = src_tag(kind, num, ch)
    tag = '강의자료에 없음' if has_extra(d.get('a','')) else None
    text = strip_mark(box)
    # extract ==pairs== before strip for highlights
    marks = re.findall(r'==([^=]+)==', box)
    # confusion often has A = X, B = Y pattern
    # Make TF from first two marked clauses if they look like facts
    for m in marks[:2]:
        m = m.strip()
        if 8 <= len(m) <= 70 and ('=' in m or '은' in m or '는' in m or '→' in m):
            # if contains contrast with comma, take as true statement of first half
            qs.append(make_tf(m if m.endswith('.') else m + '.', True, text[:160], src, tag))
    # MCQ from "A vs B" style: pick correct pairing
    # Look for patterns like "X = Y" in marks
    pairs = []
    for m in marks:
        for sep in [' = ', '=', ' → ', '→', ': ']:
            if sep in m:
                a,b = m.split(sep,1)
                a,b=a.strip(),b.strip()
                if a and b and len(a)<40 and len(b)<50:
                    pairs.append((a,b))
                break
    if len(pairs) >= 2:
        (a1,b1),(a2,b2)=pairs[0],pairs[1]
        # correct pairing question
        stem = f'{a1}에 올바르게 짝지어진 것은?'
        opts = [b1, b2]
        extra = [b for _,b in pairs[2:6] if b not in opts]
        opts += extra
        # need at least 3 real choices; else skip
        opts = list(dict.fromkeys(opts))
        if len(opts) < 3:
            pass
        else:
            opts = opts[:4]
            correct = b1
            random.shuffle(opts)
            ai = opts.index(correct)
            qs.append(make_mcq(stem, opts, ai, text[:180], src, tag))
    return qs

def gen_from_highlights(kind, num, ch, d, used_stems):
    """Create a few high-signal TFs from short highlighted facts in answer."""
    qs = []
    src = src_tag(kind, num, ch)
    tag = '강의자료에 없음' if has_extra(d.get('a','')) else None
    a = d.get('a','')
    marks = re.findall(r'==([^=]+)==', a)
    # Prefer short noun-phrase facts that look like "X는 Y"
    for m in marks:
        m=m.strip()
        if not (6 <= len(m) <= 48):
            continue
        # skip bare nouns without relation words
        if not any(x in m for x in ['감각','운동','처리','전달','수축','이완','증가','감소','생성','흡수','방출','조절','억제','열림','닫힘','통과','결합','운반','확산']):
            # still allow if looks like role phrase
            if '·' not in m and '/' not in m:
                continue
        stem = None
        # patterns like "등쪽(뒤뿔)이 감각, 배쪽(앞뿔)이 운동"
        if '감각' in m and '운동' in m and ('등' in m or '뒤' in m):
            stem = '척수 회색질에서 등쪽(뒤뿔)은 감각, 배쪽(앞뿔)은 운동 기능을 맡는다.'
            ans = True
            explain = m
        elif m in ('상행로', '하행로'):
            continue
        else:
            continue
        if stem and stem not in used_stems:
            used_stems.add(stem)
            qs.append(make_tf(stem, ans, explain, src, tag))
    return qs

# Hand-crafted high-value stems from known 모범답안 points (facts only from source)
# These fill gaps where keyword generation is weak; all grounded in goals_qa text.
HAND = {
    6: [
        make_tf('척수신경 31쌍은 감각과 운동이 함께 있는 혼합신경이다.', True, '척수신경 31쌍 = 혼합신경', '목표 6-1'),
        make_mcq('뇌줄기(중간뇌·교뇌·연수)의 역할로 옳은 것은?',
                 ['앞뇌·소뇌를 척수에 연결하고 뇌신경 10쌍 처리', '섭식·체온조절·신경내분비만 담당', '원하지 않는 운동만 억제', '감각을 겉질로만 전달'],
                 0, '뇌줄기: 연결 + 뇌신경 10쌍 처리. 시상하부는 섭식·체온 등, 기저핵은 운동 선택·억제, 시상은 감각 중계.', '목표 6-1'),
        make_mcq('혈액-뇌 장벽에서 수용성 물질(포도당 등)이 들어가는 방식은?',
                 ['운반체를 이용한 중개수송', '내피세포 사이 틈으로 자유 확산', '무조건 차단되어 진입 불가', '림프관을 통한 이동'],
                 0, '지용성(O2·CO2)은 막 통과, 수용성은 운반체 중개수송. 밀착연접이 세포사이 틈을 막음.', '목표 6-3'),
        make_tf('혈액-뇌 장벽의 핵심 해부 구조는 내피세포 사이 밀착연접(치밀연접)이다.', True, '내피세포 사이 밀착연접 + 별아교세포가 장벽 형성 도움', '목표 6-3'),
        make_tf('간극연접이 혈액-뇌 장벽의 핵심 구조이다.', False, 'BBB 핵심은 밀착연접. 간극연접은 심근·단일단위 평활근 동시 수축 쪽.', '목표 6-3'),
        make_mcq('다발성경화증의 주요 원인으로 옳은 것은?',
                 ['말이집 소실', '흑색질 도파민성 뉴런 소실', '콜린성 뉴런 소실과 플라그', '기저핵의 유전적 결함으로 불수의 운동 증가'],
                 0, '다발성: 말이집 / 파킨슨: 도파민 / 알츠하이머: 콜린성·플라그 / 헌팅톤: 기저핵 유전 결함', 'Q 6-1'),
        make_mcq('파킨슨병과 가장 직접 연관된 소실은?',
                 ['흑색질 도파민성 뉴런', '말이집', '콜린성 뉴런', '척수 뒤뿔 감각뉴런'],
                 0, '파킨슨 = 흑색질 도파민성 뉴런 소실 → 운동 장애', 'Q 6-1'),
        make_tf('알츠하이머병은 주로 말이집 소실로 기억 장애가 온다.', False, '알츠하이머: 콜린성 뉴런 소실·플라그. 말이집 소실은 다발성경화증.', 'Q 6-1'),
        make_mcq('척수에서 감각신경이 들어오는 쪽과 운동신경 세포체가 있는 쪽의 짝으로 옳은 것은?',
                 ['등쪽(뒤뿔) 감각 / 배쪽(앞뿔) 운동', '배쪽 감각 / 등쪽 운동', '백색질 감각 / 회색질 운동', '상행로 운동 / 하행로 감각'],
                 0, '회색질: 등쪽 감각, 배쪽 운동. 백색질은 상행(감각)·하행(운동) 통로.', '목표 6-1'),
        make_tf('뇌척수액(CSF)은 뇌의 쿠션 역할을 하며 충격을 흡수한다.', True, 'CSF: 뇌의 쿠션, 안정적 간질액 환경', '목표 6-2'),
        make_mcq('CNS에서 말이집을 만드는 세포는?',
                 ['희소돌기아교세포', '슈반세포', '미세아교세포', '뇌실막세포'],
                 0, 'CNS 말이집 = 희소돌기아교세포 / PNS 말이집 = 슈반세포', '목표 6-2'),
        make_tf('슈반세포는 중추신경계(CNS)에서 말이집을 형성한다.', False, '슈반세포는 PNS. CNS는 희소돌기아교세포.', '목표 6-2'),
        make_mcq('별아교세포의 역할로 옳지 않은 것은?',
                 ['말이집 형성', '글루탐산 제거', '간질액 K+ 유지', '혈액-뇌 장벽 형성 도움'],
                 0, '말이집은 희소돌기아교세포(CNS)·슈반(PNS). 별아교는 글루탐산·K+·BBB.', '목표 6-2'),
        make_tf('대뇌겉질은 최고 수준의 신경 처리(인지·사고·기억·운동 명령)를 맡는다.', True, '대뇌겉질: 최고 수준 신경 처리', '목표 6-1'),
        make_mcq('원하지 않는 운동을 억제하고 목적에 맞는 운동을 선택하는 구조는?',
                 ['기저핵', '소뇌', '시상', '연수'],
                 0, '기저핵: 운동 선택·억제 / 소뇌: 조정·균형 / 시상: 감각 중계', '목표 6-1'),
        make_tf('시상하부는 감각을 대뇌겉질로 전달하는 중계 핵이다.', False, '시상 = 감각 중계. 시상하부 = 섭식·체온·신경내분비·하루주기.', '목표 6-1'),
        make_mcq('교감신경계의 해부학적 기시로 옳은 것은?',
                 ['흉수와 요수(흉요수)', '뇌줄기와 천수', '경수만', '대뇌겉질 직접 기시'],
                 0, '교감 = 흉요수 기시 / 부교감 = 뇌줄기+천수', '목표 6-10' if False else '목표 6-10'),
        make_tf('부교감신경계는 주로 흉수와 요수에서 기시한다.', False, '부교감 = 뇌줄기+천수. 흉요수는 교감.', '목표 6-10'),
        make_mcq('골격근 운동종판에서 아세틸콜린이 결합하는 수용체는?',
                 ['니코틴성 콜린 수용체', '무스카린성 콜린 수용체', '베타-1 아드레날린 수용체', '알파-1 아드레날린 수용체'],
                 0, '골격근 종판 = 니코틴성. 부교감 효과기는 주로 무스카린성.', '목표 6-11'),
        make_tf('브로카 영역 손상 시 말은 이해되지만 유창한 말 산출이 어렵다.', True, '브로카: 표현/산출 / 베르니케: 이해·의미', '목표 6-7'),
    ],
    8: [
        make_tf('근절(sarcomere)의 양쪽 끝 경계이며 액틴이 부착하는 구조는 Z선이다.', True, 'Z선 = 근절 경계 + 액틴 부착', '목표 8-1'),
        make_mcq('활주필라멘트 이론에서 수축 시 길이가 거의 변하지 않는 것은?',
                 ['A밴드', 'H역', 'I밴드', '근절 전체'],
                 0, '필라멘트 길이는 유지. A밴드(미오신 구간) 유지, H·I·근절은 짧아짐.', '목표 8-2'),
        make_tf('근육 수축 시 H역은 넓어진다.', False, '수축 시 H역·I밴드·근절 ↓, A밴드는 유지.', '목표 8-2'),
        make_mcq('흥분-수축 결합에서 T관 전압을 감지해 SR의 Ca²⁺ 방출을 여는 수용체 짝은?',
                 ['DHP 수용체와 라이아노딘(RyR) 수용체', '니코틴 수용체와 무스카린 수용체', '트로포닌과 트로포미오신', 'Na+/K+ ATPase와 SERCA'],
                 0, 'T관 DHP가 전압 감지 → RyR 개방 → SR Ca²⁺ 방출', '목표 8-3'),
        make_tf('신경근육연접에서 시냅스 틈으로 분비되어 근막 니코틴 수용체에 결합하는 전달물질은 아세틸콜린이다.', True, '운동신경 말단 → ACh → 니코틴 수용체', '목표 8-3'),
        make_mcq('제1형 지근(적색근) 섬유의 특성으로 옳은 것은?',
                 ['미토콘드리아·미오글로빈이 많아 피로에 강하다', '미오글로빈이 적어 백색으로 보인다', '빠르게 수축하지만 쉽게 피로하다', '무산소 해당만으로만 ATP를 만든다'],
                 0, 'Type I: 미토·미오글로빈 ↑ → 산화적·지구력', '목표 8-4'),
        make_tf('제1형 지근 섬유는 미오글로빈 함량이 낮아 백색근으로 불린다.', False, '지근(Type I)=적색근, 미오글로빈·미토 ↑', '목표 8-4'),
        make_mcq('골격근이 뼈에 붙는 데 쓰는 구조는?',
                 ['힘줄', '인대', '연골', '윤활낭'],
                 0, '골격근-뼈 = 힘줄. 인대는 뼈-뼈.', '목표 8-1'),
        make_tf('T소관은 근섬유막에서 세포 안으로 들어간 함입이며, 측낭과 함께 트라이어드를 이룬다.', True, 'T소관 + 측낭 2개 = 트라이어드', '목표 8-1'),
        make_mcq('근소포체(SR) 측낭에 주로 저장되는 이온은?',
                 ['칼슘이온(Ca²⁺)', '나트륨이온(Na⁺)', '염화이온(Cl⁻)', '마그네슘만'],
                 0, 'SR 측낭 = Ca²⁺ 저장 → 방출 시 수축', '목표 8-1'),
        make_tf('평활근과 골격근은 모두 뚜렷한 근절(Z선–Z선) 구조를 가진다.', False, '골격근·심근은 가로무늬(근절). 평활근은 근절 없음.', '목표 8-5'),
        make_mcq('교차다리 주기에서 미오신 머리가 액틴에서 떨어지려면 필요한 것은?',
                 ['새로운 ATP 결합', 'Ca²⁺가 트로포닌에 결합', 'ADP만 남음', '트로포미오신이 액틴을 덮음'],
                 0, '새 ATP가 미오신에 결합해야 액틴에서 분리. Ca²⁺는 결합 자리 노출.', '목표 8-2'),
        make_tf('수축 후 이완하려면 세포질 Ca²⁺가 SR로 다시 들어가야 한다.', True, 'SERCA 등으로 Ca²⁺ 재흡수 → 트로포닌에서 Ca 떨어짐 → 이완', '목표 8-3'),
        make_mcq('운동단위(motor unit)의 정의로 가장 가까운 것은?',
                 ['하나의 운동뉴런과 그것이 지배하는 근섬유들', '하나의 근절과 그 Z선', '하나의 T소관과 측낭', '하나의 힘줄과 뼈 부착부'],
                 0, '운동단위 = 1 운동뉴런 + 지배 근섬유', '목표 8-3'),
        make_tf('단일연축보다 빠른 빈도로 자극하면 연축이 합쳐져 장력이 커질 수 있다(파상수축).', True, '자극 빈도↑ → 합쳐짐(파상·강직 수축)', '목표 8-3'),
        make_mcq('등장성 수축과 등척성 수축의 차이로 옳은 것은?',
                 ['등장성: 길이 변하며 부하 이동 / 등척성: 길이 거의 고정·장력만', '등장성: 길이 고정 / 등척성: 길이 변화', '둘 다 근절 길이가 반드시 늘어난다', '등척성만 교차다리가 돈다'],
                 0, 'isotonic=길이 변화, isometric=길이 고정·장력', 'Q 8-10'),
        make_tf('횡문(가로무늬)은 액틴·미오신 배열이 근절로 정렬되어 보인다.', True, '골격근·심근 = 가로무늬근', '목표 8-1'),
        make_mcq('골격근 수축의 조절 단백질로 Ca²⁺가 직접 결합하는 것은?',
                 ['트로포닌', '트로포미오신', '액틴만', '티틴만'],
                 0, 'Ca²⁺ → 트로포닌 → 트로포미오신 위치 이동 → 액틴 자리 노출', '목표 8-2'),
        make_tf('미오신은 얇은 필라멘트, 액틴은 두꺼운 필라멘트이다.', False, '미오신=두꺼운(thick), 액틴=얇은(thin)', '목표 8-1'),
        make_mcq('ATP가 근육에서 쓰이는 일로 옳지 않은 것은?',
                 ['산소와 직접 결합해 헤모글로빈을 만든다', '교차다리 내려치기·분리', 'SR로 Ca²⁺ 펌프', '휴지막 전위 유지(Na+/K+ ATPase)'],
                 0, 'ATP: 교차다리, Ca 펌프, Na/K 펌프 등. Hb 생성과 무관.', '목표 8-4'),
    ],
    9: [
        make_tf('심실간 격벽은 좌·우 심실을 막아 동맥혈과 정맥혈이 섞이지 않게 한다.', True, '심실간 격벽 = 좌우 심실 분리', '목표 9-1'),
        make_mcq('심박출량(CO)을 직접 구성하는 두 변수는?',
                 ['심장박동수(HR)와 1회 박출량(SV)', '평균동맥압과 말초저항', '수축기압과 이완기압', '혈액량과 헤마토크리트만'],
                 0, 'CO = HR × SV', '목표 9-7'),
        make_tf('CO = HR × SV 이다.', True, '심박출량 = 심박수 × 1회 박출량', '목표 9-7'),
        make_mcq('평균동맥압(MAP)을 떨어뜨리는 요인으로 적절한 것은?',
                 ['소동맥 직경 증가', '소동맥 직경 감소', '심박출량 증가', '혈액 점도 증가만'],
                 0, '소동맥 직경↑ → 저항↓ → MAP↓', '목표 9-10'),
        make_tf('소동맥 직경이 증가하면 말초저항이 줄어 평균동맥압이 감소하는 쪽으로 작용한다.', True, '직경↑ → R↓ → MAP↓', '목표 9-10'),
        make_mcq('심실 충전 시기 판막 상태로 옳은 것은?',
                 ['방실판막(AV) 열림, 반월판 닫힘', 'AV 닫힘, 반월판 열림', '둘 다 열림', '둘 다 닫힘'],
                 0, '충전: 심방→심실로 들어오므로 AV 열림, 대동맥/폐동맥으로 안 나가게 반월판 닫힘', '목표 9-3'),
        make_tf('심실 수축으로 혈액을 동맥으로 내보낼 때 방실판막은 열려 있다.', False, '구출 시 AV 닫힘(역류 방지), 반월판 열림', '목표 9-3'),
        make_mcq('MAP 신경조절에서 대동맥궁·경동맥동의 역할은?',
                 ['압력 센서(수용기)', '통합 중추', '효과기(심장·혈관 자체)', '호르몬만 분비'],
                 0, '센서=대동맥궁·경동맥동 / 통합=연수 / 효과기=심장·혈관', '목표 9-10'),
        make_tf('평균동맥압 조절의 통합 중추는 대동맥궁과 경동맥동이다.', False, '대동맥궁·경동맥동은 센서. 통합 중추는 연수.', '목표 9-10'),
        make_mcq('노르에피네프린이 소동맥 평활근 α 수용체에 결합하면?',
                 ['혈관수축', '혈관이완만', '심박수만 감소', '혈장 단백질 합성'],
                 0, 'NE–α → 혈관수축', '목표 9-8'),
        make_tf('안정 상태에서 전체 혈액 부피의 가장 큰 비율은 전신 동맥에 있다.', False, '가장 큰 비율은 정맥(용량혈관).', '목표 9-8'),
        make_mcq('안정 시 혈액 부피가 가장 많이 분포하는 곳은?',
                 ['정맥', '대동맥', '모세혈관만', '좌심실만'],
                 0, '정맥 = 용량혈관, 안정 시 부피 비율 최대', '목표 9-8'),
        make_tf('성숙 적혈구는 감염 조직으로 나가 세균을 직접 제거한다.', False, '기체 운반이 적혈구 일. 세균 제거는 백혈구.', '목표 9-11'),
        make_mcq('혈소판의 기원으로 옳은 것은?',
                 ['골수 거핵구에서 나온 세포 조각', '간에서 분비되는 완전한 핵세포', '림프절의 형질세포', '신장 에리트로포이에틴 자체'],
                 0, '혈소판 = 거핵구 조각 → 혈소판 마개', '목표 9-14'),
        make_tf('모세혈관벽에서 혈액과 간질 사이 물질 교환이 일어나며 bulk flow도 발생한다.', True, '교환 + 벽을 가로지르는 덩어리 흐름(bulk flow)', '목표 9-9'),
        make_mcq('MAP가 정상보다 낮을 때 나타나는 결과로 옳은 짝은?',
                 ['저혈압 — 조직 혈류 부족', '고혈압 — 조직 혈류 부족', '저혈압 — 즉시 혈관 파열', '정상혈압 — 쇼크'],
                 0, 'MAP↓ = 저혈압 → 조직 관류 부족', '목표 9-10'),
        make_tf('심장의 박동수·수축력을 올리는 교감 작용의 주된 심장 아드레날린 수용체는 β1이다.', True, '심장: NE → β1 → HR↑·수축력↑', '목표 9-6'),
        make_mcq('위기 상황에서 심박·수축력을 올리는 주된 심장 수용체는?',
                 ['β1', 'β2', 'α1', '무스카린 M2'],
                 0, '심장 교감 = β1. β2는 기관지 등, α1 혈관수축, M2는 부교감 억제.', '목표 9-6'),
        make_tf('좌심실과 우심실 사이 칸막이는 심방간 격벽이다.', False, '심실 사이 = 심실간 격벽. 심방간 격벽은 좌우 심방 사이.', '목표 9-2'),
        make_mcq('Frank–Starling 법칙에 가장 가까운 설명은?',
                 ['심장으로 들어온 혈액이 늘면(전부하↑) 1회 박출량이 늘어난다', '심박수만으로 혈압이 결정된다', '정맥 용량이 늘수록 반드시 MAP가 떨어진다', '판막이 열릴수록 저항이 커진다'],
                 0, '전부하↑ → 심실 신장 → SV↑ (Starling)', '목표 9-7'),
        make_tf('반월판은 심방과 심실 사이에 있다.', False, '반월판 = 심실–대동맥/폐동맥. AV = 심방–심실.', '목표 9-3'),
        make_mcq('혈압 수용기 반사가 혈압이 갑자기 올랐을 때 하는 일로 적절한 것은?',
                 ['부교감↑·교감↓로 심박·저항을 낮추려 한다', '무조건 교감만 더 올린다', '적혈구를 즉시 파괴한다', '방실판을 강제로 연다'],
                 0, '음성피드백: MAP↑ 감지 → 심박·혈관저항 ↓ 방향으로', '목표 9-10'),
        make_tf('지혈 과정에서 혈소판 마개는 손상 부위에 혈소판이 모여 형성된다.', True, '혈소판 부착·응집 → plug', '목표 9-14'),
        make_mcq('외인성·내인성 경로가 만나 최종적으로 가는 지혈 단계는?',
                 ['공통경로(피브린 형성 등)', '오직 혈관연축만', '적혈구 생성만', '림프 순환만'],
                 0, '내인·외인 → 공통경로 → 피브린 혈전', '목표 9-14'),
    ],
    10: [
        make_tf('외호흡에서 폐 꽈리와 모세혈관 사이 기체 교환의 주된 원리는 확산이다.', True, '분압 차이에 의한 확산', '목표 10-1'),
        make_mcq('대기 산소가 조직에 도달하는 외호흡 4단계 순서로 옳은 것은?',
                 ['허파 환기 → 폐·혈액 교환 → 혈액 운반 → 혈액·조직 교환', '혈액 운반 → 허파 환기 → 조직 교환 → 폐 교환', '폐·혈액 교환 → 허파 환기 → 조직 교환 → 운반', '조직 교환 → 운반 → 환기 → 폐 교환'],
                 0, '환기 → 폐↔혈 교환 → 운반 → 혈↔조직 교환', '목표 10-1'),
        make_tf('내호흡에서 세포가 O₂로 ATP를 만들 때 강의자료와 직접 연관된 대사는 산화적 인산화이다.', True, 'O₂ 이용 ATP = 산화적 인산화', '목표 10-1'),
        make_mcq('폐포 공기와 혈액 사이 O₂·CO₂ 이동의 원동력은?',
                 ['부분압력(분압) 기울기', '능동수송 펌프만', '림프로의 여과만', '신경 자극의 크기'],
                 0, '기체는 분압 높은 쪽 → 낮은 쪽으로 확산', '목표 10-3'),
        make_tf('흡기 시 가슴안 부피가 커지면 폐포압이 대기압보다 낮아져 공기가 들어온다.', True, '부피↑ → 압력↓ → 흡기', '목표 10-6'),
        make_mcq('安静 흡기에 주로 쓰이는 근육은?',
                 ['횡격막(과 외늑간근)', '복근만', '내늑간근만으로만', '유두근'],
                 0, '안정 흡기: 횡격막 + 외늑간근', '목표 10-6'),
        make_tf('표면활성물질(surfactant)은 폐포 표면장력을 낮춰 허파가 찌그러지기 어렵게 한다.', True, 'surfactant → 표면장력↓ → 허파 팽창 유지', '목표 10-5'),
        make_mcq('산소의 혈액 속 주된 운반 형태는?',
                 ['헤모글로빈에 결합(HbO₂)', '혈장에 다량 용해만', '백혈구 안에 저장', '혈소판에 결합'],
                 0, 'O₂ 대부분 Hb 결합. 용해분은 적음.', '목표 10-11'),
        make_tf('이산화탄소는 헤모글로빈의 철(heme iron)에 산소와 같은 자리에 결합한다.', False, 'CO₂는 글로빈 아미노기 쪽(카르바미노Hb). O₂ 자리는 철.', '목표 10-11'),
        make_mcq('카르바미노헤모글로빈이란?',
                 ['CO₂가 Hb 아미노기에 결합한 형태', 'CO가 철에 결합한 형태', 'O₂만 결합한 Hb', '빌리루빈-Hb 복합체'],
                 0, 'carbamino = CO₂ + 아미노기', '목표 10-11'),
        make_tf('보어 효과: 조직에서 CO₂·H+ 증가 등은 Hb의 O₂ 친화도를 낮춰 산소 하적을 돕는다.', True, '친화도↓ → 조직에 O₂ 잘 내려줌', '목표 10-11'),
        make_mcq('조직 모세혈관에서 산소헤모글로빈 해리를 돕는 요인으로 적절한 것은?',
                 ['PCO₂·H⁺ 증가(보어 효과)', 'PCO₂ 감소만', '온도 감소만', '2,3-DPG 완전 소실만'],
                 0, '조직: CO₂·H+·온도·DPG 등 → O₂ 친화도↓', '목표 10-11'),
        make_tf('CO₂의 혈액 운반 중 가장 큰 비율은 탄산수소이온(HCO₃⁻) 형태이다.', True, 'CO₂: HCO₃⁻ > 카르바미노 > 용해', '목표 10-11'),
        make_mcq('호흡중추가 주로 위치하는 곳은?',
                 ['연수(및 교뇌 조절)', '소뇌피질만', '척수 뒤뿔만', '시상하부만'],
                 0, '기본 리듬: 연수. 교뇌가 조절에 가담.', '목표 10-13'),
        make_tf('말초화학수용체는 주로 경동맥체·대동맥체에서 O₂·CO₂·pH 변화를 감지한다.', True, '말초화학수용기: 경동맥체·대동맥체', '목표 10-14'),
        make_mcq('중추화학수용체가 가장 민감하게 반응하는 쪽은?',
                 ['뇌척수액/뇌 쪽 CO₂(→pH) 변화', '혈중 포도당만', '혈중 Na⁺만', '헤마토크리트만'],
                 0, '중추화학수용기: 연수 근처, CO₂→H+ 변화에 민감', '목표 10-14'),
        make_tf('해부학적 사강은 기체 교환이 일어나지 않는 전도부위 공기이다.', True, '사강 = 교환 없는 공기', 'Q 10-16'),
        make_mcq('폐활량(vital capacity)에 포함되지 않는 것은?',
                 ['잔기량(residual volume)', '흡기예비량', '조기량(일회호흡량)', '호기예비량'],
                 0, 'VC = TV+IRV+ERV. RV는 VC에 안 들어감.', '목표 10-8'),
        make_tf('흉막강 음압이 유지되어야 폐가 가슴벽에 붙어 팽창할 수 있다.', True, '흉막 음압 → 폐 팽창 유지', '목표 10-6'),
        make_mcq('저산소(낮은 PO₂)가 폐 소동맥에 미치는 국소 반응으로 옳은 것은?',
                 ['혈관수축(저산소폐혈관수축)', '무조건 혈관이완', '심박만 감소', 'Surfactant 즉시 증가'],
                 0, '폐: 저산소 부위 혈관 수축 → 환기 좋은 쪽으로 혈류 배분', '목표 10-15'),
        make_tf('산소해리곡선이 오른쪽으로 이동하면 같은 PO₂에서 Hb 산소포화도가 더 높아진다.', False, '우이동 = 친화도↓ = 같은 PO₂에서 포화↓(조직에 잘 줌)', '목표 10-11'),
        make_mcq('일산화탄소(CO) 중독이 위험한 이유로 가장 가까운 것은?',
                 ['Hb에 O₂보다 훨씬 잘 결합해 산소운반을 방해', 'Surfactant를 녹인다', '횡격막만 마비시킨다', 'CSF를 즉시 산성으로만 만든다'],
                 0, 'CO는 Hb 결합력 ≫ O₂ → 산소운반 차단', 'Q 10-33'),
        make_tf('내호흡은 혈액과 조직 사이 기체 교환(+세포 호흡)을 말한다.', True, '내호흡: 혈↔조직 / 외호흡: 대기–폐–혈 단계들', '목표 10-1'),
        make_mcq('환기가 부족해 동맥 PCO₂가 올라가는 상태를 무엇이라 하는가?',
                 ['저환기(hypercapnia 동반 가능)', '과다환기만', '강제호기량 증가만', '잔기량 감소만'],
                 0, '저환기 → CO₂ 축적. 과다환기는 CO₂ 감소.', 'Q 10-30'),
    ],
}

def dedupe(items):
    seen=set(); out=[]
    for it in items:
        key=(it['type'], it['stem'], it.get('a'))
        if key in seen: continue
        seen.add(key); out.append(it)
    return out

def main():
    blocks = chapter_blocks()
    all_data = {}
    sets = []
    counts = {}
    for ch, meta in CH_META.items():
        mid, label, title = meta
        term_pool = []
        # collect terms for distractors
        for kind, num, d in blocks[ch]:
            for line in d.get('k') or []:
                pair = clean_kw_line(line)
                if pair:
                    term_pool.append(pair[0])
        term_pool = list(dict.fromkeys(term_pool))

        items = []
        used_stems=set()
        # hand-crafted first (high quality)
        items.extend(HAND.get(ch, []))
        for h in HAND.get(ch, []):
            used_stems.add(h['stem'])

        # auto from each block
        for kind, num, d in blocks[ch]:
            items.extend(gen_from_keywords(kind, num, ch, d, term_pool))
            items.extend(gen_from_box(kind, num, ch, d))
            items.extend(gen_from_highlights(kind, num, ch, d, used_stems))

        items = dedupe(items)
        def keep(it):
            if '(해당 없음)' in it['stem'] or '(해당 없음)' in (it.get('o') or []):
                return False
            if '「' in it['stem']:
                m = re.search(r'「([^」]+)」', it['stem'])
                if m and len(m.group(1).strip()) < 8:
                    return False
            if it['type']=='tf' and len(it['stem']) < 12:
                return False
            # drop awkward 은(는) double
            if '은(는) 은' in it['stem'] or '은(는) 는' in it['stem']:
                return False
            return True
        items = [it for it in items if keep(it)]
        hand_n = len(HAND.get(ch, []))
        if len(items) > 55:
            hand = items[:hand_n]
            auto = items[hand_n:]
            # balance: keep MCQs preferentially from auto, then TFs
            auto_mcq = [x for x in auto if x['type']=='mcq']
            auto_tf = [x for x in auto if x['type']=='tf']
            auto_mcq.sort(key=lambda x: len(x['stem']))
            auto_tf.sort(key=lambda x: len(x['stem']))
            # target ~55 with at least ~40% mcq overall
            need = 55 - len(hand)
            hand_mcq = sum(1 for x in hand if x['type']=='mcq')
            want_mcq = max(0, int(55*0.42) - hand_mcq)
            take_mcq = auto_mcq[:want_mcq]
            take_tf = auto_tf[:max(0, need - len(take_mcq))]
            # if still short, fill remaining
            rest = [x for x in auto_mcq+auto_tf if x not in take_mcq and x not in take_tf]
            items = dedupe(hand + take_mcq + take_tf + rest)[:55]
        # number them
        for i, it in enumerate(items, 1):
            it['n'] = i
            # normalize tag
            if not it.get('tag'):
                it.pop('tag', None)
            else:
                pass
        all_data[mid] = {
            'id': mid, 'label': label, 'title': title,
            'items': items
        }
        sets.append({'id': mid, 'label': label, 'title': title})
        counts[label] = {
            'total': len(items),
            'tf': sum(1 for x in items if x['type']=='tf'),
            'mcq': sum(1 for x in items if x['type']=='mcq'),
        }

    # emit JS
    def dumps(obj):
        return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))

    lines = [
        '// 모범답안 → OX·객관식. tools/gen_model.py 로 생성.',
        'window.MODEL_SETS = ' + dumps(sets) + ';',
        'window.MODEL_DATA = window.MODEL_DATA || {};',
    ]
    for mid, data in all_data.items():
        # slim items for JS
        slim_items = []
        for it in data['items']:
            s = {'n': it['n'], 'type': it['type'], 'stem': it['stem'],
                 'explain': it['explain'], 'src': it['src']}
            if it['type'] == 'tf':
                s['a'] = it['a']
            else:
                s['o'] = it['o']; s['a'] = it['a']
            if it.get('tag'):
                s['tag'] = it['tag']
            slim_items.append(s)
        payload = {'id': data['id'], 'label': data['label'], 'title': data['title'], 'items': slim_items}
        lines.append(f'window.MODEL_DATA.{mid} = {dumps(payload)};')

    OUT.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('Wrote', OUT)
    print(json.dumps(counts, ensure_ascii=False, indent=2))
    # sample stems
    for mid, data in all_data.items():
        print('---', mid, 'samples ---')
        for it in data['items'][:3]:
            print(it['type'], it['stem'][:80], '=>', it.get('a'))

if __name__ == '__main__':
    main()
