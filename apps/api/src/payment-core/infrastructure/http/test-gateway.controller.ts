import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../common/filters/error-response.dto.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { Public } from '../../../identity/port/index.js';
import {
  SettleTestGatewayAttempt,
  ShowTestGatewayAttempt,
  type SettledTestAttempt,
  type TestGatewayAttemptView,
} from '../../application/use-cases/test-gateway.js';
import {
  TestGatewayOutcomeBodyDto,
  testGatewayOutcomeSchema,
  type TestGatewayOutcomeBody,
} from './schemas/test-gateway-outcome.schema.js';

/**
 * The Test Gateway's simulator (ADR 0012), called by the checkout app's
 * simulator page. Public: the Attempt Key in the link is the only credential,
 * which is accepted because no money moves in Test Mode. Only Test Mode
 * attempts at the Test Gateway are found here.
 */
@ApiTags('test-gateway')
@Public()
@Controller('test-gateway/attempts/:attemptKey')
export class TestGatewayController {
  constructor(
    @Inject(ShowTestGatewayAttempt)
    private readonly show: ShowTestGatewayAttempt,
    @Inject(SettleTestGatewayAttempt)
    private readonly settle: SettleTestGatewayAttempt,
  ) {}

  @Get()
  @ApiOperation({ summary: 'What the simulator page shows for a Test attempt' })
  @ApiOkResponse({
    description: 'The attempt, its Amount and whether it is open',
  })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  get(
    @Param('attemptKey', new ParseUUIDPipe()) attemptKey: string,
  ): Promise<TestGatewayAttemptView> {
    return this.show.execute(attemptKey);
  }

  @Post('outcome')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Choose how a Test attempt ends',
    description:
      'Records the outcome at the Test Gateway, which then sends PayBridge a signed Callback through the normal intake.',
  })
  @ApiBody({ type: TestGatewayOutcomeBodyDto })
  @ApiOkResponse({ description: 'The outcome the Callback reported' })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description:
      'PAID_LATE on an open attempt, or another outcome on a closed one',
  })
  choose(
    @Param('attemptKey', new ParseUUIDPipe()) attemptKey: string,
    @Body(new ZodValidationPipe(testGatewayOutcomeSchema))
    body: TestGatewayOutcomeBody,
  ): Promise<SettledTestAttempt> {
    return this.settle.execute({ attemptKey, ...body });
  }
}
