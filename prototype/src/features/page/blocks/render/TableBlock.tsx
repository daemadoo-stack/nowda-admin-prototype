import type { TableSection } from '../../../../data/pageSchema';
import {
  pickText,
  RenderText,
  SectionShell,
  type BlockRenderProps,
} from './common';

/**
 * 표 (table):
 * - 제목(선택, 비면 제목 줄 없음) · 설명 · 표 · 주석(표 아래 작은 회색 글)
 * - PC: 표 폭 최대 960px 가운데, 머리 행 진한 바탕 + 흰 굵은 글자, 행 사이 1px 줄
 * - 모바일: 표를 상자(overflow-x: auto) 안에서 가로로 밀어 본다(페이지 전체는 가로로 밀리지 않음)
 * - 칸 글자는 줄바꿈 유지 · HTML 이스케이프(서식 없는 글)
 */
export function TableBlock({
  section,
  lang,
  device,
  isPublishLang = true,
}: BlockRenderProps<TableSection>) {
  const title = pickText(section.title, lang, isPublishLang, false);
  const desc = pickText(section.description, lang, isPublishLang, false);
  const note = pickText(section.note, lang, isPublishLang, false);

  return (
    <SectionShell section={section} device={device}>
      {(title || desc) && (
        <div className={`pge-pv-head is-${device} is-center`}>
          {title && (
            <h2 className="pge-pv-section-title">
              <RenderText picked={title} />
            </h2>
          )}
          {desc && (
            <p className="pge-pv-section-desc">
              <RenderText picked={desc} multiline />
            </p>
          )}
        </div>
      )}

      <div className={`pge-pv-table-scroll is-${device}`}>
        <table className="pge-pv-table">
          <thead>
            <tr>
              {section.headers.map((header, idx) => (
                <th key={idx} scope="col">
                  <RenderText
                    picked={pickText(header, lang, isPublishLang, true)}
                    multiline
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {section.rows.map((row) => (
              <tr key={row.id}>
                {section.headers.map((_, idx) => {
                  const cell = row.cells[idx];
                  // 첫 칸만 게시 필수(빈 칸이면 빨간 점선), 나머지 칸은 선택
                  const picked = cell
                    ? pickText(cell, lang, isPublishLang, idx === 0)
                    : null;
                  return (
                    <td key={idx}>
                      <RenderText picked={picked} multiline />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {note && (
        <p className={`pge-pv-table-note is-${device}`}>
          <RenderText picked={note} multiline />
        </p>
      )}
    </SectionShell>
  );
}
