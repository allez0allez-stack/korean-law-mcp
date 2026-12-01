# Korean Law MCP - API Reference

> **v4.13.0** | 10개 노출 도구 (내부 100개, 미노출 도구는 execute_tool 또는 직접 호출로 접근)

도구 구조는 [README.md](../README.md) 참조.
상세 파라미터는 각 도구의 Zod 스키마(`src/tools/*.ts`) 참조.

---

## 공통 사항

### ID 형식

| 유형 | 필드명 | 형식 | 예시 |
|------|--------|------|------|
| 법령 | `mst` | 6자리 | `279811` |
| 법령 | `lawId` | 6자리 | `001556` |
| 행정규칙 | `id` | 13자리 | `2100000261222` |
| 자치법규 | `ordinSeq` | 7자리 | `1526175` |
| 판례 | `id` | 6자리 | `609561` |
| 해석례 | `id` | 6자리 | `333393` |

### JO 코드 (조문번호)

6자리 코드 `AAAABB`:
- `AAAA`: 조 번호 (0001~9999)
- `BB`: 의X 번호 (00~99)

```
제5조    → 000500
제38조   → 003800
제10조의2 → 001002
```

**자치법규**도 동일한 `AAAABB` 형식 사용 (API 응답 확인):
- `get_ordinance`의 `jo` 파라미터에 한글(`"제20조"`) 입력 시 자동 변환
- 참고: `buildOrdinanceJO`(AABBCC)는 JO 코드 유틸리티용으로만 존재

### 에러 응답

```json
{
  "content": [{ "type": "text", "text": "[에러코드] 도구명: 에러 메시지\n\n💡 해결 방법: ..." }],
  "isError": true
}
```

### 캐싱

| 유형 | TTL |
|------|-----|
| 검색 결과 | 1시간 |
| 법령 전문 | 24시간 |

### 응답 크기 제한

| 유형 | 제한 |
|------|------|
| 조문 내용 | 5,000자 |
| 판례 전문 | 10,000자 |
| 검색 결과 | 100건 |

---

## 도구 카테고리

### 통합 진입점 (2개, 직노출 — v4.4.0)

| 도구 | 설명 |
|------|------|
| `legal_research` | 다단계 리서치 — `task` 8종(full_research·law_system·action_basis·dispute_prep·amendment_track·ordinance_compare·procedure_detail·document_review)으로 아래 체인 도구 8개를 디스패치 |
| `legal_analysis` | 정밀 분석/검증 — `mode` 4종(verify_citations·cite_check·applicable_law·impact_map)으로 아래 킬러 기능 4개를 디스패치. 비용 옵션 패스스루: `maxCitations`(기본 15), `display`(기본 20), `deepScan`(기본 true), `includeOrdinances`(기본 true), `includeMermaid`(기본 true) — v4.4.1 |

**mode별 필수 파라미터**

| mode | 필수 | 선택 |
|---|---|---|
| `verify_citations` | `text` | `maxCitations` |
| `cite_check` | `caseNumber` (문장 포함 가능 — `"2013다61381 아직 유효해?"`) | `display`, `deepScan` |
| `applicable_law` | `lawName`, `date` | `jo` |
| `impact_map` | `lawName`, `jo` | `includeOrdinances`, `includeMermaid` |

`jo`는 자연어 표기(`"제103조"`, `"제10조의2"`)와 6자리 JO 코드(`"010300"`, `"001002"`)를 모두 수용한다.

### 조례 정비 레이더 (1개, 직노출 — v4.7.0)

| 도구 | 설명 |
|------|------|
| `ordinance_radar` | 조례 제1조(목적)에서 근거 상위법령(법률/시행령/시행규칙)을 추출하고, 각 상위법의 현행 시행일 vs 조례 시행일을 대조해 "상위법이 조례 시행 이후 개정 → 정비 검토 대상"을 자동 플래그. `ordinSeq`(또는 `id`)나 `ordinanceName` 중 하나 필수. 본문 전체가 아닌 목적 조문만 스캔해 별표의 무관 인용(감면대상 정의 등) 과잉경보를 배제. lnkOrd 연계 API는 커버리지가 낮아 미사용 |

