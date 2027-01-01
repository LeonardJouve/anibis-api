import type { Impit } from "impit";
import type { FetchLike } from "./http";

/**
 * A {@link FetchLike} backed by [impit](https://npm.im/impit), which issues
 * requests with a real browser's TLS/HTTP fingerprint.
 *
 * tutti.ch's Cloudflare zone blocks Node's built-in `fetch` (undici) by its TLS
 * fingerprint — an HTTP 403 block page is returned before the request reaches
 * the API, regardless of headers, User-Agent, or the `X-App-Id` token. impit's
 * Chrome fingerprint is accepted, so the tutti client routes API requests
 * through it automatically on Node; see {@link TuttiClient}.
 *
 * impit is a native (N-API) module, so it is loaded lazily and only once: a
 * browser build, or any caller that injects its own `fetch`, never pulls it in.
 */
let client: Promise<Impit> | undefined;

function getClient(): Promise<Impit> {
  if (!client) {
    client = import("impit").then(
      ({ Impit }) => new Impit({ browser: "chrome" }),
    );
  }
  return client;
}

export const impitFetch: FetchLike = async (input, init = {}) => {
  const impit = await getClient();
  // Wrap in a Request so impit's narrowly-typed `method` accepts our string.
  return impit.fetch(new Request(input, init));
};
