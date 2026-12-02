import type { MDXComponents } from 'mdx/types';
import Link from 'next/link';
import { Callout, Screenshot, Snippet, Step } from '@/features/docs/components/mdx-parts';

/** Elements and components every MDX file gets without importing (required by the App Router). */
const components: MDXComponents = {
  h2: (props) => <h2 className="mt-8 mb-2 text-lg font-semibold tracking-tight" {...props} />,
  h3: (props) => <h3 className="mt-6 mb-1 font-medium" {...props} />,
  p: (props) => <p className="my-3 text-sm leading-6" {...props} />,
  ul: (props) => <ul className="my-3 list-disc space-y-1 pl-5 text-sm" {...props} />,
  ol: (props) => <ol className="my-3 list-decimal space-y-1 pl-5 text-sm" {...props} />,
  a: ({ href = '', ...props }) =>
    href.startsWith('/') ? (
      <Link href={href} className="underline underline-offset-4" {...props} />
    ) : (
      <a href={href} className="underline underline-offset-4" {...props} />
    ),
  code: (props) => <code className="rounded bg-muted px-1 py-0.5 text-[0.85em]" {...props} />,
  table: (props) => (
    <div className="my-4 overflow-x-auto rounded-xl border">
      <table className="w-full text-left text-sm" {...props} />
    </div>
  ),
  th: (props) => <th className="border-b bg-muted/50 px-3 py-2 font-medium" {...props} />,
  td: (props) => <td className="border-b px-3 py-2 align-top" {...props} />,
  Step,
  Screenshot,
  Callout,
  Snippet,
};

export function useMDXComponents(): MDXComponents {
  return components;
}