### 검색 (12개)

| 도구 | target | 설명 |
|------|--------|------|
| `search_law` | `law`+`eflaw` | 법령명 검색 (약칭 자동 인식, 제명변경·시행예정 개정 자동 병기) |
| `search_law_bulk` | `law`+`eflaw` | 법령명 배열 일괄 조회 — 건당 `법령ID·MST·시행일·시행예정`만 컴팩트 반환. `previous={법령ID:직전MST}` 로 **변경분만** 받는 diff 모드 (준법 등록부 정기 감시용, 최대 40건/호출) |
| `search_admin_rule` | `admrul` | 훈령/예규/고시/공고. `history: true` 면 행정규칙ID별 발령 연혁표(옛 명칭 시절까지, v4.15.0) |
| `search_ordinance` | `ordin` | 조례/규칙 |
| `search_precedents` | `prec` | 판례 |
| `search_interpretations` | `expc` | 법령해석례 |
| `search_all` | - | 통합 검색 (법령+행정규칙+자치법규) |
| `suggest_law_names` | - | 법령명 자동완성 |
| `parse_jo_code` | - | 조문번호 ↔ 코드 변환 |
| `get_law_history` | - | 특정일 법령 변경 목록 |
| `advanced_search` | - | 기간/AND/OR 검색 |
| `get_annexes` | - | 별표/서식 조회 + HWPX/HWP 본문 추출 (아래 파라미터 표 참조) |

#### `get_annexes` 파라미터

| 파라미터 | 필수 | 설명 |
|---|---|---|
| `lawName` | ✓ | 법령명. 표기를 함께 실어도 된다 — `"관세법 별표4"`, `"관세법 별표 1의2"`, `"관세법 별표 제4호"` |
| `annexNo` | | 별표 번호. `"4"` · `"별표4"` · `"제4호"` · `"4의2"` 모두 수용 (가지번호는 6자리 코드 `000402`로 정규화) |
| `bylSeq` | | 법제처 별표번호 6자리 코드 직접 지정 (`"000300"`) |
| `query` | | **번호를 모를 때** 별표명으로 좁히기 (`"운전면허 취소·정지"`, `"과태료"`). 1건으로 좁혀지면 그 별표 본문을 바로 추출한다. 자연어 라우팅에서 번호 없는 별표 질의가 이 값으로 온다 |
| `jo` | | 위임 조문 (`"제38조"`, `"38"`). 별표명의 `(제38조 관련)` 표기와 대조해 좁히고 응답에 위임 관계를 표기 |
| `knd` | | `1`=별표 `2`=서식 `3`=부칙별표 `4`=부칙서식 `5`=전체 |
| `date` | | 기준일(`"2015-06-01"` 등). 그날 시행 중이던 법령 버전의 별표를 조회한다(v4.15.0). 버전은 법령ID 계보로 특정하므로 제명이 바뀐 법령의 옛 버전도 나오고, 분리시행이면 시행일별 별표 파일을 고른다. 시점마다 별표 번호가 달라질 수 있어 `query` 로 별표명을 주는 편이 안전하다. 법령(법률·대통령령·부령)만 지원 |

**별표번호 6자리 코드(AAAABB)** — 번호 4자리 + 가지번호 2자리. JO 코드와 같은 체계다.
`002800`=별표 28, `012800`=별지 제128호, `002003`=별지 제20호의3 (2026-08-17 licbyl 실측).

목록 조회는 업스트림이 한 페이지당 100건에서 자르므로(`display` 상향 불가) `page`로 이어 받는다.
상한 5페이지(500건)이며, 걸리면 응답 맨 앞에 `⚠️ … 500건까지만 수집`을 명시한다.

