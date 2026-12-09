'use client';

import { Button } from '@paybridge/ui/components/button';
import { Input } from '@paybridge/ui/components/input';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PageShell } from '../components/page-shell';
import { Notice, outcomeText, Result } from '../components/status';
import {
  formatAmount,
  gatewayName,
  strings,
  type Language,
  type Strings,
} from '../shared/i18n';
import {
  openCheckout,
  type CheckoutPageContext,
  type CheckoutView,
  type Header,
  type Screen,
} from './checkout-flow';
import { NextActionView } from './next-actions';

// The checkout page: what `checkout-flow.ts` reports, drawn in the Pricing
// Table's language, theme and main colour.

type View<K extends CheckoutView['kind']> = Extract<CheckoutView, { kind: K }>;

export function CheckoutPage(context: CheckoutPageContext) {
  const { publishableKey, hostOrigin, checkoutUrl, apiUrl, realtimeUrl } =
    context;
  // `shown` counts the views: each is drawn afresh, so nothing (a disabled
  // button, a focused one) carries over from the one before it.
  const [{ screen, shown }, setState] = useState<{
    screen: Screen;
    shown: number;
  }>({
    screen: { view: { kind: 'loading' }, language: 'en', look: {} },
    shown: 0,
  });

  useEffect(() => {
    const gone = new AbortController();
    openCheckout({
      publishableKey,
      hostOrigin,
      checkoutUrl,
      apiUrl,
      realtimeUrl,
      show: (next) =>
        setState((last) => ({ screen: next, shown: last.shown + 1 })),
      signal: gone.signal,
    });
    return () => gone.abort();
  }, [publishableKey, hostOrigin, checkoutUrl, apiUrl, realtimeUrl]);

  return (
    <PageShell language={screen.language} look={screen.look}>
      <Content key={shown} screen={screen} />
    </PageShell>
  );
}

function Content({ screen: { view, language, look } }: { screen: Screen }) {
  const t = strings(language);
  switch (view.kind) {
    case 'loading':
      return <p className="text-muted-foreground">{t.loading}</p>;
    case 'notOpened':
      return <Notice>{t.unavailable}</Notice>;
    case 'unavailable':
      return (
        <Notice role="status" data-testid="unavailable">
          {t.unavailable}
        </Notice>
      );
    case 'email':
      return (
        <>
          <PlanHeader header={view.header} language={language} />
          <EmailStep view={view} t={t} />
        </>
      );
    case 'choice':
      return (
        <>
          <PlanHeader header={view.header} language={language} />
          <Choice view={view} t={t} />
        </>
      );
    case 'attempt':
      return (
        <>
          <PlanHeader header={view.header} language={language} />
          <p className="text-muted-foreground" data-testid="gateway">
            {gatewayName(view.attempt.gatewayId)}
          </p>
          <NextActionView
            action={view.attempt.nextAction!}
            context={{ attempt: view.attempt, t, fresh: view.fresh, look }}
          />
          <Button
            variant="outline"
            className="w-full"
            data-testid="switch-gateway"
            onClick={view.chooseAnother}
          >
            {t.otherMethod}
          </Button>
        </>
      );
    case 'result':
      return <Outcome view={view} t={t} />;
  }
}

function PlanHeader({
  header,
  language,
}: {
  header: Header;
  language: Language;
}) {
  return (
    <header className="mb-5 flex flex-col gap-1 pr-6">
      <h1 className="text-lg font-semibold" data-testid="plan-name">
        {header.name}
      </h1>
      <p className="text-2xl font-bold" data-testid="amount">
        {formatAmount(header.amount, header.currency, language)}
      </p>
    </header>
  );
}

function EmailStep({ view, t }: { view: View<'email'>; t: Strings }) {
  const input = useRef<HTMLInputElement>(null);
  const [sent, setSent] = useState(false);
  useEffect(() => input.current?.focus(), []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (view.submit(input.current!.value)) setSent(true);
  }

  return (
    <>
      <p>{t.emailPrompt}</p>
      {/* `noValidate`: the page checks with the API's own rule and says why in the page's language. */}
      <form noValidate onSubmit={submit} className="my-3 grid gap-2">
        <label htmlFor="customer-email" className="font-semibold">
          {t.emailLabel}
        </label>
        <Input
          ref={input}
          id="customer-email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          required
          maxLength={254}
          defaultValue={view.typed}
          aria-invalid={view.notice ? true : undefined}
          aria-describedby={view.notice ? 'customer-email-error' : undefined}
        />
        {view.notice ? (
          <p
            role="alert"
            id="customer-email-error"
            className="text-sm text-destructive"
          >
            {view.notice}
          </p>
        ) : null}
        <Button type="submit" className="mt-1 w-full" disabled={sent}>
          {t.continue}
        </Button>
      </form>
    </>
  );
}

function Choice({ view, t }: { view: View<'choice'>; t: Strings }) {
  const [chosen, setChosen] = useState(false);
  return (
    <>
      {view.notice ? (
        <p role="alert" className="mb-3 text-destructive">
          {view.notice}
        </p>
      ) : null}
      <p>{t.chooseMethod}</p>
      <div role="group" aria-label={t.chooseMethod} className="my-3 grid gap-2">
        {view.gateways.map((gateway) => (
          <Button
            key={gateway.id}
            variant="outline"
            className="w-full"
            data-gateway-id={gateway.id}
            disabled={chosen}
            onClick={() => {
              setChosen(true);
              view.choose(gateway.id);
            }}
          >
            {gatewayName(gateway.id)}
          </Button>
        ))}
      </div>
    </>
  );
}

const ENDED_AS = {
  SUCCEEDED: 'succeeded',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
} as const;

function Outcome({ view, t }: { view: View<'result'>; t: Strings }) {
  const [title, body] = outcomeText(ENDED_AS[view.status], t);
  return (
    <Result title={title} data-result={view.status}>
      <p className="text-muted-foreground">{body}</p>
      <Button className="mt-2 w-full" onClick={view.close}>
        {t.done}
      </Button>
    </Result>
  );
}
