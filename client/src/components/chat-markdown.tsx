'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

function safeUrlTransform(url: string): string {
  try {
    const parsed = new URL(url, 'https://rentwise.local');
    if (url.startsWith('/') && !url.startsWith('//')) {
      return url;
    }
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function ChatMarkdown({ content }: { content: string }) {
  return (
    <div className="prose prose-sm max-w-full min-w-0 break-words overflow-x-auto text-[var(--text-primary)] dark:prose-invert">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml={true}
        urlTransform={safeUrlTransform}
        components={{
          a: ({ href, children }) => {
            const safeHref = href ? safeUrlTransform(href) : '';
            if (!safeHref) {
              return <span className="underline decoration-dotted">{children}</span>;
            }
            const isExternal = safeHref.startsWith('http://') || safeHref.startsWith('https://');
            return (
              <a
                href={safeHref}
                target={isExternal ? '_blank' : undefined}
                rel={isExternal ? 'noopener noreferrer nofollow' : undefined}
                className="font-medium text-[var(--accent-teal-strong)] underline hover:opacity-85"
              >
                {children}
              </a>
            );
          },
          img: () => null,
          p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>,
          ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5">{children}</ul>,
          ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5">{children}</ol>,
          code: ({ children }) => (
            <code className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-xs font-mono">
              {children}
            </code>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
