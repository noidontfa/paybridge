import { Card, CardContent } from '@paybridge/ui/components/card';
import type { ComponentProps, ReactNode } from 'react';
import type { ReturnOutcome } from '../return/return-context';
import type { Strings } from '../shared/i18n';

// How the pages tell the Customer where things stand.

/** The heading and the sentence under it for how a checkout ended. */
export function outcomeText(
  outcome: Exclude<ReturnOutcome, 'processing'>,
  t: Strings,
): readonly [title: string, body: string] {
  switch (outcome) {
    case 'succeeded':
      return [t.succeeded, t.succeededBody];
    case 'cancelled':
      return [t.cancelled, t.cancelledBody];
    case 'expired':
      return [t.expired, t.expiredBody];
    case 'notCompleted':
      return [t.notCompleted, t.notCompletedBody];
  }
}

/** An outcome: its heading, then what is said and offered under it. */
export function Result({
  title,
  children,
  ...attributes
}: Omit<ComponentProps<'section'>, 'title'> & {
  title: string;
  children?: ReactNode;
}) {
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
