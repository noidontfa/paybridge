import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { z } from 'zod';
import { TEST_OUTCOMES } from '../../../application/use-cases/test-gateway.js';
import { NORMALIZED_STATUSES } from '../../../port/normalized-outcome.js';

/**
 * Body of `POST /test-gateway/attempts/:attemptKey/outcome` (the simulator
 * page) and `POST /test-attempts/:attemptKey/outcome` (the API, Test API Key).
 */
export const testGatewayOutcomeSchema = z.object({
  outcome: z.enum(TEST_OUTCOMES),
  /** Only for PAID_DIFFERENT_AMOUNT. */
  amount: z
    .string()
    .regex(/^\d{1,15}$/, 'must be a whole number of dong')
    .optional(),
});

export type TestGatewayOutcomeBody = z.output<typeof testGatewayOutcomeSchema>;

/** OpenAPI description of the body. Validation uses `testGatewayOutcomeSchema`. */
export class TestGatewayOutcomeBodyDto {
  @ApiProperty({
    enum: TEST_OUTCOMES,
    description:
      'How the attempt ends. PAID_LATE is for an attempt that is already closed (a Late Success); the others for an open one.',
  })
  outcome: string;

  @ApiPropertyOptional({
    example: '100000',
    description:
      "For PAID_DIFFERENT_AMOUNT: the Amount paid. Default: one dong less than the Payment's Amount.",
  })
  amount?: string;
}

/** OpenAPI description of a settled Test Gateway attempt. */
export class SettledTestAttemptDto {
  @ApiProperty({ format: 'uuid' })
  attemptKey: string;

  @ApiProperty({ enum: TEST_OUTCOMES })
  outcome: string;

  @ApiProperty({
    enum: NORMALIZED_STATUSES,
    description: 'The status the Test Gateway Callback reported',
  })
  status: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '150000',
    description: 'The Amount the Callback reported as paid; null if none',
  })
  amount: string | null;
}
