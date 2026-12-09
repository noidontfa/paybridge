import {
  checkoutApi,
  CheckoutRequestError,
  CheckoutUnavailableError,
  failureReason,
  type CheckoutApi,
  type CheckoutAttempt,
  type CheckoutPayment,
  type PaymentStatus,
  type PricingTablePlan,
  type ReturnContext,
} from '../shared/api';
import { strings, type Language } from '../shared/i18n';
import {
  fromCheckoutPage,
  readSdkMessage,
  type CheckoutMessage,
  type SdkMessage,
} from '../shared/messages';
import {
  watchPayment,
  type PaymentWatch,
  type RealtimeSettings,
} from '../realtime/payment-watch';
import { returnPageUrl } from '../return/return-context';
import { lookOf, type Look } from '../shared/look';
import { readEmail } from './email';
import { checkoutSessionToken } from './session-token';

// What the checkout page does, inside the PayBridge iframe the SDK opens: it
// reports what there is to show, talks to the host page only through
// postMessage (with the host origin named in its URL, which the API checks
// against the Publishable Key), and calls the API's public checkout endpoints
// only. Next.js compiles this file.

const LOG_PREFIX = '[PayBridge]';
const OPEN_ATTEMPT = new Set(['CREATED', 'PENDING']);

/** The Pricing Plan and its Amount: the Payment's once started, the plan's before. */
export interface Header {
  readonly name: string;
  readonly amount: string;
  readonly currency: string;
}

export type CheckoutView =
  | { readonly kind: 'loading' }
  /** Opened other than by paybridge.js: there is nobody to talk to. */
  | { readonly kind: 'notOpened' }
  | {
      readonly kind: 'email';
      readonly header: Header;
      readonly notice: string | null;
      readonly typed: string;
      /** False when what was typed is not an email: nothing is sent. */
      readonly submit: (typed: string) => boolean;
    }
  | {
      readonly kind: 'choice';
      readonly header: Header;
      readonly gateways: PricingTablePlan['gateways'];
      readonly notice: string | null;
      readonly choose: (gatewayId: string) => void;
    }
  | {
      readonly kind: 'attempt';
      readonly header: Header;
      readonly attempt: CheckoutAttempt;
      /** The Customer just chose this gateway (not a resumed attempt). */
      readonly fresh: boolean;
      readonly chooseAnother: () => void;
    }
  | {
      readonly kind: 'result';
      readonly status: Exclude<PaymentStatus, 'PENDING'>;
      readonly close: () => void;
    }
  | { readonly kind: 'unavailable' };

/** A view, and the Pricing Table's language and look to draw it in. */
export interface Screen {
  readonly view: CheckoutView;
  readonly language: Language;
  readonly look: Look;
}

/** Where the page is, as its address and its deployment say. */
export interface CheckoutPageContext extends Pick<
  RealtimeSettings,
  'realtimeUrl'
> {
  readonly publishableKey: string | null;
  /** The host page's origin (null: not named, or not an origin). */
  readonly hostOrigin: string | null;
  /** The checkout app's origin as browsers reach it. */
  readonly checkoutUrl: string;
  /** The API's origin as browsers reach it. */
  readonly apiUrl: string;
}

export interface OpenInput extends CheckoutPageContext, RealtimeSettings {
  readonly show: (screen: Screen) => void;
  /** Aborted when the page goes away: nothing more is asked or shown. */
  readonly signal: AbortSignal;
}

type Opened = OpenInput & {
  readonly publishableKey: string;
  readonly hostOrigin: string;
};

function post(hostOrigin: string, message: CheckoutMessage): void {
  window.parent.postMessage(fromCheckoutPage(message), hostOrigin);
}

/** Tells the SDK the page is listening, and runs the checkout it asks for. */
export function openCheckout(input: OpenInput): void {
  const { publishableKey, hostOrigin, show, signal } = input;
  if (!publishableKey || !hostOrigin || window.parent === window) {
    console.warn(
      `${LOG_PREFIX} The checkout page must be opened by paybridge.js.`,
    );
    show({ view: { kind: 'notOpened' }, language: 'en', look: {} });
    return;
  }
  const opened: Opened = { ...input, publishableKey, hostOrigin };
  const api = checkoutApi({ apiUrl: input.apiUrl, publishableKey, hostOrigin });
  let started = false;
  window.addEventListener(
    'message',
    (event) => {
      const message = readSdkMessage(event, {
        origin: hostOrigin,
        source: window.parent,
      });
      if (!message || started) return;
      started = true;
      void new Checkout(api, message, opened).start();
    },
    { signal },
  );
  // Keys pressed in this iframe never reach the host page, whose SDK closes the
  // window on Escape: ask it to. An Escape that ends an IME composition is not one.
  window.addEventListener(
    'keydown',
    (event) => {
      if (
        event.key === 'Escape' &&
        !event.isComposing &&
        !event.defaultPrevented
      ) {
        post(hostOrigin, { type: 'close' });
      }
    },
    { signal },
  );
  show({ view: { kind: 'loading' }, language: 'en', look: {} });
  post(hostOrigin, { type: 'ready' });
}

