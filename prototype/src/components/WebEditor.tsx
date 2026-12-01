import { CloseOutlined } from '@ant-design/icons';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import { CharacterCount } from '@tiptap/extensions';
import { DOMParser as PMDOMParser } from '@tiptap/pm/model';
import { type Editor, EditorContent, getHTMLFromFragment, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Button, Input, type InputRef, Modal } from 'antd';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getMessageApi } from '../app/unsaved';
import { fmtNumber } from '../lib/format';
import {
  buildImageAcceptAttr,
  IMAGE_FORMATS,
  imageFormatMsg,
  isAllowedImageFile,
} from '../lib/imageFormats';
import { isHttpUrl, LINK_FORMAT_MSG, requiredMsg } from '../lib/messages';

export type WebEditorProps = {
  value: string;
  onChange: (html: string) => void;
  minHeight?: number;
  disabled?: boolean;
  status?: 'error';
};

const MAX_INLINE_IMAGE_BYTES = 2 * 1024 * 1024; // 2MB
const UNSAFE_HTML_SELECTOR =
  'script, style, iframe, object, embed, link, meta, base, noscript';

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function stripTagsLength(html: string): number {
  return html.replace(/<[^>]*>/g, '').length;
}

/**
 * 에디터 본문 이미지 src 허용 여부 (CR-19 외부 호출 차단)
 * - `data:image/` 인라인 이미지 또는 `/dummy/` 로컬 더미 이미지만 허용
 */
function isAllowedEditorImageSrc(src: string | null | undefined): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/dummy/') && !trimmed.includes('..')) {
    return true;
  }
  return /^data:image\//i.test(trimmed);
}

/**
 * 비활성(inert) DOMParser로 위험 태그와 외부 이미지를 제거
 * - DOMParser 문서는 이미지를 외부로 요청하거나 스크립트를 실행하지 않는다.
 */
function filterUnsafeHtmlDom(rawHtml: string): {
  body: HTMLElement;
  removedExternalImage: boolean;
} {
  const parser = new window.DOMParser();
  const doc = parser.parseFromString(rawHtml || '', 'text/html');
  let removedExternalImage = false;

  doc.body.querySelectorAll(UNSAFE_HTML_SELECTOR).forEach((el) => el.remove());

  doc.body.querySelectorAll('img').forEach((img) => {
    const src = (img.getAttribute('src') ?? '').trim();
    if (!isAllowedEditorImageSrc(src)) {
      img.remove();
      if (src) {
        removedExternalImage = true;
      }
    }
  });

  doc.body.querySelectorAll('a[href]').forEach((anchor) => {
    const href = (anchor.getAttribute('href') ?? '').trim();
    if (
      href &&
      !/^https?:\/\//i.test(href) &&
      !/^mailto:/i.test(href) &&
      !/^tel:/i.test(href)
    ) {
      anchor.removeAttribute('href');
    }
  });

  return { body: doc.body, removedExternalImage };
}

/**
 * TipTap 스키마를 기준으로 HTML을 정리해 안전한 HTML 문자열과 글자 수를 반환
 * - 라이브 에디터 상태나 실행 취소 이력을 변경하지 않는다.
 */
function sanitizeHtmlForEditor(
  rawHtml: string,
  editor: Editor
): { html: string; textLength: number; removedExternalImage: boolean } {
  const { body, removedExternalImage } = filterUnsafeHtmlDom(rawHtml);
  const pmDoc = PMDOMParser.fromSchema(editor.schema).parse(body);
  const html = getHTMLFromFragment(pmDoc.content, editor.schema);
  return {
    html,
    textLength: pmDoc.textBetween(0, pmDoc.content.size, undefined, ' ').length,
    removedExternalImage,
  };
}

const SafeImage = Image.extend({
  parseHTML() {
    return [
      {
        tag: 'img[src]',
        getAttrs: (dom) => {
          if (!(dom instanceof HTMLElement)) return false;
          const src = (dom.getAttribute('src') ?? '').trim();
          if (!isAllowedEditorImageSrc(src)) return false;
          return {};
        },
      },
    ];
  },
  addInputRules() {
    return [];
  },
});

