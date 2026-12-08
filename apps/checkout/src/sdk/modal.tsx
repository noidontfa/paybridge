import type { PriceCardLook } from '@paybridge/price-card';
import { mainColorTokens, shadowRootClass } from '@paybridge/price-card/look';
import { SHADOW_TOKENS_CSS } from '@paybridge/price-card/shadow-tokens';
import { createRef, render, type RefObject } from 'preact';
import { strings } from '../shared/i18n.js';
import {
  fromSdk,
  readCheckoutMessage,
  type CheckoutMessage,
  type SdkMessage,
} from '../shared/messages.js';
import WINDOW_CSS from './window.css';

// The checkout window: a modal holding the PayBridge checkout page in an
// iframe, drawn in a Shadow DOM in the Pricing Table's theme. It talks to the
// page only through postMessage: it accepts messages from that iframe's
// window and the checkout app's origin only, and sends only to that origin.

/** How long the checkout page has to say it is ready before we give up. */
const READY_TIMEOUT_MS = 15_000;

export interface CheckoutModalOptions {
  readonly checkoutUrl: string;
  readonly publishableKey: string;
  /** The Pricing Table's language, theme and main colour. */
  readonly look: Pick<PriceCardLook, 'language' | 'theme' | 'mainColor'>;
  /** Sent to the page once it is ready. */
  readonly init: Extract<SdkMessage, { type: 'init' }>;
  readonly onMessage: (message: CheckoutMessage) => void;
  /** The Customer closed the modal (button, Escape, or the page's "Done"). */
  readonly onClose: () => void;
  /** The page never answered: refused to load (CSP) or unreachable. */
  readonly onTimeout: () => void;
}

export interface CheckoutModal {
  close(): void;
}

interface WindowProps {
  readonly look: CheckoutModalOptions['look'];
  readonly src: string;
  /** The page never answered: the message takes its place. */
  readonly failed: boolean;
  readonly onClose: () => void;
  readonly frame: RefObject<HTMLIFrameElement | null>;
  readonly closeButton: RefObject<HTMLButtonElement | null>;
}

function CheckoutWindow({
  look,
  src,
  failed,
  onClose,
  frame,
  closeButton,
}: WindowProps) {
  const t = strings(look.language);
  return (
    <>
      <style>{SHADOW_TOKENS_CSS + WINDOW_CSS}</style>
      <div
        className={shadowRootClass(look.theme)}
        style={mainColorTokens(look.mainColor)}
      >
        <div className="pb-backdrop">
          <div className="pb-dialog" role="dialog" aria-modal="true">
            <button
              ref={closeButton}
              className="pb-close"
              type="button"
              aria-label={t.close}
              onClick={onClose}
            >
              ×
            </button>
            {failed ? (
              <p className="pb-message" role="status">
                {t.unavailable}
              </p>
            ) : (
              // The policy for the referrer is set before the address is.
              <iframe
                ref={frame}
                referrerPolicy="origin"
                allow="payment"
                title="PayBridge Checkout"
                src={src}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export function openCheckoutModal(
  options: CheckoutModalOptions,
): CheckoutModal {
  const checkoutOrigin = new URL(options.checkoutUrl).origin;
  const src = new URL('/checkout', checkoutOrigin);
  src.searchParams.set('key', options.publishableKey);
  src.searchParams.set('hostOrigin', window.location.origin);

  const host = document.createElement('div');
  host.setAttribute('data-paybridge-modal', '');
  const shadow = host.attachShadow({ mode: 'open' });
  const frame = createRef<HTMLIFrameElement>();
  const closeButton = createRef<HTMLButtonElement>();

  let open = true;
  let ready = false;

  function draw(failed: boolean): void {
    render(
      <CheckoutWindow
        look={options.look}
        src={src.toString()}
        failed={failed}
        onClose={close}
        frame={frame}
        closeButton={closeButton}
      />,
      shadow,
    );
  }

  function close(): void {
    if (!open) return;
    open = false;
    clearTimeout(timeout);
    window.removeEventListener('message', onWindowMessage);
    document.removeEventListener('keydown', onKey);
    render(null, shadow);
    host.remove();
    options.onClose();
  }

  function onWindowMessage(event: MessageEvent): void {
    const page = frame.current?.contentWindow;
    if (!page) return;
    const message = readCheckoutMessage(event, {
      origin: checkoutOrigin,
      source: page,
    });
    if (!message) return;
    if (message.type === 'ready') {
      ready = true;
      clearTimeout(timeout);
      page.postMessage(fromSdk(options.init), checkoutOrigin);
      return;
    }
    if (message.type === 'close') {
      close();
      return;
    }
    options.onMessage(message);
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') close();
  }

  const timeout = setTimeout(() => {
    if (ready || !open) return;
    draw(true);
    options.onTimeout();
  }, READY_TIMEOUT_MS);

  window.addEventListener('message', onWindowMessage);
  document.addEventListener('keydown', onKey);
  draw(false);
  document.body.append(host);
  closeButton.current?.focus();

  return { close };
}
