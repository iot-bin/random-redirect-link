import { targetUrlIssue, isSubdomainLength } from '../packages/contracts/index.mjs';
import type { MessageKey } from './i18n/messages';

type TargetUrlIssue = NonNullable<ReturnType<typeof targetUrlIssue>>;

// Validators return message keys; callers translate them or pick the English text.
const targetMessages: Record<TargetUrlIssue, MessageKey> = {
  type: 'validation.targetRequired',
  required: 'validation.targetRequired',
  length: 'validation.targetTooLong',
  invalid: 'validation.targetInvalid',
  protocol: 'validation.targetProtocol',
  credentials: 'validation.targetCredentials',
  query_fragment: 'validation.targetQueryHash',
};

export function getTargetUrlError(value: string): MessageKey | '' {
  const issue = targetUrlIssue(value);
  return issue ? targetMessages[issue] : '';
}

export function getSubdomainLengthError(value: number): MessageKey | '' {
  return isSubdomainLength(value) ? '' : 'validation.subdomainLength';
}
