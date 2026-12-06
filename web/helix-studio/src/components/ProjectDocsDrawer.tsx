import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import overviewDoc from '../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../docs/02-user-guide.md?raw';
import techArchDoc from '../../docs/03-tech-architecture.md?raw';
import skillsDoc from '../../docs/04-engineering-skills.md?raw';
import type { Locale } from '../i18n/translations';

export interface ProjectDocEntry {
  readonly index: number;
  readonly code: string;
  readonly fileName: string;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly content: string;
}

export const PROJECT_DOC_ENTRIES: readonly ProjectDocEntry[] = [
  {
    index: 0,
    code: '01',
    fileName: 'docs/01-project-overview.md',
    labelEn: 'Overview',
    labelVi: 'Tổng Quan',
    content: overviewDoc,
  },
  {
    index: 1,
    code: '02',
    fileName: 'docs/02-user-guide.md',
    labelEn: 'User Guide',
    labelVi: 'Hướng Dẫn',
    content: userGuideDoc,
  },
  {
    index: 2,
    code: '03',
    fileName: 'docs/03-tech-architecture.md',
    labelEn: 'Tech & Arch',
    labelVi: 'Công Nghệ',
    content: techArchDoc,
  },
  {
    index: 3,
    code: '04',
    fileName: 'docs/04-engineering-skills.md',
    labelEn: 'Skills Matrix',
    labelVi: 'Kỹ Năng',
    content: skillsDoc,
  },
] as const;

type MarkdownBlock =
  | { readonly type: 'heading'; readonly level: 1 | 2 | 3 | 4; readonly text: string; readonly id: string }
  | { readonly type: 'paragraph'; readonly text: string }
  | { readonly type: 'blockquote'; readonly lines: readonly string[] }
  | { readonly type: 'code'; readonly lang: string; readonly code: string }
  | { readonly type: 'ul'; readonly items: readonly string[] }
  | { readonly type: 'ol'; readonly items: readonly string[] }
  | { readonly type: 'table'; readonly headers: readonly string[]; readonly rows: readonly (readonly string[])[] }
  | { readonly type: 'hr' };

interface SectionAnchor {
  readonly id: string;
  readonly label: string;
}

function slugifyHeading(text: string, idx: number): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return `pdocs-sec-${idx}-${base || 'section'}`;
}

function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('#')
  );
}

