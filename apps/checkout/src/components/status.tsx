import { Card, CardContent } from '@paybridge/ui/components/card';
import type { ComponentProps, ReactNode } from 'react';

// How the pages tell the Customer where things stand.

/** An outcome: its heading, then what is said and offered under it. */
export function Result({
  title,
  children,
  ...attributes
}: Omit<ComponentProps<'section'>, 'title'> & { title: string; children?: ReactNode }) {
  return (
    <section {...attributes}>
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-4 text-center">
          <h1 className="text-lg font-semibold">{title}</h1>
          {children}
        </CardContent>
      </Card>
    </section>
  );
}

/** A single message in place of the page's content. */
export function Notice(attributes: ComponentProps<'p'>) {
  return (
    <Card>
      <CardContent>
        <p {...attributes} />
      </CardContent>
    </Card>
  );
}
