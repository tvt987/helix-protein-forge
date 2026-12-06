/**
 * TVT Wave 13 — Deterministic Replay & Proof Bundle Codec (< 4 kB gz)
 * URL-safe Base64URL replay bundle (`?replay=<token>`): bit-exact SplitMix32 + FNV-1a
 * fingerprint, integer-micro canonical JSON (bit-identical across Node 22 / Python 3 / .NET 10),
 * strict canonical wire + schema + prototype-pollution defense, and constant-time WebCrypto SHA-256.
 */

export type ReplayParamValue = number | boolean | string;
export interface ReplayEvent { readonly frame: number; readonly action: string; readonly value: number; }
export interface ReplayBundleInput {
  readonly appId: string;
  readonly seed: number;
  readonly stepCount: number;
  readonly params?: Readonly<Record<string, ReplayParamValue>>;
  readonly events?: readonly ReplayEvent[];
}
export interface CanonicalReplayPayload {
  readonly appId: string;
  readonly events: readonly ReplayEvent[];
  readonly params: Record<string, ReplayParamValue>;
  readonly prngCheck: string;
  readonly seed: number;
  readonly stepCount: number;
  readonly v: 1;
}
export interface ReplayDecodeResult {
  readonly valid: boolean;
  readonly reason: string;
  readonly payload: CanonicalReplayPayload | null;
  readonly digestHex: string | null;
  readonly rejectedKeys: readonly string[];
}

const DOMAIN_PREFIX = 'TVT-REPLAY-V1\n';
const MAX_TOKEN_LEN = 4096;
const APP_ID_RE = /^[a-z0-9-]{2,48}$/;
const PARAM_KEY_RE = /^[a-zA-Z0-9_.-]{1,40}$/;
const ACTION_RE = /^[a-zA-Z0-9_.:-]{1,32}$/;
const HEX8_RE = /^[0-9a-f]{8}$/;
const HEX64_RE = /^[0-9a-f]{64}$/;
const B64URL_RE = /^[A-Za-z0-9_-]+$/;

export function splitMix32Next(state: number): [number, number] {
  const s = (state + 0x9e3779b9) >>> 0;
  let z = Math.imul(s ^ (s >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  return [s, (z ^ (z >>> 16)) >>> 0];
}

export function computePrngFingerprint(seed: number, draws = 16): string {
  let state = (typeof seed === 'number' && Number.isFinite(seed) ? Math.trunc(seed) : 0) >>> 0;
  let hash = 0x811c9dc5 >>> 0;
  const n = typeof draws === 'number' && Number.isFinite(draws) ? Math.max(1, Math.min(1024, Math.trunc(draws))) : 16;
  for (let i = 0; i < n; i++) {
    const [nextState, u] = splitMix32Next(state);
    state = nextState;
    hash = Math.imul(hash ^ u, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function normalizeNumber(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1e9) return null;
  const micro = Math.round(v * 1_000_000);
  return micro === 0 ? 0 : micro / 1_000_000;
}

export function formatCanonicalNumber(v: number): string {
  const micro = Math.round(v * 1_000_000);
  if (micro === 0) return '0';
  const sign = micro < 0 ? '-' : '', abs = Math.abs(micro);
  const whole = Math.trunc(abs / 1_000_000), frac = abs % 1_000_000;
  return frac === 0 ? `${sign}${whole}` : `${sign}${whole}.${String(frac).padStart(6, '0').replace(/0+$/, '')}`;
}

const normalizeExactUint = (v: unknown, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v >>> 0 : null;

const isForbiddenKey = (k: string): boolean => k === '__proto__' || k === 'constructor' || k === 'prototype';

export function normalizeReplayPayload(input: ReplayBundleInput): CanonicalReplayPayload {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('INVALID_INPUT');
  if (typeof input.appId !== 'string' || !APP_ID_RE.test(input.appId)) throw new Error('INVALID_APP_ID');
  const seed = normalizeExactUint(input.seed, 0xffffffff);
  if (seed === null) throw new Error('INVALID_SEED');
  const stepCount = normalizeExactUint(input.stepCount, 1_000_000);
  if (stepCount === null) throw new Error('INVALID_STEP_COUNT');

  const params: Record<string, ReplayParamValue> = Object.create(null);
  if (input.params !== undefined) {
    if (!input.params || typeof input.params !== 'object' || Array.isArray(input.params)) throw new Error('INVALID_PARAMS');
    const keys = Object.keys(input.params).sort();
    if (keys.length > 32) throw new Error('TOO_MANY_PARAMS');
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i], raw = input.params[k];
      if (isForbiddenKey(k) || !PARAM_KEY_RE.test(k)) throw new Error(`INVALID_PARAM_KEY_${k}`);
      if (typeof raw === 'boolean') params[k] = raw;
      else if (typeof raw === 'string') {
        if (raw.length > 128) throw new Error(`PARAM_STRING_TOO_LONG_${k}`);
        params[k] = raw;
      } else {
        const num = normalizeNumber(raw);
        if (num === null) throw new Error(`INVALID_PARAM_VALUE_${k}`);
        params[k] = num;
      }
    }
  }

  const events: ReplayEvent[] = [];
  if (input.events !== undefined) {
    if (!Array.isArray(input.events) || input.events.length > 64) throw new Error('INVALID_EVENTS');
    for (let i = 0; i < input.events.length; i++) {
      const ev = input.events[i];
      if (!ev || typeof ev !== 'object' || Array.isArray(ev)) throw new Error('INVALID_EVENT_ITEM');
      if (Object.keys(ev).length !== 3) throw new Error('EXTRA_EVENT_KEYS');
      const frame = normalizeExactUint(ev.frame, 1_000_000);
      const val = normalizeNumber(ev.value);
      if (frame === null) throw new Error('INVALID_EVENT_FRAME');
      if (typeof ev.action !== 'string' || !ACTION_RE.test(ev.action)) throw new Error('INVALID_EVENT_ACTION');
      if (val === null) throw new Error('INVALID_EVENT_VALUE');
      events.push({ frame, action: ev.action, value: val });
    }
  }
  return { appId: input.appId, events, params, prngCheck: computePrngFingerprint(seed), seed, stepCount, v: 1 };
}

export function canonicalizePayloadJson(p: CanonicalReplayPayload): string {
  const paramsJson = Object.keys(p.params)
    .sort()
    .map((k) => {
      const val = p.params[k];
      return `${JSON.stringify(k)}:${typeof val === 'number' ? formatCanonicalNumber(val) : JSON.stringify(val)}`;
    })
    .join(',');
  const eventsJson = p.events
    .map((e) => `{"action":${JSON.stringify(e.action)},"frame":${e.frame},"value":${formatCanonicalNumber(e.value)}}`)
    .join(',');
  return `{"appId":${JSON.stringify(p.appId)},"events":[${eventsJson}],"params":{${paramsJson}},"prngCheck":${JSON.stringify(p.prngCheck)},"seed":${p.seed},"stepCount":${p.stepCount},"v":1}`;
}

export async function sha256Hex(utf8Text: string): Promise<string> {
  const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : undefined;
  if (!subtle || typeof subtle.digest !== 'function') throw new Error('WEBCRYPTO_UNAVAILABLE');
  const view = new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(utf8Text)));
  let hex = '';
  for (let i = 0; i < view.length; i++) hex += view[i].toString(16).padStart(2, '0');
  return hex;
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function utf8ToBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(token: string): string | null {
  if (typeof token !== 'string' || token.length === 0 || token.length > MAX_TOKEN_LEN) return null;
  if (token.length % 4 === 1 || !B64URL_RE.test(token)) return null;
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (token.length % 4)) % 4);
  try {
    const bin = atob(padded), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return utf8ToBase64Url(decoded) === token ? decoded : null;
  } catch {
    return null;
  }
}

