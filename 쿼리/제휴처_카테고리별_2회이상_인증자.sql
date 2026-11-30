/* ============================================================================
   제휴처 카테고리별 2회 이상 인증한 회원 추출
   - 기준 테이블
       VJ_DGT_RGD_ID_VERIFICATE : 인증 이력 (1행 = 인증 1건)
       VJ_DGT_RGD_ID_STORE      : TagID(STORECODE) → 제휴처ID (과거 이력 보정용)
       VJ_DGT_PARTNERS          : 제휴처 → CATEGORY (콤마 구분 복수값, 예: tour,food)
       VJ_DGT_RGD_ID            : 회원 (탈퇴 여부 확인용)
   - 제휴처ID는 인증 시점 스냅샷(VERIFICATE.PARTNERID)을 우선 쓰고,
     값이 없는 과거 이력은 STORECODE로 스토어 테이블에서 찾아 채움
   - 카테고리가 여러 개인 제휴처(tour,food)에서 인증하면 각 카테고리에 1건씩 잡힘
   - 기간을 한정하려면 ① 의 날짜 조건 주석을 풀어서 사용
   ============================================================================ */


/* ----------------------------------------------------------------------------
   [1] 카테고리별 2회 이상 인증 회원 명단
   ---------------------------------------------------------------------------- */
WITH VRF AS (                                   -- ① 인증 이력 + 제휴처ID 확정
    SELECT v.ID                                AS VERIFY_ID
         , v.VJ_DGT_RGD_ID                     AS USER_ID
         , NVL(v.PARTNERID, s.PARTNERID)       AS PARTNERID
         , v.CREATED
      FROM VISITJEJU_NEW2.VJ_DGT_RGD_ID_VERIFICATE v
      LEFT JOIN VISITJEJU_NEW2.VJ_DGT_RGD_ID_STORE s
        ON s.STORECODE = v.STORECODE
     WHERE v.VJ_DGT_RGD_ID IS NOT NULL
    -- AND v.CREATED >= TO_DATE('20260101', 'YYYYMMDD')
    -- AND v.CREATED <  TO_DATE('20270101', 'YYYYMMDD')
)
, PCAT AS (                                     -- ② 제휴처 카테고리 콤마 분리 (최대 10개)
    SELECT p.PARTNERID
         , TRIM(REGEXP_SUBSTR(p.CATEGORY, '[^,]+', 1, n.LV)) AS CATEGORY
      FROM VISITJEJU_NEW2.VJ_DGT_PARTNERS p
      JOIN (SELECT LEVEL AS LV FROM DUAL CONNECT BY LEVEL <= 10) n
        ON n.LV <= REGEXP_COUNT(p.CATEGORY, '[^,]+')
     WHERE p.CATEGORY IS NOT NULL
)
SELECT c.CATEGORY
     , r.USER_ID
     , COUNT(*)                     AS VERIFY_CNT        -- 해당 카테고리 인증 횟수
     , COUNT(DISTINCT r.PARTNERID)  AS PARTNER_CNT       -- 인증한 서로 다른 제휴처 수
     , MIN(r.CREATED)               AS FIRST_VERIFIED
     , MAX(r.CREATED)               AS LAST_VERIFIED
     , CASE WHEN MAX(u.WITHDRAWN_AT) IS NULL THEN 'N' ELSE 'Y' END AS WITHDRAWN_YN
  FROM VRF r
  JOIN PCAT c
    ON c.PARTNERID = r.PARTNERID
  LEFT JOIN VISITJEJU_NEW2.VJ_DGT_RGD_ID u
    ON u.ID = r.USER_ID
-- WHERE u.WITHDRAWN_AT IS NULL                 -- 탈퇴 회원 제외 시
 GROUP BY c.CATEGORY, r.USER_ID
HAVING COUNT(*) >= 2                            -- 같은 제휴처 반복 인증도 포함
-- HAVING COUNT(DISTINCT r.PARTNERID) >= 2      -- 서로 다른 제휴처 2곳 이상만 볼 때
 ORDER BY c.CATEGORY, VERIFY_CNT DESC, r.USER_ID;


/* ----------------------------------------------------------------------------
   [2] 카테고리별 인원 집계 (2회 이상 인증 회원 수)
   ---------------------------------------------------------------------------- */
WITH VRF AS (
    SELECT v.VJ_DGT_RGD_ID                     AS USER_ID
         , NVL(v.PARTNERID, s.PARTNERID)       AS PARTNERID
      FROM VISITJEJU_NEW2.VJ_DGT_RGD_ID_VERIFICATE v
      LEFT JOIN VISITJEJU_NEW2.VJ_DGT_RGD_ID_STORE s
        ON s.STORECODE = v.STORECODE
     WHERE v.VJ_DGT_RGD_ID IS NOT NULL
    -- AND v.CREATED >= TO_DATE('20260101', 'YYYYMMDD')
    -- AND v.CREATED <  TO_DATE('20270101', 'YYYYMMDD')
)
, PCAT AS (
    SELECT p.PARTNERID
         , TRIM(REGEXP_SUBSTR(p.CATEGORY, '[^,]+', 1, n.LV)) AS CATEGORY
      FROM VISITJEJU_NEW2.VJ_DGT_PARTNERS p
      JOIN (SELECT LEVEL AS LV FROM DUAL CONNECT BY LEVEL <= 10) n
        ON n.LV <= REGEXP_COUNT(p.CATEGORY, '[^,]+')
     WHERE p.CATEGORY IS NOT NULL
)
, USER_CAT AS (
    SELECT c.CATEGORY
         , r.USER_ID
         , COUNT(*) AS VERIFY_CNT
      FROM VRF r
      JOIN PCAT c
        ON c.PARTNERID = r.PARTNERID
     GROUP BY c.CATEGORY, r.USER_ID
)
SELECT CATEGORY
     , COUNT(*)                                          AS VERIFIED_USERS      -- 1회 이상 인증 회원
     , SUM(CASE WHEN VERIFY_CNT >= 2 THEN 1 ELSE 0 END)  AS USERS_2PLUS         -- 2회 이상 인증 회원
     , SUM(CASE WHEN VERIFY_CNT >= 2 THEN VERIFY_CNT END) AS VERIFY_CNT_2PLUS   -- 그 회원들의 인증 건수 합
  FROM USER_CAT
 GROUP BY CATEGORY
 ORDER BY USERS_2PLUS DESC;
