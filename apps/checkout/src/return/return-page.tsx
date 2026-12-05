'use client';

import { buttonVariants } from '@paybridge/ui/components/button';
import { useEffect, useState } from 'react';
import { PageShell } from '../components/page-shell';
import { Notice, Result } from '../components/status';
import { strings, type Strings } from '../shared/i18n';
import { followPayment, type ReturnView } from './follow-payment';
import type { ReturnLink, ReturnOutcome } from './return-context';

// The return page: where a redirect gateway sends the Customer back, on the
// checkout app's own origin, at the top level. It shows the outcome in the
// Pricing Table's language, theme and main colour.

const TITLES: Record<Exclude<ReturnOutcome, 'processing'>, (t: Strings) => [string, string]> = {
  succeeded: (t) => [t.succeeded, t.succeededBody],
  cancelled: (t) => [t.cancelled, t.cancelledBody],
  expired: (t) => [t.expired, t.expiredBody],
  notCompleted: (t) => [t.notCompleted, t.notCompletedBody],
};

/** `link`: null when the page was opened without a checkout Payment. */
export function ReturnPage({ link, apiUrl }: { link: ReturnLink | null; apiUrl: string }) {
  const [view, setView] = useState<ReturnView>({ kind: 'loading' });
  // The server's page may hand over an equal link as a new object; only a change restarts.
  const linkJson = JSON.stringify(link);

  useEffect(() => {
    const current = JSON.parse(linkJson) as ReturnLink | null;
    if (!current) {
      console.warn('[PayBridge] The return page was opened without a checkout Payment.');
      return;
    }
    const gone = new AbortController();
    void followPayment({ link: current, apiUrl, show: setView, signal: gone.signal });
    return () => gone.abort();
  }, [linkJson, apiUrl]);

  const language = link?.language ?? 'en';
  const t = strings(language);
  return (
    <PageShell language={language} look={link ?? undefined}>
      {link ? <Content view={view} t={t} /> : <Notice>{t.unavailable}</Notice>}
    </PageShell>
  );
}

function Content({ view, t }: { view: ReturnView; t: Strings }) {
  switch (view.kind) {
    case 'loading':
      return <p className="text-muted-foreground">{t.loading}</p>;
    case 'unavailable':
      return (
        <Notice role="status" data-testid="unavailable">
          {t.tryAgainLater}
        </Notice>
      );
    case 'processing':
      return (
        <Result title={t.returnProcessing} data-result="PROCESSING">
          <p className="text-muted-foreground">
            {view.gaveUp ? t.processingTooLong : t.processingBody}
          </p>
          {view.gaveUp && view.back ? <Forward href={view.back} text={t.backToShop} /> : null}
        </Result>
      );
    case 'finished': {
      const [title, body] = TITLES[view.outcome](t);
      return (
        <Result title={title} data-result={view.status} data-outcome={view.outcome}>
          <p className="text-muted-foreground">{body}</p>
          {view.target ? (
            <>
              <p className="text-muted-foreground">{t.forwarding}</p>
              <Forward href={view.target} text={t.continue} primary />
            </>
          ) : null}
        </Result>
      );
    }
  }
}

function Forward({ href, text, primary = false }: { href: string; text: string; primary?: boolean }) {
  return (
    <a
      href={href}
      data-testid="forward"
      className={buttonVariants({
        variant: primary ? 'default' : 'outline',
        className: 'mt-2 w-full',
      })}
    >
      {text}
    </a>
  );
}