/** The host page the SDK named, if it is on the host origin; else that origin's home page. */
function hostPageUrl(named: string | undefined, hostOrigin: string): string {
  return named && URL.canParse(named) && new URL(named).origin === hostOrigin
    ? named
    : `${hostOrigin}/`;
}

class Checkout {
  private language: Language;
  private payment: CheckoutPayment | null = null;
  private plan: PricingTablePlan | null = null;
  /** The Pricing Table's theme and main colour, for this page and the return page. */
  private look: Look = {};
  /** Says when to read the started Payment again, until it has ended. */
  private watch: PaymentWatch | undefined;
  private finished = false;
  /** The attempt the Customer is looking at; a failure of it sends them back to the choice. */
  private shownAttemptId: string | null = null;

  constructor(
    private readonly api: CheckoutApi,
    private readonly init: SdkMessage,
    private readonly page: Opened,
  ) {
    this.language = init.language;
    page.signal.addEventListener('abort', () => this.stop());
  }

  private get t() {
    return strings(this.language);
  }

  private show(view: CheckoutView): void {
    if (this.page.signal.aborted) return;
    this.page.show({ view, language: this.language, look: this.look });
  }

  private post(message: CheckoutMessage): void {
    post(this.page.hostOrigin, message);
  }

  async start(): Promise<void> {
    this.show({ kind: 'loading' });
    try {
      const table = await this.api.pricingTable(this.init.tableId);
      this.language = table.language;
      this.look = lookOf(table.theme, table.mainColor);
      const plan = table.plans.find((p) => p.id === this.init.planId);
      if (!plan) throw new CheckoutUnavailableError('PRICING_PLAN_NOT_FOUND');
      if (!plan.buyable) {
        throw new CheckoutUnavailableError(
          plan.unavailableReason ?? 'PRICING_PLAN_UNAVAILABLE',
        );
      }
      this.plan = plan;
      if (this.init.askEmail) {
        this.askEmail();
        return;
      }
      await this.startPayment();
    } catch (error) {
      this.fail(error);
    }
  }

  /** `data-ask-email`: the Customer's email comes first; nothing is started without a valid one. */
  private askEmail(notice: string | null = null, typed = ''): void {
    this.show({
      kind: 'email',
      header: this.header(),
      notice,
      typed,
      submit: (value) => this.submitEmail(value),
    });
  }

  private submitEmail(typed: string): boolean {
    const email = readEmail(typed);
    if (!email) {
      this.askEmail(this.t.emailInvalid, typed);
      return false;
    }
    void this.startPayment(email).catch((error: unknown) => {
      if (error instanceof CheckoutRequestError && error.status === 400) {
        this.askEmail(this.t.emailInvalid, typed);
      } else {
        this.fail(error);
      }
    });
    return true;
  }

  private async startPayment(customerEmail?: string): Promise<void> {
    const payment = await this.api.startPayment({
      pricingPlanId: this.plan!.id,
      sessionToken: checkoutSessionToken(() => window.localStorage),
      ...(this.init.customerReference
        ? { customerReference: this.init.customerReference }
        : {}),
      ...(customerEmail ? { customerEmail } : {}),
    });
    this.payment = payment;
    this.post({ type: 'payment', paymentId: payment.id });
    const attempt = payment.attempt;
    if (attempt && OPEN_ATTEMPT.has(attempt.status) && attempt.nextAction) {
      this.showAttempt(attempt);
    } else {
      this.showChoice();
    }
    void this.follow(payment);
  }

  private header(): Header {
    const payment = this.payment;
    const plan = this.plan!;
    return {
      name: payment?.pricingPlan?.name ?? plan.name,
      amount: payment?.amount ?? plan.amount,
      currency: payment?.currency ?? plan.currency,
    };
  }

