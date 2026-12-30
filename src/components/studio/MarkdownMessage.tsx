import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  JsTokenKind,
  parseInlineMarkdown,
  parseMarkdownBlocks,
  tokenizeJsLine,
} from '../../utils/assistantHelpers';

interface MarkdownMessageProps {
  content: string;
  tone?: 'assistant' | 'user';
}

const JS_TOKEN_COLORS: Record<JsTokenKind, string> = {
  comment: 'text-emerald-400/80 italic',
  string: 'text-amber-300',
  keyword: 'text-sky-400 font-semibold',
  literal: 'text-purple-300',
  number: 'text-teal-300',
  api: 'text-cyan-300',
  plain: 'text-zinc-200',
};

function renderInline(text: string, tone: 'assistant' | 'user'): React.ReactNode {
  const tokens = parseInlineMarkdown(text);
  return tokens.map((tok, idx) => {
    switch (tok.type) {
      case 'code':
        return (
          <code
            key={idx}
            className={`px-1 py-0.5 rounded font-mono text-[10.5px] ${
              tone === 'user'
                ? 'bg-blue-950/60 text-blue-100 border border-blue-400/30'
                : 'bg-[#121316] text-cyan-300 border border-[#2f3237]'
            }`}
          >
            {tok.value}
          </code>
        );
      case 'bold':
        return (
          <strong key={idx} className="font-semibold text-white">
            {tok.value}
          </strong>
        );
      case 'italic':
        return (
          <em key={idx} className="italic opacity-95">
            {tok.value}
          </em>
        );
      case 'bold_italic':
        return (
          <strong key={idx} className="font-semibold italic text-white">
            {tok.value}
          </strong>
        );
      default:
        return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
    }
  });
}

const HighlightedCodeBlock: React.FC<{ language: string; code: string }> = ({
  language,
  code,
}) => {
  const [copied, setCopied] = useState(false);
  const isJsLike = /^(js|javascript|ts|typescript|jsx|tsx)$/i.test(language || 'js');
  const lines = code.split('\n');

  const handleCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-2 rounded-lg border border-[#2f3237] bg-[#111215] overflow-hidden">
      <div className="flex items-center justify-between px-2.5 py-1 bg-[#18191d] border-b border-[#26282e] text-[10px] text-zinc-400">
        <span className="font-mono uppercase tracking-wide">{language || 'js'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 text-zinc-300 hover:text-white transition-colors"
          title="Copy code"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-2.5 overflow-x-auto text-[11px] font-mono leading-relaxed select-text">
        <code>
          {isJsLike
            ? lines.map((line, lineIdx) => (
                <div key={lineIdx} className="whitespace-pre">
                  {line.length === 0
                    ? ' '
                    : tokenizeJsLine(line).map((tok, tokIdx) => (
                        <span key={tokIdx} className={JS_TOKEN_COLORS[tok.kind]}>
                          {tok.value}
                        </span>
                      ))}
                </div>
              ))
            : code}
        </code>
      </pre>
    </div>
  );
};

export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({
  content,
  tone = 'assistant',
}) => {
  const blocks = parseMarkdownBlocks(content);

  return (
    <div className="space-y-1.5 leading-relaxed break-words select-text">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading': {
            const sizeClass =
              block.level === 1
                ? 'text-[13px] font-bold text-white mt-1'
                : block.level === 2
                ? 'text-[12.5px] font-semibold text-white mt-1'
                : 'text-[12px] font-semibold text-zinc-100 mt-0.5';
            return (
              <div key={idx} className={sizeClass}>
                {renderInline(block.text, tone)}
              </div>
            );
          }
          case 'code_block':
            return (
              <HighlightedCodeBlock
                key={idx}
                language={block.language}
                code={block.code}
              />
            );
          case 'unordered_list':
            return (
              <ul key={idx} className="list-disc pl-4 space-y-0.5">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{renderInline(item, tone)}</li>
                ))}
              </ul>
            );
          case 'ordered_list':
            return (
              <ol key={idx} className="list-decimal pl-4 space-y-0.5">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{renderInline(item, tone)}</li>
                ))}
              </ol>
            );
          case 'blockquote':
            return (
              <blockquote
                key={idx}
                className="border-l-2 border-[#4285F4]/70 pl-2.5 text-zinc-300 italic my-1"
              >
                {renderInline(block.text, tone)}
              </blockquote>
            );
          case 'hr':
            return <hr key={idx} className="border-[#303134] my-2" />;
          case 'paragraph':
          default:
            return <p key={idx}>{renderInline(block.text, tone)}</p>;
        }
      })}
    </div>
  );
};
