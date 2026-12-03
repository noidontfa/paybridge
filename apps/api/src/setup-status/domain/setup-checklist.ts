import type { TestGatewayStatus } from '../../payment-core/port/test-gateway-status.js';

// The checklist an Agent key reads: what Embedded Checkout in Test Mode needs,
// which of it is there, and who can add what is not. It decides nothing about
// what is allowed; each fact comes from the module that owns it.

/** What the Pricing Tables show: whether a Customer could pay for any of it. */
export type PricingTablesState =
  'NONE' | 'SELLABLE' | 'NO_GATEWAY_AVAILABLE' | 'NO_ACTIVE_PRICING_PLAN';

export interface SetupFacts {
  readonly testGateway: TestGatewayStatus;
  readonly hasActivePricingPlan: boolean;
  readonly pricingTables: PricingTablesState;
  readonly hasActivePublishableKey: boolean;
  readonly hasEnabledWebhookEndpoint: boolean;
}

export type SetupStepName =
  | 'TEST_GATEWAY'
  | 'PRICING_PLAN'
  | 'PRICING_TABLE'
  | 'PUBLISHABLE_KEY'
  | 'WEBHOOK_ENDPOINT';

export interface SetupStep {
  readonly step: SetupStepName;
  readonly title: string;
  readonly done: boolean;
  /** The next action is a person's: an Agent key cannot take it. */
  readonly needsPersonInConsole: boolean;
  /** Null once the step is done. */
  readonly nextAction: string | null;
}

export type ConsoleOnlyTask =
  'GATEWAY_CONNECTION' | 'GO_LIVE' | 'API_KEYS' | 'RESOLVE_REVIEW';

/** What an Agent key can never do, whatever is set up (ADR 0013). */
export const ONLY_IN_CONSOLE: readonly {
  readonly task: ConsoleOnlyTask;
  readonly description: string;
}[] = [
  {
    task: 'GATEWAY_CONNECTION',
    description:
      "Connecting, enabling or changing a Gateway Connection, the Test Gateway's included, needs a person in the Console.",
  },
  {
    task: 'GO_LIVE',
    description:
      'Going Live, including copying a Pricing Plan to Live, needs a person in the Console.',
  },
  {
    task: 'API_KEYS',
    description:
      'Creating or revoking an API Key needs a person in the Console.',
  },
  {
    task: 'RESOLVE_REVIEW',
    description: 'Resolving a Review needs a person in the Console.',
  },
];

export interface NextStep {
  /** The first step that is not done; null when all are. */
  readonly step: SetupStepName | null;
  readonly needsPersonInConsole: boolean;
  readonly action: string;
}

export interface SetupChecklist {
  readonly complete: boolean;
  readonly steps: readonly SetupStep[];
  readonly next: NextStep;
}

/** What a step that is not done needs, and whether only a person can do it. */
interface Missing {
  readonly action: string;
  readonly needsPersonInConsole: boolean;
}

const byAgent = (action: string): Missing => ({
  action,
  needsPersonInConsole: false,
});

const byPerson = (action: string): Missing => ({
  action,
  needsPersonInConsole: true,
});

const IN_GATEWAY_CONNECTIONS =
  'in the Console, in Test Mode, under Settings, Gateway Connections';
const ENABLE_TEST_GATEWAY = `Ask a person to enable the Test Gateway Connection ${IN_GATEWAY_CONNECTIONS}. An Agent key cannot do this.`;
const CONNECT_TEST_GATEWAY = `Ask a person to connect the Test Gateway ${IN_GATEWAY_CONNECTIONS}. It needs no credentials. An Agent key cannot do this.`;

const ALL_SET =
  'Test Mode is set up. Read the Embedded Checkout snippet for a Pricing Table and a Publishable Key, paste it into your page, and pay with the Test Gateway to check it.';

function testGateway(status: TestGatewayStatus): Missing | null {
  if (status === 'ENABLED') return null;
  return byPerson(
    status === 'DISABLED' ? ENABLE_TEST_GATEWAY : CONNECT_TEST_GATEWAY,
  );
}

function pricingTable(facts: SetupFacts): Missing | null {
  switch (facts.pricingTables) {
    case 'SELLABLE':
      return null;
    case 'NONE':
      return byAgent('Create a Pricing Table from one to three Pricing Plans.');
    case 'NO_ACTIVE_PRICING_PLAN':
      return byAgent(
        'No Pricing Table shows an active Pricing Plan. Update a Pricing Table so that it holds one, or create a new Pricing Table.',
      );
    case 'NO_GATEWAY_AVAILABLE': {
      const found =
        'No Pricing Table shows a Pricing Plan that an enabled PaymentGateway can take.';
      return facts.testGateway === 'ENABLED'
        ? byAgent(
            `${found} Update the Pricing Plan so that it allows the Test Gateway.`,
          )
        : byPerson(`${found} See the Test Gateway Connection step.`);
    }
  }
}

function step(
  name: SetupStepName,
  title: string,
  missing: Missing | null,
): SetupStep {
  return {
    step: name,
    title,
    done: missing === null,
    needsPersonInConsole: missing?.needsPersonInConsole ?? false,
    nextAction: missing?.action ?? null,
  };
}

/** The steps, in the order to take them. */
export function setupChecklist(facts: SetupFacts): SetupChecklist {
  const steps = [
    step(
      'TEST_GATEWAY',
      'Test Gateway Connection',
      testGateway(facts.testGateway),
    ),
    step(
      'PRICING_PLAN',
      'Pricing Plan',
      facts.hasActivePricingPlan ? null : byAgent('Create a Pricing Plan.'),
    ),
    step('PRICING_TABLE', 'Pricing Table', pricingTable(facts)),
    step(
      'PUBLISHABLE_KEY',
      'Publishable Key',
      facts.hasActivePublishableKey
        ? null
        : byAgent(
            'Create a Publishable Key with the origins your site runs on.',
          ),
    ),
    step(
      'WEBHOOK_ENDPOINT',
      'Webhook Endpoint',
      facts.hasEnabledWebhookEndpoint
        ? null
        : byAgent(
            "Create a Webhook Endpoint with your system's URL and the kinds of Payment Event you want.",
          ),
    ),
  ];
  const first = steps.find((s) => !s.done);
  return {
    complete: first === undefined,
    steps,
    next: first
      ? {
          step: first.step,
          needsPersonInConsole: first.needsPersonInConsole,
          action: first.nextAction!,
        }
      : { step: null, needsPersonInConsole: false, action: ALL_SET },
  };
}
