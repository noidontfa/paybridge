import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../common/filters/error-response.dto.js';
import { CurrentScope } from '../../../common/principal/caller.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import {
  SettleTestGatewayAttempt,
  type SettledTestAttempt,
} from '../../application/use-cases/test-gateway.js';
import type { OrganizationScope } from '../../domain/value-objects/organization-scope.js';
import {
  SettledTestAttemptDto,
  TestGatewayOutcomeBodyDto,
  testGatewayOutcomeSchema,
  type TestGatewayOutcomeBody,
} from './schemas/test-gateway-outcome.schema.js';

/**
 * Settles a Test Gateway attempt from an Organization's automated tests,
 * without a browser (ADR 0012). Part of the public payments API: the API Key
 * gives the Organization and must be a Test one. The outcome has exactly the
 * effects of choosing it on the simulator page.
 */
@ApiTags('test-gateway')
@Controller('test-attempts/:attemptKey')
export class TestAttemptsController {
  constructor(
    @Inject(SettleTestGatewayAttempt)
    private readonly settle: SettleTestGatewayAttempt,
  ) {}

  @Post('outcome')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Choose how a Test Gateway attempt ends (Test API Key only)',
    description:
      'For automated tests: sets the outcome of an attempt at the Test Gateway, exactly as the simulator page does. The Test Gateway records it and sends PayBridge a signed Callback through the normal path, so the Payment, Reviews and Webhooks follow as in Live. Accepted only with a Test API Key, and only for Test Gateway attempts of its Organization.',
  })
  @ApiParam({
    name: 'attemptKey',
    description: 'The attempt id returned when the attempt was started',
    format: 'uuid',
  })
  @ApiBody({ type: TestGatewayOutcomeBodyDto })
  @ApiOkResponse({
    type: SettledTestAttemptDto,
    description: 'The outcome the Callback reported',
  })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiUnauthorizedResponse({
    type: ErrorResponseDto,
    description: 'No valid API Key (a Publishable Key is not one)',
  })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'A Live API Key (`TEST_API_KEY_REQUIRED`)',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description:
      "No Test Gateway attempt of the key's Organization has this Attempt Key (`TEST_ATTEMPT_NOT_FOUND`)",
  })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description:
      'PAID_LATE on an open attempt, or another outcome on a closed one (`TEST_OUTCOME_NOT_ALLOWED`)',
  })
  choose(
    @CurrentScope() scope: OrganizationScope,
    @Param('attemptKey', new ParseUUIDPipe()) attemptKey: string,
    @Body(new ZodValidationPipe(testGatewayOutcomeSchema))
    body: TestGatewayOutcomeBody,
  ): Promise<SettledTestAttempt> {
    return this.settle.execute({ attemptKey, ...body }, scope);
  }
}
