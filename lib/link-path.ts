import {
  MAX_LINK_PATH_LENGTH,
  normalizeLinkPath,
  normalizeLinkPrefix,
  linkPathIssue,
} from '../packages/contracts/index.mjs';
import type { MessageKey } from './i18n/messages';

export { MAX_LINK_PATH_LENGTH, normalizeLinkPath, normalizeLinkPrefix };

type LinkPathIssue = NonNullable<ReturnType<typeof linkPathIssue>>;

// Validators return message keys; callers translate them or pick the English text.
const pathMessages: Record<LinkPathIssue, MessageKey> = {
  required: 'validation.pathRequired',
  length: 'validation.pathTooLong',
  dot_segments: 'validation.pathDotDot',
  double_slash: 'validation.pathDoubleSlash',
  query_fragment: 'validation.pathQueryHash',
};
const prefixMessages: Record<Exclude<LinkPathIssue, 'required'>, MessageKey> = {
  length: 'validation.prefixTooLong',
  dot_segments: 'validation.prefixDotDot',
  double_slash: 'validation.prefixDoubleSlash',
  query_fragment: 'validation.prefixQueryHash',
};

export function getLinkPathError(input: string): MessageKey | '' {
  const issue = linkPathIssue(input);
  return issue ? pathMessages[issue] : '';
}

export function getLinkPrefixError(input: string): MessageKey | '' {
  const issue = linkPathIssue(input, { prefix: true });
  return issue && issue !== 'required' ? prefixMessages[issue] : '';
}
export function encodeLinkPath(input: string): string {
  return normalizeLinkPath(input).split('/').map(encodeURIComponent).join('/');
}

export function buildShortUrl(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/+$/, '');
  const encodedPath = encodeLinkPath(path);
  return base && encodedPath ? `${base}/${encodedPath}` : '';
}

export function getLinkTarget(record: {
  targetUrl?: string;
  targetBaseUrl?: string;
  targetPath?: string;
}): string {
  return record.targetUrl || `${record.targetBaseUrl ?? ''}${record.targetPath ?? ''}`;
}