### 조회 (9개)

| 도구 | 설명 |
|------|------|
| `get_law_text` | 법령 조문 전문. `efYd` 가 그 법령의 시행일이 아니면(오늘·사건일) 그날 시행 중이던 버전으로 보정해 조회하고 첫 줄에 밝힌다 (v4.15.0) |
| `get_admin_rule` | 행정규칙 전문. 부분 조회 `jo`(제N조, 화재안전기술기준식 절 번호 `2.7.3`)·`chapter`·`keyword`·`page`. 연혁 일련번호면 머리말에 연혁본 표시 |
| `get_ordinance` | 자치법규 전문 (`jo`로 특정 조문 조회 가능) |
| `get_precedent_text` | 판례 전문 |
| `get_interpretation_text` | 해석례 전문 |
| `get_batch_articles` | 여러 조문 일괄 조회 (`laws` 배열로 복수 법령 지원) |
| `get_article_with_precedents` | 조문 + 관련 판례 |
| `compare_old_new` | 신구법 대조 |
| `get_three_tier` | 법률→시행령→시행규칙 |

### 분석 (10개)

| 도구 | 설명 |
|------|------|
| `compare_articles` | 두 조문 비교 |
| `get_law_tree` | 법령 계층 구조 |
| `get_article_history` | 조문 개정 연혁 |
| `summarize_precedent` | 판례 요약 |
| `extract_precedent_keywords` | 판례 키워드 추출 |
| `find_similar_precedents` | 유사 판례 검색 |
| `get_law_statistics` | 법령 통계 |
| `parse_article_links` | 조문 내 참조 파싱 |
| `get_external_links` | 외부 링크 생성 |
| `analyze_document` | 문서 유형 분류 + 리스크 탐지 |

### 개정 입안 (1개)

| 도구 | 설명 |
|------|------|
| `amendment_table` | 노출 진입점은 `legal_analysis(mode="amendment_table", lawName, amendments)`. 일부개정안 신·구조문대비표. `amendments[].text`(개정 후 조문 전문)만 주면 현행 조문을 조회해 대조한다 — 바뀐 부분 밑줄, 개정안 칸의 같은 부분 `----`(문장 끝 마침표 유지), 같은 항·호는 `①·② (생  략)`/`(현행과 같음)`(셋 이상 `① ∼ ⑪`), `<신  설>`·`<삭  제>`·`<단서 신설>`·`<후단 신설>`. 현행 원문 직접 입력은 `currentText`(조례·행정규칙·미공포안). 로컬 실행(STDIO·CLI)에서만 `outputPath`로 `.hwpx` 저장(한양신명조 14pt·줄 간격 180%·법제업무편람 서식) |

### 전문 (4개)

| 도구 | 설명 |
|------|------|
| `search_tax_tribunal_decisions` | 조세심판원 재결례 검색 |
| `get_tax_tribunal_decision_text` | 조세심판원 재결례 전문 |
| `search_customs_interpretations` | 관세청 법령해석 검색 |
| `get_customs_interpretation_text` | 관세청 법령해석 전문 |

### 헌재·행심·위원회·감사원 (8개)

| 도구 | 설명 |
|------|------|
| `search_constitutional_decisions` | 헌재 결정례 검색 |
| `get_constitutional_decision_text` | 헌재 결정례 전문 |
| `search_admin_appeals` | 행정심판례 검색 |
| `get_admin_appeal_text` | 행정심판례 전문 |
| `search_ftc_decisions` / `search_nlrc_decisions` / `search_pipc_decisions` | 공정위/노동위/개보위 결정 검색 |
| `get_ftc_decision_text` / `get_nlrc_decision_text` / `get_pipc_decision_text` | 결정 전문 |
| `search_acr_decisions` / `get_acr_decision_text` | 감사원 결정 검색/조회 |

