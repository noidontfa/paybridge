'use client';

import { buttonVariants } from '@paybridge/ui/components/button';
import QRCode from 'qrcode';
import { useEffect, useRef, type ComponentType } from 'react';
import type { CheckoutAttempt, NextAction } from '../shared/api';
import type { Strings } from '../shared/i18n';
import type { Look } from '../shared/look';
import { clientSdkView } from './stripe';

// How the checkout page shows each NextAction kind. Adding a kind means adding
// one view here:
// - QR_CODE: drawn here; the page polls the Payment until it ends.
// - REDIRECT: takes the whole tab to the gateway's page at once when the
//   Customer has just chosen the gateway, else (a resumed attempt) offers a
//   link. The gateway sends them back to the return page (src/return/).
// - CLIENT_SDK (Stripe.js, ADR 0003): the Payment Element, in `stripe.ts`.

export interface NextActionContext {
  readonly attempt: CheckoutAttempt;
  readonly t: Strings;
  /** The Customer just chose this gateway (not a resumed attempt). */
  readonly fresh?: boolean;
  /** The Pricing Table's theme and main colour, for a gateway's own form. */
  readonly look?: Look;
}

interface ViewProps {
  readonly action: NextAction;
  readonly context: NextActionContext;
}

function QrCode({ action, context: { t } }: ViewProps) {
  const { payload } = action as Extract<NextAction, { type: 'QR_CODE' }>;
  const holder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let gone = false;
    void QRCode.toString(payload, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
    }).then((svg) => {
      if (gone) return;
      const parsed = new DOMParser().parseFromString(
        svg,
        'image/svg+xml',
      ).documentElement;
      holder.current?.replaceChildren(document.importNode(parsed, true));
    });
    return () => {
      gone = true;
    };
  }, [payload]);
  return (
    <section
      data-next-action="QR_CODE"
      className="my-4 flex flex-col gap-4 text-center"
    >
      <p>{t.scanQr}</p>
      {/* White around the code in either theme, so that a camera reads it. */}
      <div
        ref={holder}
        data-qr-payload={payload}
        role="img"
        aria-label={t.scanQr}
        className="flex justify-center [&>svg]:size-[220px] [&>svg]:rounded-lg [&>svg]:bg-white [&>svg]:p-2"
      />
      <p className="text-muted-foreground">{t.waiting}</p>
    </section>
  );
}

function Redirect({ action, context }: ViewProps) {
  const { t, fresh } = context;
  const { url } = action as Extract<NextAction, { type: 'REDIRECT' }>;
  const safe = URL.canParse(url) && /^https?:$/.test(new URL(url).protocol);
  // The Customer's click lets this frame navigate the top window; the link
  // stays as a fallback if the browser refuses.
  useEffect(() => {
    if (safe && fresh) leaveFor(url);
  }, [safe, fresh, url]);
  if (!safe) return <Unsupported action={action} context={context} />;
  return (
    <section data-next-action="REDIRECT" className="my-4 flex flex-col gap-3">
      {fresh ? (
        <p className="text-muted-foreground">{t.redirectingToGateway}</p>
      ) : null}
      <a
        href={url}
        target="_top"
        rel="noopener"
        className={buttonVariants({ className: 'w-full' })}
      >
        {t.continueToGateway}
      </a>
    </section>
  );
}

/** Takes the whole tab (not just the modal) to the gateway's page. */
function leaveFor(url: string): void {
  try {
    window.top!.location.href = url;
  } catch (error) {
    console.warn(
      '[PayBridge] Could not leave for the payment page; use the link.',
      error,
    );
  }
}

/** Stripe.js draws and runs its own form, so its view is built outside React, once. */
function ClientSdk({ action, context }: ViewProps) {
  const holder = useRef<HTMLDivElement>(null);
  const first = useRef({ action, context });
  useEffect(() => {
    if (holder.current!.hasChildNodes()) return;
    holder.current!.append(
      clientSdkView()(first.current.action, first.current.context),
    );
  }, []);
  return <div ref={holder} />;
}

function Unsupported({ action, context: { t } }: ViewProps) {
  return (
    <section data-next-action={action.type} className="my-4">
      <p>{t.methodNotSupported}</p>
    </section>
  );
}

const VIEWS: Record<string, ComponentType<ViewProps>> = {
  QR_CODE: QrCode,
  REDIRECT: Redirect,
  CLIENT_SDK: ClientSdk,
};

export function NextActionView({ action, context }: ViewProps) {
  const View = VIEWS[action.type] ?? Unsupported;
  return <View action={action} context={context} />;
}
