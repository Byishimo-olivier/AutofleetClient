import React from "react";

/**
 * Renders contract text (no HTML is ever interpreted):
 *   "# Title" → document title · "## Section" → section heading · "- item" → bullet · blank line → paragraph
 *
 * `accent`  colours the title and section headings (company brand colour, already made readable).
 * `blanks`  {cf_key: "Driver's licence number"} — fields the renter fills in when signing; shown as a labelled blank.
 * Any other {{field}} left in the text is highlighted so it's easy to spot.
 */
interface Props {
  text: string;
  className?: string;
  accent?: string;
  blanks?: Record<string, string>;
}

export const ContractText: React.FC<Props> = ({ text, className = "", accent, blanks = {} }) => {
  const withFields = (line: string) =>
    line.split(/(\{\{\s*[a-z0-9_]+\s*\}\})/g).map((part, i) => {
      const key = part.match(/^\{\{\s*([a-z0-9_]+)\s*\}\}$/)?.[1];
      if (!key) return <React.Fragment key={i}>{part}</React.Fragment>;
      if (blanks[key])
        return (
          <span key={i} className="mx-0.5 inline-block min-w-[10ch] border-b border-dashed border-current px-1 text-[0.92em] italic opacity-60">
            {blanks[key]}
          </span>
        );
      return (
        <mark key={i} className="rounded bg-amber-100 px-1 text-amber-900">
          {part}
        </mark>
      );
    });

  const blocks: React.ReactNode[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push(<p key={blocks.length} className="my-3 leading-relaxed">{withFields(para.join(" "))}</p>);
    para = [];
  };
  const flushList = () => {
    if (list.length)
      blocks.push(
        <ul key={blocks.length} className="my-3 list-disc space-y-1.5 pl-5 leading-relaxed marker:text-current">
          {list.map((li, i) => (
            <li key={i}>{withFields(li)}</li>
          ))}
        </ul>
      );
    list = [];
  };

  String(text || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .forEach((raw) => {
      const line = raw.trimEnd();
      if (/^#\s+/.test(line) && !/^##/.test(line)) {
        flushPara();
        flushList();
        blocks.push(
          <h2 key={blocks.length} className="mb-2 mt-1 text-[21px] font-semibold tracking-[-0.01em]" style={accent ? { color: accent } : undefined}>
            {withFields(line.replace(/^#\s+/, ""))}
          </h2>
        );
      } else if (/^##\s+/.test(line)) {
        flushPara();
        flushList();
        blocks.push(
          <h3 key={blocks.length} className="mb-1 mt-5 text-[14px] font-semibold" style={accent ? { color: accent } : undefined}>
            {withFields(line.replace(/^##\s+/, ""))}
          </h3>
        );
      } else if (/^\s*[-*]\s+/.test(line)) {
        flushPara();
        list.push(line.replace(/^\s*[-*]\s+/, ""));
      } else if (!line.trim()) {
        flushPara();
        flushList();
      } else {
        flushList();
        para.push(line.trim());
      }
    });
  flushPara();
  flushList();

  return <div className={`text-[13.5px] ${className}`}>{blocks}</div>;
};

export default ContractText;