### 지식베이스 (7개)

| 도구 | 설명 |
|------|------|
| `get_legal_term_kb` | 법령용어 지식베이스 검색 |
| `get_legal_term_detail` | 법령용어 상세 정의 |
| `get_daily_term` | 일상용어 검색 |
| `get_daily_to_legal` | 일상용어→법령용어 |
| `get_legal_to_daily` | 법령용어→일상용어 |
| `get_term_articles` | 용어→조문 연계 |
| `get_related_laws` | 관련법령 조회 |

### 기타 (6개)

| 도구 | 설명 |
|------|------|
| `search_ai_law` | AI 지능형 법령검색 (자연어, `lawTypes` 필터) |
| `search_english_law` / `get_english_law_text` | 영문법령 검색/조회 |
| `search_historical_law` / `get_historical_law` | 연혁법령 검색/조회. 검색은 법령ID 계보(`eflaw` `LID`)로 제명이 바뀌기 전 버전까지 시행일별로 모으고 제명 변천을 병기한다. 조회는 `mst` 와 `efYd` 를 함께 넘기면 분리시행 슬라이스를 정확히 집는다 (v4.15.0) |
| `search_legal_terms` | 법령용어 사전 검색 |
| `get_law_system_tree` | 법령체계도 |
| `get_law_abbreviations` | 법령 약칭 목록 조회 |
| `compare_admin_rule_old_new` | 행정규칙 신구대조 |

### 법령-자치법규 연계 (5개)

| 도구 | 설명 |
|------|------|
| `get_linked_ordinances` | 법령에 연계된 자치법규 검색 |
| `get_linked_ordinance_articles` | 연계 자치법규 조문 조회 |
| `get_delegated_laws` | 위임 법령 조회 |
| `get_linked_laws_from_ordinance` | 자치법규에서 상위법령 조회 |
| `continue_delegation_trace` | 다단계 위임 추적의 `[FOLLOWUP_BATCH]` JSON을 `execute_tool`의 params로 전달. 시작 현행 ID·MST·시행일·조문 및 공식 연결을 새로 확인하고 선택한 직접 연결 최대 5개 원문 검증. 전체 그래프·효력 확정 아님. |

### 조약 (2개)

| 도구 | 설명 |
|------|------|
| `search_treaties` | 조약 검색 |
| `get_treaty_text` | 조약 전문 조회 |

### 학칙·공단·공공기관 (6개)

| 도구 | 설명 |
|------|------|
| `search_school_rules` / `get_school_rule_text` | 학칙 검색/조회 |
| `search_public_corp_rules` / `get_public_corp_rule_text` | 공단 규정 검색/조회 |
| `search_public_institution_rules` / `get_public_institution_rule_text` | 공공기관 규정 검색/조회 |

### 특별행정심판 (4개)

| 도구 | 설명 |
|------|------|
| `search_acr_special_appeals` | 감사원 특별행정심판 검색 |
| `get_acr_special_appeal_text` | 감사원 특별행정심판 전문 |
| `search_appeal_review_decisions` | 소청심사 검색 |
| `get_appeal_review_decision_text` | 소청심사 전문 |

### 킬러 기능 (4개 — v4.4.0부터 `legal_analysis`의 mode로 노출, 직접 호출도 가능)

