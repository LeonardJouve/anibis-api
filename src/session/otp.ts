// `X-App-Id` one-time token (WebCrypto, isomorphic). Reproduces the Android
// app's native `OtpNativeLib.generateOtp` (libndk.so); verified against 25
// on-device samples. RFC 4226-style dynamic truncation over HMAC-SHA-512:
//
//   timestep = ceil(millis / 60000)
//   suffix   = body === "" ? "" : int32(djb2(body))
//   key      = secret + path + suffix
//   message  = userAgent + appVersion + timestep
//   digest   = HMAC-SHA512(key, message)
//   offset   = digest[63] & 0x0f
//   token    = be_uint64(digest[offset..offset + 8]) & 0x7fffffffffffffff
//
// The server accepts neighbouring windows, so modest clock skew is tolerated.

/** Secret embedded (obfuscated) in libndk.so. */
const OTP_SECRET = "Zw95jQNpGA4m1Vz2qHaBcX8i3K73veRp1uD92GxO10Yd8";
const WINDOW_MS = 60_000;
const DJB2_SEED = 0x23b1; // non-standard; the usual djb2 seed is 5381
const INT64_MAX = 0x7fffffffffffffffn;

export interface OtpInput {
  /** Exact `User-Agent` header value sent. */
  userAgent: string;
  /** Exact `X-App-Version` header value sent. */
  appVersion: string;
  /** Path as the server sees it, query included (e.g. `/v10/graphql`). */
  path: string;
  /** Exact request body (`""` for bodyless requests). */
  body: string;
  /** UTC time in milliseconds. Default: `Date.now()`. */
  millis?: number;
}

/** djb2 hash (`h * 33 + byte`) as a signed int32. */
function djb2(bytes: Uint8Array): number {
  let hash = DJB2_SEED;
  for (const b of bytes) hash = (Math.imul(hash, 33) + b) | 0;
  return hash;
}

/** WebCrypto's SubtleCrypto. Node 18 has no global `crypto`, so fall back to
 *  the built-in module there. */
async function getSubtle(): Promise<SubtleCrypto> {
  const c: Crypto | undefined = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.subtle) return c.subtle;
  const { webcrypto } = await import("node:crypto");
  return webcrypto.subtle as SubtleCrypto;
}

/** Compute the `X-App-Id` token (a decimal string) for a request. */
export async function generateAppId(input: OtpInput): Promise<string> {
  const { userAgent, appVersion, path, body, millis = Date.now() } = input;
  const encoder = new TextEncoder();
  const timestep = Math.ceil(millis / WINDOW_MS);
  const suffix = body ? djb2(encoder.encode(body)) : "";

  const subtle = await getSubtle();
  const key = await subtle.importKey(
    "raw",
    encoder.encode(`${OTP_SECRET}${path}${suffix}`),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const digest = new DataView(
    await subtle.sign(
      "HMAC",
      key,
      encoder.encode(`${userAgent}${appVersion}${timestep}`),
    ),
  );

  const offset = digest.getUint8(digest.byteLength - 1) & 0x0f;
  return (digest.getBigUint64(offset) & INT64_MAX).toString();
}
