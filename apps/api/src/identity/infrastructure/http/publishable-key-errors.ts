import { HttpStatus } from '@nestjs/common';
import { errorRule, type ErrorRule } from '../../../common/http/map-errors.js';
import {
  InvalidAllowedOriginsError,
  InvalidPublishableKeyLabelError,
  PublishableKeyNotFoundError,
  PublishableKeyRevokedError,
} from '../../domain/entities/publishable-key.js';

/** How Publishable Key errors are answered, in the Console and to agents. */
export const PUBLISHABLE_KEY_ERROR_RULES: readonly ErrorRule[] = [
  errorRule({
    error: InvalidPublishableKeyLabelError,
    status: HttpStatus.BAD_REQUEST,
    code: 'INVALID_PUBLISHABLE_KEY_LABEL',
  }),
  errorRule({
    error: InvalidAllowedOriginsError,
    status: HttpStatus.BAD_REQUEST,
    code: 'INVALID_ALLOWED_ORIGINS',
  }),
  errorRule({
    error: PublishableKeyNotFoundError,
    status: HttpStatus.NOT_FOUND,
    code: 'PUBLISHABLE_KEY_NOT_FOUND',
  }),
  errorRule({
    error: PublishableKeyRevokedError,
    status: HttpStatus.CONFLICT,
    code: 'PUBLISHABLE_KEY_REVOKED',
  }),
];