| 도구 | 설명 |
|------|------|
| `verify_citations` | LLM 환각 방지 — 텍스트 내 조문 인용 추출 + 법제처 DB 실존 교차검증 (v3.5). 표기 내성: `「법령명」`·가운뎃점(`·ㆍ‧•・`)·`같은 법`/`동법` 조응 해소 (v4.9.0). 법령명을 특정할 수 없으면 검색하지 않고 `⚠ 법령명 불명확` — 검색 0건을 `✗ NOT_FOUND`로 낙인하지 않는다 |
| `impact_map` | 조문 영향 그래프 — 인용 판례·헌재·해석·행심·자치법규 역방향 탐색 + mermaid (v4.0) |
| `cite_check` | 판례 생사 확인 — 사건번호로 후속 인용 역추적(본문검색) + 전합 변경·폐기 문구 감지, 별칭 추적 포함 (v4.3) |
| `applicable_law` | 행위시법 판단 — 기준일 시행 버전 특정 + 시점 조문 + 현행 비교 + 부칙 적용례·경과조치 발췌 (v4.3). v4.15.0: 법령ID 계보로 옛 법령명 시절 버전까지 특정하고, 사이에 전부개정이 끼면 조번호 비교를 생략·경고한다. 법령이 아닌 이름은 행정규칙 발령 연혁(행정규칙ID 계보, 예: 화재안전기준 NFSC→NFPC)으로 판단한다 |

### 체인 도구 (8개 — v4.4.0부터 `legal_research`의 task로 노출, 직접 호출도 가능)

여러 도구를 자동 조합하여 복합 리서치를 한 번에 수행.

| 도구 | 설명 |
|------|------|
| `chain_law_system` | 법체계 파악 (법령검색→3단비교→조문 일괄) |
| `chain_action_basis` | 처분/허가 근거 확인 (법체계→해석례→판례→행심) |
| `chain_dispute_prep` | 불복/쟁송 대비 (판례+행심+전문결정례 병렬) |
| `chain_amendment_track` | 개정 추적 (신구대조+조문이력) |
| `chain_ordinance_compare` | 조례 비교 연구 (상위법→전국 조례 검색) |
| `chain_full_research` | 종합 리서치 (AI검색→법령→판례→해석) |
| `chain_procedure_detail` | 절차/비용/서식 (법체계→별표→시행규칙별표) |
| `chain_document_review` | 문서 리뷰 (문서분석→관련법령→판례) |

---

### 메타 도구 (2개, 직노출)

| 도구 | 설명 |
|------|------|
| `discover_tools` | 의도/카테고리 자연어로 도구 찾기 |
| `execute_tool` | 미노출 도구 프록시 실행 (`tool_name` + `params`) |

**`discover_tools` 응답 형식**

```
"<intent>" 관련 도구:

[카테고리]
  - tool_name: 설명
  - ...

(연관도 낮은 N개 카테고리 생략 — intent를 좁히면 나머지가 보입니다.)

<말미 안내>
```

- 별칭이 직접 겨냥하는 의도 카테고리는 **1-hop 진입점**(`legal_research`/`legal_analysis`)을 앞세운다.
  예: `"판례 유효성"` → `[판례생사] legal_analysis, cite_check`
- 노출 도구는 설명 대신 `노출 도구 — 직접 호출` 포인터로 실린다 (같은 description을 반복해 싣지 않음).
- 말미 안내는 결과에 따라 갈린다 — 노출 도구가 섞이면
  `"<노출도구>는 그대로 호출하세요. 나머지는 execute_tool 경유입니다."`,
  전부 미노출이면 `"execute_tool로 실행하세요."`
- 무매칭이면 전체 카테고리 목록 대신 카테고리 수 + 대표 카테고리만 돌려준다.

---

## 워크플로우 예시

### 법령 조회

```
1. search_law(query="근로기준법")
   → mst: 276787 획득

2. get_law_text(mst="276787", jo="제74조")
   → 조문 내용 조회
```

### 조문 비교

```
1. search_law(query="근로기준법") → mst1
2. search_law(query="파견법") → mst2
3. compare_articles(law1={mst: mst1, jo:"74조"}, law2={mst: mst2, jo:"18조"})
```

### 신·구조문대비표 (amendment_table)

```
legal_analysis(mode="amendment_table",
  lawName: "건축법",
  amendments: [{ text: "제22조(건축물의 사용승인) ① 건축주가 … 공사완료도서 등 국토교통부령으로 정하는 서류를 …\n② …" }],
  outputPath: "~/Desktop/건축법-대비표.hwpx"   // 로컬 실행에서만
)
```