function parseTableCells(line: string): string[] {
  const stripped = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return stripped.split('|').map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = parseTableCells(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function parseMarkdownBlocks(raw: string): {
  blocks: readonly MarkdownBlock[];
  sections: readonly SectionAnchor[];
} {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  const sections: SectionAnchor[] = [];
  let i = 0;
  let headingCounter = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    if (/^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      const id = slugifyHeading(text, headingCounter++);
      blocks.push({ type: 'heading', level, text, id });
      if (level === 2) {
        const shortLabel = text.split('/')[0].trim();
        sections.push({ id, label: shortLabel });
      }
      i += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableCells(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine.includes('|') || rowLine.length === 0) break;
        rows.push(parseTableCells(rowLine));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        next.length === 0 ||
        next.startsWith('```') ||
        next.startsWith('>') ||
        /^(#{1,4})\s+/.test(next) ||
        /^-{3,}$/.test(next) ||
        /^[-*]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        (next.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return { blocks, sections };
}

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null = tokenRe.exec(text);
  let partIdx = 0;

  while (match !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${partIdx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key} className="pdocs-inline-code mono">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="pdocs-strong">
          {renderInlineMarkdown(token.slice(2, -2), `${key}-b`)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        const href = linkMatch[2].trim();
        const isExternal = href.startsWith('http://') || href.startsWith('https://');
        nodes.push(
          <a
            key={key}
            href={href}
            className="pdocs-link"
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIdx = match.index + token.length;
    match = tokenRe.exec(text);
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }

  return nodes;
}

export interface ProjectDocsDrawerProps {
  readonly locale?: Locale;
  readonly initialOpen?: boolean;
}

export const ProjectDocsDrawer: React.FC<ProjectDocsDrawerProps> = ({
  locale = 'en',
  initialOpen = false,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(initialOpen);
  const [activeTab, setActiveTab] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const didToggleRef = useRef<boolean>(initialOpen);

  const activeDoc = PROJECT_DOC_ENTRIES[activeTab] ?? PROJECT_DOC_ENTRIES[0];

  const parsed = useMemo(() => parseMarkdownBlocks(activeDoc.content), [activeDoc.content]);

  useEffect(() => {
    if (!didToggleRef.current && !isOpen) return;
    didToggleRef.current = true;
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: isOpen } }),
    );
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (didToggleRef.current) {
        window.dispatchEvent(
          new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }),
        );
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeTab, isOpen]);

  const handleCopyMarkdown = async () => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(activeDoc.content).catch(() => undefined);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleJumpSection = (sectionId: string) => {
    const container = bodyRef.current;
    if (!container) return;
    const target = container.querySelector(`#${CSS.escape(sectionId)}`) as HTMLElement | null;
    if (target) {
      container.scrollTo({ top: Math.max(0, target.offsetTop - 14), behavior: 'smooth' });
    }
  };

  const modalNode = isOpen ? (
    <div
      className="pdocs-backdrop"
      role="presentation"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          setIsOpen(false);
        }
      }}
    >
      <section
        className="pdocs-modal"
        role="dialog"
        aria-modal="true"
        aria-label={
          locale === 'vi'
            ? 'Hồ sơ tài liệu kỹ thuật Helix Protein Forge'
            : 'Helix Protein Forge Engineering Documentation Dossier'
        }
        data-testid="project-docs-drawer"
      >
        <header className="pdocs-header">
          <div className="pdocs-head-copy">
            <span className="pdocs-eyebrow mono">HELIX PROTEIN FORGE // v3.0 DOSSIER</span>
            <h2 className="pdocs-title">
              {locale === 'vi'
                ? 'Hồ Sơ Tài Liệu & Kiến Trúc Kỹ Thuật'
                : 'Engineering Documentation & Architecture Dossier'}
            </h2>
          </div>

          <div className="pdocs-head-actions">
            <span className="pdocs-file-chip mono">{activeDoc.fileName}</span>
            <button
              type="button"
              className="pdocs-action-btn mono"
              onClick={() => void handleCopyMarkdown()}
            >
              {copied
                ? locale === 'vi'
                  ? 'ĐÃ CHÉP'
                  : 'COPIED'
                : locale === 'vi'
                  ? 'CHÉP .MD'
                  : 'COPY .MD'}
            </button>
            <button
              type="button"
              className="pdocs-close-btn mono"
              onClick={() => setIsOpen(false)}
              aria-label={locale === 'vi' ? 'Đóng tài liệu' : 'Close documentation'}
            >
              ESC
            </button>
          </div>
        </header>

        <nav
          className="pdocs-tabs"
          role="tablist"
          aria-label={locale === 'vi' ? 'Danh mục tài liệu dự án' : 'Project documentation sections'}
        >
          {PROJECT_DOC_ENTRIES.map((doc) => {
            const selected = doc.index === activeTab;
            return (
              <button
                key={doc.code}
                type="button"
                role="tab"
                aria-selected={selected}
                data-testid={`project-docs-tab-${doc.index}`}
                className={`pdocs-tab-btn ${selected ? 'active' : ''}`}
                onClick={() => setActiveTab(doc.index)}
              >
                <span className="pdocs-tab-code mono">{doc.code}</span>
                <span>{locale === 'vi' ? doc.labelVi : doc.labelEn}</span>
              </button>
            );
          })}
        </nav>

        {parsed.sections.length > 0 && (
          <div className="pdocs-toc-strip" aria-label="Section quick jump">
            <span className="pdocs-toc-label mono">
              {locale === 'vi' ? 'MỤC NHANH' : 'JUMP'}
            </span>
            <div className="pdocs-toc-pills">
              {parsed.sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  className="pdocs-toc-pill"
                  onClick={() => handleJumpSection(sec.id)}
                >
                  {sec.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div ref={bodyRef} className="pdocs-body" tabIndex={0}>
          <article className="pdocs-article">
            {parsed.blocks.map((block, idx) => {
              const key = `blk-${activeTab}-${idx}`;
              switch (block.type) {
                case 'heading': {
                  const content = renderInlineMarkdown(block.text, key);
                  if (block.level === 1) {
                    return (
                      <h1 key={key} id={block.id} className="pdocs-h1">
                        {content}
                      </h1>
                    );
                  }
                  if (block.level === 2) {
                    return (
                      <h2 key={key} id={block.id} className="pdocs-h2">
                        {content}
                      </h2>
                    );
                  }
                  if (block.level === 3) {
                    return (
                      <h3 key={key} id={block.id} className="pdocs-h3">
                        {content}
                      </h3>
                    );
                  }
                  return (
                    <h4 key={key} id={block.id} className="pdocs-h4">
                      {content}
                    </h4>
                  );
                }
                case 'paragraph':
                  return (
                    <p key={key} className="pdocs-p">
                      {renderInlineMarkdown(block.text, key)}
                    </p>
                  );
                case 'blockquote':
                  return (
                    <blockquote key={key} className="pdocs-quote">
                      {block.lines.map((line, lIdx) => (
                        <p key={`${key}-q-${lIdx}`} className="pdocs-quote-line">
                          {renderInlineMarkdown(line, `${key}-ql-${lIdx}`)}
                        </p>
                      ))}
                    </blockquote>
                  );
                case 'code':
                  return (
                    <div key={key} className="pdocs-code-wrap">
                      {block.lang && <span className="pdocs-code-lang mono">{block.lang}</span>}
                      <pre className="pdocs-pre mono">
                        <code>{block.code}</code>
                      </pre>
                    </div>
                  );
                case 'ul':
                  return (
                    <ul key={key} className="pdocs-list">
                      {block.items.map((item, iIdx) => (
                        <li key={`${key}-li-${iIdx}`}>
                          {renderInlineMarkdown(item, `${key}-ul-${iIdx}`)}
                        </li>
                      ))}
                    </ul>
                  );
                case 'ol':
                  return (
                    <ol key={key} className="pdocs-list pdocs-ol">
                      {block.items.map((item, iIdx) => (
                        <li key={`${key}-oli-${iIdx}`}>
                          {renderInlineMarkdown(item, `${key}-ol-${iIdx}`)}
                        </li>
                      ))}
                    </ol>
                  );
                case 'table':
                  return (
                    <div key={key} className="pdocs-table-scroll">
                      <table className="pdocs-table">
                        <thead>
                          <tr>
                            {block.headers.map((h, hIdx) => (
                              <th key={`${key}-th-${hIdx}`}>
                                {renderInlineMarkdown(h, `${key}-thc-${hIdx}`)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {block.rows.map((row, rIdx) => (
                            <tr key={`${key}-tr-${rIdx}`}>
                              {row.map((cell, cIdx) => (
                                <td key={`${key}-td-${rIdx}-${cIdx}`}>
                                  {renderInlineMarkdown(cell, `${key}-tdc-${rIdx}-${cIdx}`)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                case 'hr':
                  return <hr key={key} className="pdocs-hr" />;
              }
            })}
          </article>
        </div>
      </section>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        className={`masthead-btn masthead-docs-btn mono ${isOpen ? 'active' : ''}`}
        data-testid="project-docs-launcher"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(true)}
        title={
          locale === 'vi'
            ? 'Mở hồ sơ tài liệu kỹ thuật 4 phần (VI/EN)'
            : 'Open 4-part Engineering Documentation Dossier (VI/EN)'
        }
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className="pdocs-launcher-icon"
        >
          <path
            d="M3 2.5h7.2L13 5.3V13.5H3V2.5Z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M10 2.5V5.5H13M5.3 8H10.7M5.3 10.6H9.2"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>{locale === 'vi' ? 'TÀI LIỆU' : 'DOCS'}</span>
      </button>

      {modalNode && typeof document !== 'undefined' ? createPortal(modalNode, document.body) : null}
    </>
  );
};

export default ProjectDocsDrawer;
