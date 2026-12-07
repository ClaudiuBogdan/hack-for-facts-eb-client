import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const DISALLOWED_ELEMENTS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'button',
];

const isSafeExternalHref = (href: string | undefined): boolean => {
  if (!href) return false;
  return href.startsWith('http://') || href.startsWith('https://');
};

/**
 * A map description's Markdown. Sanitizes disallowed elements and only allows
 * http/https links (other anchors render as plain text). Loaded on demand by
 * `MapDescriptionRenderer`, which styles it.
 *
 * `allowImages` off (the map viewer, embeds included): an image is its alt text,
 * and nothing is requested from the image's host, so no third party learns of
 * the reader. On by default, as the public page has always drawn them.
 */
export function MapDescriptionMarkdown({
  description,
  allowImages = true,
}: Readonly<{ description: string; allowImages?: boolean }>) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      disallowedElements={DISALLOWED_ELEMENTS}
      components={{
        a: ({ href, children }) => {
          if (!isSafeExternalHref(href)) {
            return <span>{children}</span>;
          }
          return (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          );
        },
        ...(allowImages ? {} : { img: ({ alt }) => (alt ? <span>{alt}</span> : null) }),
      }}
    >
      {description}
    </ReactMarkdown>
  );
}