- 개정안은 조문 전체를 적는다(한 줄에 한 단위). 바뀌지 않는 항·호는 대비표처럼 `② ∼ ⑤ (현행과 같음)`·`1.·2. (현행과 같음)`, 조 본문은 `제2조(정의) (현행과 같음)`으로 줄여 써도 현행에서 채운다. 아무것도 안 적은 현행 항·호는 `<삭  제>`로 적고 "확인할 점"에 알린다. 지우는 항은 `③ 삭제`, 조 전체 삭제는 `제5조 삭제`
- 번호는 현행 기준으로 짝짓는다(법제처 신구법비교와 같이): 가운데 항을 끼우면 밀린 항은 바뀐 항, 끝 번호가 `<신  설>`

### AI 검색 → 상세 조회

```
1. search_ai_law(query="음주운전 처벌")
   → 도로교통법 제148조의2 발견

2. get_law_text(lawId="도로교통법", jo="제148조의2")
```

### 별표 본문 추출

```
1. get_annexes(lawName="여권법 시행령")
   → 별표 목록 + bylSeq 획득

2. get_annexes(lawName="여권법 시행령", bylSeq="000000")
   → HWP 파일 다운로드 → 표 Markdown 변환
```

### 통합 리서치 (legal_research)

```
1. legal_research(query="음주운전 처벌")
   → AI검색 → 법령조문 → 판례 → 해석례 자동 수행 (task 기본값 full_research)

2. legal_research(query="관세법", task="law_system")
   → 법률·시행령·시행규칙 3단 + 위임구조

3. legal_analysis(mode="cite_check", caseNumber="2013다61381")
   → 판례 생사 확인
```

---

## 관련 문서

- [README.md](../README.md) - 시작 가이드
- [ARCHITECTURE.md](ARCHITECTURE.md) - 시스템 아키텍처
- [DEVELOPMENT.md](DEVELOPMENT.md) - 개발자 가이드

### 금투협 고정 개정본 기본기간 산정 (`kofia_sanction_base`)

`execute_tool`로 호출: `{"tool_name":"kofia_sanction_base","params":{"version":"20261112","violation":"ipo_nonpayment","violation_amount_krw":150000000}}`.
사용자가 제공한 2026-11-12 개정 별표 1·1-2 기준의 기본기간 계산만 지원한다. 결과의 원문 파일 SHA-256, 금액 정의 및 상한 전후 값은 검토용이다. 잔액 단위 절사/올림은 가정별로 병기한다. 행위시 적용, 현행성, 가중·감면, 최종 제재기간 및 제재금은 확정하지 않는다. `discover_tools(intent="불성실 수요예측")`로 검색할 수 있다. 제재기간이 재량인 유형과 무보증사채 규정은 지원하지 않는다.

### 금투협 별표 1·1-2 가중·감면 및 산정 시나리오 (`kofia_sanction_scenario`)

고정 버전 `20261112`의 사용자 제공 별표 1에 대한 검토용 산술. `execute_tool`로 호출한다. IPO 8개 금액 기준 유형 및 무보증사채(미청약·미납입/제17조의2제1항제3호·제9호)를 지원한다. 사전청약은 별표 1-2의 별도 기준으로, 통합 도구에서 금액 기준 및 재량 상한을 구분한다.

```json
{"tool_name":"kofia_sanction_scenario","params":{"version":"20261112","market":"ipo","violation":"ipo_nonpayment","violation_amount_krw":240000000,"economic_benefit_krw":5000000,"designation_count_including_current":1,"apply_repeat_aggravation":false,"listing_day_lockup":false,"apply_listing_day_aggravation":false,"general_mitigation_bps":7500,"assume_general_mitigation_approval":true}}
```