  private showChoice(notice: string | null = null): void {
    this.shownAttemptId = null;
    this.show({
      kind: 'choice',
      header: this.header(),
      gateways: this.plan!.gateways,
      notice,
      choose: (gatewayId) => void this.choose(gatewayId),
    });
  }

  private async choose(gatewayId: string): Promise<void> {
    try {
      const { attempt, payment } = await this.api.startAttempt(
        this.payment!.id,
        {
          gatewayId,
          returnUrl: this.returnUrl(),
          returnContext: this.returnContext(),
        },
      );
      // A read may have told of the end meanwhile.
      if (this.finished) return;
      this.payment = payment;
      if (this.settle(payment)) return;
      if (attempt.status === 'FAILED' || !attempt.nextAction) {
        this.showChoice(this.t.attemptFailed);
        return;
      }
      this.showAttempt(attempt, true);
    } catch (error) {
      if (this.finished) return;
      if (error instanceof CheckoutUnavailableError) return this.fail(error);
      console.warn(`${LOG_PREFIX} Could not start the attempt.`, error);
      this.showChoice(this.t.tryAgainLater);
    }
  }

  /**
   * Where a redirect gateway sends the Customer back: the checkout app's
   * return page. The URL stays short; what the page needs to forward the
   * Customer afterwards travels as the attempt's return context.
   */
  private returnUrl(): string {
    return returnPageUrl(this.page.checkoutUrl, {
      paymentId: this.payment!.id,
      publishableKey: this.page.publishableKey,
      hostOrigin: this.page.hostOrigin,
      language: this.language,
      ...this.look,
    });
  }

  /** The host page the Customer started from and the snippet's URLs. */
  private returnContext(): ReturnContext {
    return {
      hostPageUrl: hostPageUrl(this.init.hostPageUrl, this.page.hostOrigin),
      successUrl: this.init.successUrl ?? null,
      cancelUrl: this.init.cancelUrl ?? null,
    };
  }

  /** `fresh`: the Customer just chose this gateway (a redirect then leaves at once). */
  private showAttempt(attempt: CheckoutAttempt, fresh = false): void {
    this.shownAttemptId = attempt.id;
    this.show({
      kind: 'attempt',
      header: this.header(),
      attempt,
      fresh,
      chooseAnother: () => this.showChoice(),
    });
  }

  /** Reads the Payment again whenever it is due, until the checkout is over. */
  private async follow(started: CheckoutPayment): Promise<void> {
    if (this.finished || this.page.signal.aborted) return;
    const watch = watchPayment({
      realtimeUrl: this.page.realtimeUrl,
      startRealtime: this.page.startRealtime,
      payment: started,
      read: () => this.api.payment(started.id),
    });
    this.watch = watch;
    while (!this.finished) {
      await watch.due();
      if (!this.finished) await this.refresh();
    }
  }

  private async refresh(): Promise<void> {
    try {
      const payment = await this.api.payment(this.payment!.id);
      // The attempt just started may have told of the end meanwhile.
      if (this.finished) return;
      this.payment = payment;
      if (this.settle(payment)) return;
      const attempt = payment.attempt;
      if (
        this.shownAttemptId &&
        attempt?.id === this.shownAttemptId &&
        !OPEN_ATTEMPT.has(attempt.status)
      ) {
        this.showChoice(this.t.attemptFailed);
      }
    } catch (error) {
      if (this.finished) return;
      if (error instanceof CheckoutUnavailableError) return this.fail(error);
      // A transient failure: keep polling.
    }
  }

  /** Shows the result once the Payment has ended; true if it has. */
  private settle(payment: CheckoutPayment): boolean {
    if (payment.status === 'PENDING') return false;
    this.stop();
    this.show({
      kind: 'result',
      status: payment.status,
      close: () => this.post({ type: 'close' }),
    });
    this.post(
      payment.status === 'SUCCEEDED'
        ? { type: 'success', paymentId: payment.id }
        : { type: 'cancel', paymentId: payment.id },
    );
    return true;
  }

  private fail(error: unknown): void {
    this.stop();
    const reason = failureReason(error);
    console.warn(
      `${LOG_PREFIX} Payment is not available right now. Reason: ${reason}`,
    );
    this.show({ kind: 'unavailable' });
    this.post({ type: 'error', paymentId: this.payment?.id ?? null, reason });
  }

  private stop(): void {
    this.finished = true;
    this.watch?.stop();
  }
}