/**
 * TipTap 기반 공통 웹 에디터 (기획서 3.1절 D-03, 4.6절, 4.7절)
 * - 도구: 굵게·기울임·밑줄·취소선·제목2·제목3·글머리 목록·번호 목록·인용·링크·이미지(2MB data URL)
 *         ·표 삽입(3×3)·행 추가·행 삭제·열 추가·열 삭제·표 삭제·되돌리기·다시 실행·HTML 보기
 * - 아래 '글자 수 n' 표시
 * - disabled면 편집 불가 및 도구 모음 숨김
 */
export function WebEditor({
  value,
  onChange,
  minHeight = 160,
  disabled = false,
  status,
}: WebEditorProps) {
  const linkInputId = useId();
  const [initialContent] = useState(() =>
    value ? filterUnsafeHtmlDom(value).body.innerHTML : ''
  );
  const [htmlMode, setHtmlMode] = useState(false);
  const [rawHtml, setRawHtml] = useState(value || '');
  const [inlineError, setInlineError] = useState<string | null>(null);

  // 링크 입력 모달 상태
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [editingExistingLink, setEditingExistingLink] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const linkInputRef = useRef<InputRef | null>(null);
  const savedSelectionRef = useRef<{ from: number; to: number } | null>(null);
  const htmlDirtyRef = useRef(false);
  const lastEmittedRef = useRef<string>(value || '');
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: {
          openOnClick: false,
          autolink: false,
          HTMLAttributes: {
            rel: 'noopener noreferrer',
          },
        },
      }),
      SafeImage.configure({
        allowBase64: true,
      }),
      TableKit.configure({
        table: {
          resizable: false,
        },
      }),
      CharacterCount,
    ],
    content: initialContent,
    editable: !disabled,
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      lastEmittedRef.current = html;
      onChangeRef.current(html);
    },
  });

  // disabled·링크 팝업 상태 동기화 (emitUpdate=false로 불필요한 onChange 방지)
  useEffect(() => {
    if (!editor) return;
    const shouldBeEditable = !disabled && !linkModalOpen;
    if (editor.isEditable !== shouldBeEditable) {
      editor.setEditable(shouldBeEditable, false);
    }
  }, [editor, disabled, linkModalOpen]);

  // disabled가 켜지면 열려 있는 링크 팝업을 닫는다
  useEffect(() => {
    if (!disabled || !linkModalOpen) return;
    setLinkModalOpen(false);
    savedSelectionRef.current = null;
  }, [disabled, linkModalOpen]);

  // disabled가 켜지면 HTML 보기를 끄고 편집 중이던 내용을 반영
  useEffect(() => {
    if (!disabled || !htmlMode) return;
    if (editor && htmlDirtyRef.current) {
      const { html: synced } = sanitizeHtmlForEditor(rawHtml, editor);
      if (synced !== editor.getHTML()) {
        editor.commands.setContent(synced, { emitUpdate: false });
      }
    }
    htmlDirtyRef.current = false;
    setHtmlMode(false);
  }, [disabled, htmlMode, editor, rawHtml]);

  // 외부 value 변경 동기화 (번역·복사·초기화 등)
  useEffect(() => {
    const normalized = value || '';
    if (htmlMode) {
      if (normalized !== lastEmittedRef.current) {
        lastEmittedRef.current = normalized;
        setRawHtml(normalized);
        htmlDirtyRef.current = false;
        if (editor) {
          const safe = normalized ? filterUnsafeHtmlDom(normalized).body.innerHTML : '';
          if (safe !== editor.getHTML()) {
            editor.commands.setContent(safe, { emitUpdate: false });
          }
        }
      }
      return;
    }
    if (!editor) return;
    if (normalized !== lastEmittedRef.current && normalized !== editor.getHTML()) {
      lastEmittedRef.current = normalized;
      const safe = normalized ? filterUnsafeHtmlDom(normalized).body.innerHTML : '';
      editor.commands.setContent(safe, { emitUpdate: false });
    }
  }, [value, editor, htmlMode]);

  // 링크 입력 모달이 열리면 커밋 직후(useLayoutEffect·useEffect) 즉시 '링크 URL' 입력란에 초점 이동
  useLayoutEffect(() => {
    if (!linkModalOpen) return;
    if (linkInputRef.current && document.activeElement !== linkInputRef.current.input) {
      linkInputRef.current.focus();
    }
  }, [linkModalOpen]);

  useEffect(() => {
    if (!linkModalOpen) return;
    const focusInput = () => {
      const input = linkInputRef.current?.input;
      if (input && input.isConnected && document.activeElement !== input) {
        linkInputRef.current?.focus();
      }
    };
    focusInput();
    queueMicrotask(focusInput);
    const rafId = window.requestAnimationFrame(focusInput);
    return () => window.cancelAnimationFrame(rafId);
  }, [linkModalOpen]);

  const handleLinkInputRef = (node: InputRef | null) => {
    linkInputRef.current = node;
    if (node && linkModalOpen && document.activeElement !== node.input) {
      node.focus();
    }
  };

  const handleToggleHtmlMode = () => {
    if (!editor || disabled) return;
    setInlineError(null);
    if (!htmlMode) {
      const currentEditorHtml = editor.getHTML();
      const initialRaw = !value && currentEditorHtml === '<p></p>' ? '' : currentEditorHtml;
      setRawHtml(initialRaw);
      htmlDirtyRef.current = false;
      setHtmlMode(true);
    } else {
      const { html: synced, removedExternalImage } = sanitizeHtmlForEditor(rawHtml, editor);
      if (removedExternalImage) {
        const msg = '외부 이미지는 넣을 수 없습니다.';
        setInlineError(msg);
        getMessageApi().warning(msg);
      }

      const wasDirty = htmlDirtyRef.current;
      htmlDirtyRef.current = false;

      if (wasDirty) {
        if (synced !== editor.getHTML()) {
          editor.commands.setContent(synced, { emitUpdate: false });
        }
        const isUnchangedEmpty = !value && synced === '<p></p>';
        if (!isUnchangedEmpty && synced !== value) {
          lastEmittedRef.current = synced;
          onChangeRef.current(synced);
        }
      }
      setHtmlMode(false);
    }
  };

  const handleRawHtmlChange = (next: string) => {
    setRawHtml(next);
    htmlDirtyRef.current = true;
    if (!editor) return;
    const { html: sanitized } = sanitizeHtmlForEditor(next, editor);
    const isUnchangedEmpty = !value && sanitized === '<p></p>';
    if (!isUnchangedEmpty && sanitized !== value) {
      lastEmittedRef.current = sanitized;
      onChangeRef.current(sanitized);
    }
  };

  const closeLinkModal = () => {
    if (editor && !editor.isDestroyed) {
      const shouldBeEditable = !disabled;
      if (editor.isEditable !== shouldBeEditable) {
        editor.setEditable(shouldBeEditable, false);
      }
    }
    setLinkModalOpen(false);
    savedSelectionRef.current = null;
  };

  const getClampedSavedSelection = () => {
    if (!editor || !savedSelectionRef.current) return null;
    const maxPos = editor.state.doc.content.size;
    const from = Math.max(0, Math.min(savedSelectionRef.current.from, maxPos));
    const to = Math.max(from, Math.min(savedSelectionRef.current.to, maxPos));
    return { from, to };
  };

  const openLinkModal = () => {
    if (!editor || editor.isDestroyed || disabled || htmlMode) return;
    const { from, to } = editor.state.selection;
    savedSelectionRef.current = { from, to };
    const prevHref = String(editor.getAttributes('link').href ?? '');
    setLinkUrl(prevHref);
    setEditingExistingLink(Boolean(prevHref));
    setLinkError(null);
    (editor.view.dom as HTMLElement).blur();
    editor.setEditable(false, false);
    setLinkModalOpen(true);
  };

  const handleApplyLink = () => {
    if (!editor) return;
    const trimmed = linkUrl.trim();
    const saved = getClampedSavedSelection();

    if (!trimmed) {
      if (editingExistingLink) {
        if (!disabled && !editor.isEditable) {
          editor.setEditable(true, false);
        }
        const chain = editor.chain().focus();
        if (saved) chain.setTextSelection(saved);
        chain.extendMarkRange('link').unsetLink().run();
        closeLinkModal();
        return;
      }
      setLinkError(requiredMsg('링크 URL', 'input'));
      linkInputRef.current?.focus();
      return;
    }
    if (!isHttpUrl(trimmed)) {
      setLinkError(LINK_FORMAT_MSG);
      linkInputRef.current?.focus();
      return;
    }

    if (!disabled && !editor.isEditable) {
      editor.setEditable(true, false);
    }

    const isEmptySelection = saved ? saved.from === saved.to : editor.state.selection.empty;
    if (isEmptySelection && !editingExistingLink) {
      const safe = escapeHtmlAttr(trimmed);
      const chain = editor.chain().focus();
      if (saved) chain.setTextSelection(saved);
      chain.insertContent(`<a href="${safe}">${safe}</a>`).run();
    } else {
      const chain = editor.chain().focus();
      if (saved) chain.setTextSelection(saved);
      chain.extendMarkRange('link').setLink({ href: trimmed }).run();
    }
    closeLinkModal();
  };

  const handleRemoveLink = () => {
    if (!editor) return;
    const saved = getClampedSavedSelection();
    if (!disabled && !editor.isEditable) {
      editor.setEditable(true, false);
    }
    const chain = editor.chain().focus();
    if (saved) chain.setTextSelection(saved);
    chain.extendMarkRange('link').unsetLink().run();
    closeLinkModal();
  };

  const handleTriggerImage = () => {
    if (!editor || disabled || htmlMode) return;
    setInlineError(null);
    fileInputRef.current?.click();
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editor) return;

    if (!isAllowedImageFile(file, IMAGE_FORMATS)) {
      const msg = imageFormatMsg(IMAGE_FORMATS, '삽입할');
      setInlineError(msg);
      getMessageApi().error(msg);
      return;
    }

    if (file.size > MAX_INLINE_IMAGE_BYTES) {
      const msg = '2MB 이하 이미지만 삽입할 수 있습니다.';
      setInlineError(msg);
      getMessageApi().error(msg);
      return;
    }

    setInlineError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        editor.chain().focus().setImage({ src: reader.result, alt: file.name }).run();
      }
    };
    reader.readAsDataURL(file);
  };

  const inTable = Boolean(editor?.isActive('table'));
  const htmlModeCharCount = useMemo(() => {
    if (!htmlMode) return 0;
    if (editor) {
      return sanitizeHtmlForEditor(rawHtml, editor).textLength;
    }
    return stripTagsLength(rawHtml);
  }, [htmlMode, rawHtml, editor]);

  const charCount = htmlMode
    ? htmlModeCharCount
    : (editor?.storage.characterCount?.characters() ?? 0);

  const preventBlur = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  return (
    <div
      className={`web-editor${disabled ? ' is-disabled' : ''}${status === 'error' ? ' is-error' : ''}`}
    >
      {!disabled && (
        <div className="web-editor-toolbar" role="toolbar" aria-label="웹 에디터 도구 모음">
          <Button
            size="small"
            className="web-editor-tool-btn"
            type={editor?.isActive('bold') ? 'primary' : 'default'}
            disabled={htmlMode || !editor}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().toggleBold().run()}
          >
            굵게
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            type={editor?.isActive('italic') ? 'primary' : 'default'}
            disabled={htmlMode || !editor}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
          >
            기울임
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            type={editor?.isActive('underline') ? 'primary' : 'default'}
            disabled={htmlMode || !editor}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
          >
            밑줄
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            type={editor?.isActive('strike') ? 'primary' : 'default'}
            disabled={htmlMode || !editor}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().toggleStrike().run()}
          >
            취소선
          </Button>

          <span className="web-editor-sep" aria-hidden="true" />

          <Button
            size="small"
            className="web-editor-tool-btn"
            type={editor?.isActive('heading', { level: 2 }) ? 'primary' : 'default'}
            disabled={htmlMode || !editor}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            제목2
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            type={editor?.isActive('heading', { level: 3 }) ? 'primary' : 'default'}
            disabled={htmlMode || !editor}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
          >
            제목3
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            type={editor?.isActive('bulletList') ? 'primary' : 'default'}
            disabled={htmlMode || !editor}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
          >
            글머리 목록
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            type={editor?.isActive('orderedList') ? 'primary' : 'default'}
            disabled={htmlMode || !editor}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          >
            번호 목록
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            type={editor?.isActive('blockquote') ? 'primary' : 'default'}
            disabled={htmlMode || !editor}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          >
            인용
          </Button>

          <span className="web-editor-sep" aria-hidden="true" />

          <Button
            size="small"
            className="web-editor-tool-btn"
            type={editor?.isActive('link') ? 'primary' : 'default'}
            disabled={htmlMode || !editor}
            onMouseDown={preventBlur}
            onClick={openLinkModal}
          >
            링크
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            disabled={htmlMode || !editor}
            onMouseDown={preventBlur}
            onClick={handleTriggerImage}
          >
            이미지
          </Button>

          <span className="web-editor-sep" aria-hidden="true" />

          <Button
            size="small"
            className="web-editor-tool-btn"
            disabled={htmlMode || !editor}
            onMouseDown={preventBlur}
            onClick={() =>
              editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
          >
            표 삽입
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            disabled={htmlMode || !editor || !inTable}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().addRowAfter().run()}
          >
            행 추가
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            disabled={htmlMode || !editor || !inTable}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().deleteRow().run()}
          >
            행 삭제
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            disabled={htmlMode || !editor || !inTable}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().addColumnAfter().run()}
          >
            열 추가
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            disabled={htmlMode || !editor || !inTable}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().deleteColumn().run()}
          >
            열 삭제
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            disabled={htmlMode || !editor || !inTable}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().deleteTable().run()}
          >
            표 삭제
          </Button>

          <span className="web-editor-sep" aria-hidden="true" />

          <Button
            size="small"
            className="web-editor-tool-btn"
            disabled={htmlMode || !editor || !editor.can().undo()}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().undo().run()}
          >
            되돌리기
          </Button>
          <Button
            size="small"
            className="web-editor-tool-btn"
            disabled={htmlMode || !editor || !editor.can().redo()}
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().redo().run()}
          >
            다시 실행
          </Button>

          <span className="web-editor-sep" aria-hidden="true" />

          <Button
            size="small"
            className="web-editor-tool-btn"
            type={htmlMode ? 'primary' : 'default'}
            aria-pressed={htmlMode}
            disabled={!editor}
            onClick={handleToggleHtmlMode}
          >
            HTML 보기
          </Button>

          <input
            ref={fileInputRef}
            type="file"
            accept={buildImageAcceptAttr(IMAGE_FORMATS)}
            style={{ display: 'none' }}
            onChange={handleImageFileChange}
          />
        </div>
      )}

      {inlineError && (
        <div className="web-editor-inline-error" role="alert">
          {inlineError}
        </div>
      )}

      <div className="web-editor-body" style={{ minHeight }}>
        {htmlMode ? (
          <Input.TextArea
            aria-label="HTML 직접 편집"
            className="web-editor-html-textarea"
            value={rawHtml}
            onChange={(e) => handleRawHtmlChange(e.target.value)}
            style={{ minHeight }}
            autoSize={{ minRows: Math.max(5, Math.round(minHeight / 24)) }}
          />
        ) : (
          <EditorContent
            editor={editor}
            className="web-editor-content"
            style={{ minHeight }}
          />
        )}
      </div>

      <div className="web-editor-footer">글자 수 {fmtNumber(charCount)}</div>

      {linkModalOpen && (
        <Modal
          title="링크 삽입"
          open
          transitionName=""
          maskTransitionName=""
          onCancel={closeLinkModal}
          afterOpenChange={(opened) => {
            if (opened && document.activeElement !== linkInputRef.current?.input) {
              linkInputRef.current?.focus();
            }
          }}
          closable={{ 'aria-label': '닫기' }}
          closeIcon={<CloseOutlined aria-label="닫기" />}
          width={420}
          footer={
            <div className="form-footer" style={{ borderTop: 0, paddingTop: 0, marginTop: 0 }}>
              <div className="form-footer-left">
                {editingExistingLink && (
                  <Button danger onClick={handleRemoveLink}>
                    링크 제거
                  </Button>
                )}
              </div>
              <div className="form-footer-right">
                <Button onClick={closeLinkModal}>취소</Button>
                <Button type="primary" onClick={handleApplyLink}>
                  확인
                </Button>
              </div>
            </div>
          }
        >
          <div className="web-editor-link-field">
            <label htmlFor={linkInputId} className="web-editor-link-label">
              링크 URL
            </label>
            <Input
              ref={handleLinkInputRef}
              id={linkInputId}
              autoFocus
              placeholder="https://example.com"
              value={linkUrl}
              status={linkError ? 'error' : undefined}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                setLinkError(null);
              }}
              onPressEnter={handleApplyLink}
            />
            {linkError && (
              <div className="web-editor-link-error" role="alert">
                {linkError}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