가중과 감면의 채택 여부 및 감면율은 입력 가정이며 위원회 의결을 대체하지 않는다. 확약준수율 감면은 일별 잔고와 금액 대사, 재매수 또는 80% 기준 및 위원회 승인 가정을 요구하며 준수율 전액 적용 시나리오를 반환한다. 두 가중의 합산/순차, 경합시 기본상한 및 가중상한 시점, 잔여 가산 단위에 관해 가정별 결과를 반환한다. 감경 후 월 미만은 반올림한다. 경제적 이익 금액은 별도 산정·검증한 입력값이며 감면 제외는 500만원 단위, 제재금은 3개월 이하 양의 제한기간 시나리오만 표시(100만원 미만 절사 해석 병기). 무보증사채는 최근 1년 미지정·경미성 가정 및 50% 감경 상한을 적용하고 납부 기준만 반환한다. 경제적 이익 산정과 복수 사건 선정은 별도 market으로 검토용 산술을 지원하며, 실제 제재금 전환 여부, 행위시 적용례·현행성은 미확정이다.

`kofia_sanction_scenario` 추가 market: `cornerstone` (금액 기준 두 유형), `cornerstone_discretionary` (비밀유지·허위정보·공정성 저해, 12개월 이내 상한만), `lockup_benefit` (처분·재매수 lot 및 기준종가 입력, 정확 유리수 손익). 별표 1 가중·감면은 사전청약에 자동 적용하지 않음.

### 금감원 기업공시서식 스냅샷 (`fss_disclosure_form`)

`execute_tool`로 `mode=form, version=20260930, instrument=CB|BW|EB`를 지정합니다. `keyword`는 공백 무시 문자열 검색, `start_line`은 결과 목록 1부터 시작하는 페이지 오프셋이며 `nextStartLine`으로 계속 조회합니다. `mode=amendment_scope, version=20261113`은 제공 개정본문의 IPO 개정 범위를 반환합니다. 고정 제공본의 파싱 결과이며 원본 바이너리·최신성·행위시 적용을 확정하지 않습니다.

`mode=regulatory_basis, instrument=CB|BW|EB, topic=filing|attachments|issuance|pricing|refixing_down|refixing_up|option_disclosure|option_attachments`는 조회시점 공식 법령·고시 조문을 별도 반환합니다. 법 제161조와 시행령 제171조는 공통 근거, BW는 준용 근거를 함께 조회하고 EB에 CB/BW 특례를 임의 적용하지 않습니다. 공식 행정규칙의 정식 명칭·소관·시행일·조문 제목을 확인하며 누락은 PARTIAL 또는 NOT_VERIFIED. 서식 최신성 및 발행 당시 적용례는 미확정입니다.

`mode=filing_review, version=20260930, instrument=CB|BW|EB`는 DART MCP에서 가져온 단일 메자닌 주요 발행조건 표의 `rcept_no`, `source_file`, `table_index`, `rows`(셀 value/dart_code/unit/unit_value), 선택적 `source_sha256`를 받아 코드와 행 제목을 대조합니다. 누락, 대시, 중복 및 라벨 불일치를 구별하며 전환주식수, 70% 가격 기준, 사모 전환일 및 옵션 문구를 검토합니다. DART 직접 수집·원본 해시 검증·정정 최신성·법적 적합성 판단을 수행하지 않습니다. BW는 분리 여부·신주대금 납입방법을 추가 확인하고, EB는 교환대상과 교환주식수 대사를 수행하되 CB/BW의 70%·1년 기준을 적용하지 않습니다. 한글 날짜 및 날짜 표시값과 unit_value 불일치를 처리합니다.