export async function encodeReplayToken(
  input: ReplayBundleInput,
): Promise<{ token: string; digestHex: string; canonicalJson: string; payload: CanonicalReplayPayload }> {
  const payload = normalizeReplayPayload(input);
  const canonicalJson = canonicalizePayloadJson(payload);
  const digestHex = await sha256Hex(DOMAIN_PREFIX + canonicalJson);
  const token = utf8ToBase64Url(`{"p":${canonicalJson},"s":"${digestHex}"}`);
  if (token.length > MAX_TOKEN_LEN) throw new Error('REPLAY_TOKEN_TOO_LARGE');
  return { token, digestHex, canonicalJson, payload };
}

export async function decodeAndVerifyReplayToken(token: string): Promise<ReplayDecodeResult> {
  const fail = (reason: string, rejectedKeys: string[] = []): ReplayDecodeResult => ({
    valid: false, reason, payload: null, digestHex: null, rejectedKeys,
  });
  const rawJson = base64UrlToUtf8(token);
  if (!rawJson) return fail('INVALID_BASE64URL_OR_UTF8');

  const rejectedKeys: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson, (key, value) => (isForbiddenKey(key) ? (rejectedKeys.push(key), undefined) : value));
  } catch {
    return fail('INVALID_JSON');
  }
  if (rejectedKeys.length > 0) return fail('PROTOTYPE_POLLUTION_BLOCKED', rejectedKeys);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fail('NON_OBJECT_ENVELOPE');

  const env = parsed as Record<string, unknown>;
  if (Object.keys(env).length !== 2) return fail('UNEXPECTED_ENVELOPE_KEYS');
  if (typeof env.s !== 'string' || !HEX64_RE.test(env.s)) return fail('INVALID_DIGEST_FORMAT');
  if (!env.p || typeof env.p !== 'object' || Array.isArray(env.p)) return fail('MISSING_PAYLOAD');

  const rawP = env.p as Record<string, unknown>;
  if (Object.keys(rawP).length !== 7) return fail('UNEXPECTED_PAYLOAD_KEYS');
  if (rawP.v !== 1) return fail('UNSUPPORTED_VERSION');
  if (typeof rawP.prngCheck !== 'string' || !HEX8_RE.test(rawP.prngCheck)) return fail('INVALID_PRNG_CHECK');

  let normalized: CanonicalReplayPayload;
  try {
    normalized = normalizeReplayPayload(rawP as unknown as ReplayBundleInput);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'SCHEMA_VALIDATION_FAILED');
  }
  if (!timingSafeHexEqual(rawP.prngCheck, normalized.prngCheck)) return fail('PRNG_FINGERPRINT_MISMATCH');

  const canonicalJson = canonicalizePayloadJson(normalized);
  const expectedDigest = await sha256Hex(DOMAIN_PREFIX + canonicalJson);
  if (!timingSafeHexEqual(env.s, expectedDigest)) return fail('SHA256_TAMPER_DETECTED');

  if (rawJson !== `{"p":${canonicalJson},"s":"${expectedDigest}"}`) {
    return fail('NON_CANONICAL_WIRE_ENVELOPE');
  }
  return { valid: true, reason: 'OK', payload: normalized, digestHex: expectedDigest, rejectedKeys: [] };
}
