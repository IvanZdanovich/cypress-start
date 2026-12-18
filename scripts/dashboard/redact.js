/**
 * Removes credentials from text that a dashboard shares: Bearer tokens and JWTs, including a JWT that an error
 * signature cut short.
 */

const BEARER_TOKEN_RE = /\bBearer\s+[a-z0-9._~+/=-]+/gi;
// A header segment followed by at least one more segment, or cut off at the end of the text.
const JWT_RE = /\beyJ[\w-]{10,}(?:\.[\w.-]*|$)/g;

function redactSensitiveText(text) {
  if (typeof text !== 'string' || !text) return text || '';
  // Embedded screenshots are base64, where a match would only be chance and would break the image.
  if (text.startsWith('data:')) return text;
  return text.replaceAll(BEARER_TOKEN_RE, 'Bearer [REDACTED]').replaceAll(JWT_RE, '[REDACTED_JWT]');
}

/** A copy of a JSON value with every string in it redacted, so a field added to the model later is covered too. */
function redactDeep(value) {
  if (typeof value === 'string') return redactSensitiveText(value);
  if (Array.isArray(value)) return value.map(redactDeep);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, redactDeep(entry)]));
  return value;
}

module.exports = { redactSensitiveText, redactDeep };