`mode=term_review, instrument=CB|BW|EB, scenario={kind:holder_call|initial_price|market_refixing|corporate_action,...}`는 20261113 금융위 고시 제5-21~24조 기반 산술 검토입니다. 개인별 매수선택권 비율, 제5-22조제1항 표준 발행가액, 시가 조정 하한/상한 및 자본변동 비례 참조가격을 검토합니다. VWAP는 소수 8자리 이하 문자열로 입력하며 정수 유리수로 계산합니다. EB는 매핑하지 않고, 실제 발행일 법령·주가·보유비율·특별결의·예외는 검증하지 않습니다. 발행사 조기상환권과 제3자 매수선택권을 구분합니다.

`fss_disclosure_form`의 `market_review`는 제공 일별 KRX 행과 명시적 거래일 목록, 기준기간, 발행방식 및 가격을 받아 정확 유리수 VWAP를 계산합니다. 거래일 목록 누락·중복·종목 불일치를 차단하며 거래일 달력·법적 기준일·권리변동·데이터 출처/이용권한은 별도 확인합니다. `filing_compare`는 동일 증권종류·회차의 두 제공 주요 표에서 태그/라벨 검토 결과와 원문 값·위치를 비교합니다. 정정계보, 회사 동일성 및 최신성은 확정하지 않습니다.

`fss_disclosure_form`의 `historical_basis`는 사건 종류·일자에 따른 금융위 고시 계보(36044)의 시행 버전과 조문을 조회하고 해당 버전 및 선택한 이후 시행본의 부칙 근거를 제공하며, 법률·시행령은 기존 행위시법 분석에 위임합니다. 적용례 해석은 확정하지 않습니다. `filing_lineage`는 제공 DART 목록·정정대상 서류명·최초제출일 원문·회차를 대조하여 계보 후보와 제외·미확인 사항을 구분합니다. 동일일 복수 원공시나 미확인 정정이 있으면 최신 후보를 보류합니다. 원문 인증·목록 완전성·최신성은 검증하지 않습니다.

`option_review`는 CB/BW/EB의 지정 옵션 원문 셀 또는 동일 정정표의 전후 셀을 받아 명시 제목, 날짜, 통지·주기 문구 및 매도청구권 배분 후보를 원문 오프셋과 함께 반환합니다. 배분 비교는 명시적 allocation 범위에서만 수행하며, 미발견을 권리 부존재로 판단하지 않습니다. 계약 전문·지분·분모·법적 효력·출처 진위는 별도 검증 대상입니다.

`integrated_review`는 기존 `filing_review`, `filing_lineage`, 선택적 `option_review` 입력을 중첩하고, `issue_date`, `issue_date_source`, `ownership`(회사코드·회차·기준일·발행주식수·출처·개인별 보유주식수/역할/출처), `allocation_basis`를 받습니다. 접수번호·파일·해시·회차 및 제공 목록의 최신 후보를 대조하고 불일치 시 산술 검토를 보류합니다. 전체 잠재 주식수 기준 명시적 배분이라는 입력 가정에서만 개인별 보유비율과 정확 정수 산술로 비교합니다. 발행일, 실소유, 계약 범위, 정정 목록 완전성 및 법적 적용은 인증하지 않습니다. EB의 CB/BW 규칙 자동 준용을 금지합니다.

공시 검토 호출 안전장치: `fss_disclosure_form` 직접/execute_tool/CLI 경로에서 표 셀 24,000자, 정정 머리말 12,000자, 총 입력 텍스트 400,000자 제한을 적용합니다. MCP 출력 한도 초과 시 잘린 JSON 대신 `RESPONSE_LIMIT_EXCEEDED` 오류를 반환합니다. 통합 검토에서 공시상 납입일 미확보·날짜 코드 충돌·실제 발행일과의 불일치는 추가 검토 사유로 반환합니다.

공시 검토는 접수번호 앞 8자리의 실제 날짜를 검증합니다. 복수 증권종류가 섞인 종류 셀은 거부하며, 동일 셀의 dart_code와 unit이 서로 다른 경우 TAG_CONFLICT로 처리하여 해당 값을 산술 검토에 사용하지 않습니다.
