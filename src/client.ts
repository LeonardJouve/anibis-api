import { DEFAULT_OAUTH, type OAuthConfig, type RawFetch } from "./auth/login";
import { GraphQLTransport } from "./core/graphql";
import { type FetchLike, HttpClient } from "./core/http";
import { impitFetch } from "./core/impit-fetch";
import { runningOnNode } from "./core/util";
import { AccountResource } from "./resources/account";
import { CategoriesResource } from "./resources/categories";
import { ListingsResource } from "./resources/listings";
import { LocalitiesResource } from "./resources/localities";
import { MessagingResource } from "./resources/messaging";
import { ProfilesResource } from "./resources/profiles";
import { SuggestionsResource } from "./resources/suggestions";
import { SearchBuilder } from "./search/builder";
import { Session, type SessionOptions } from "./session/session";

export interface TuttiClientOptions extends SessionOptions {
  /** Default: https://api.tutti.ch */
  baseURL?: string;
  /** Default: v10 */
  apiVersion?: string;
  /** Inject a custom fetch (proxy, mocking). Default: global fetch. */
  fetch?: RawFetch;
  /** Override Auth0/OAuth parameters (client id, hosts, scope, …). */
  oauth?: Partial<OAuthConfig>;
  /** Provide a pre-built/restored session instead of the *Options fields. */
  session?: Session;
}

/**
 * Entry point. One instance = one session/account. Compose more accounts by
 * constructing more clients (optionally from `Session.fromJSON`).
 */
export class TuttiClient {
  readonly session: Session;
  private readonly transport: GraphQLTransport;

  readonly listings: ListingsResource;
  readonly localities: LocalitiesResource;
  readonly account: AccountResource;
  readonly messaging: MessagingResource;
  readonly categories: CategoriesResource;
  readonly profiles: ProfilesResource;
  readonly suggestions: SuggestionsResource;

  constructor(options: TuttiClientOptions = {}) {
    const injected = options.fetch;
    const globalFetch: RawFetch | undefined = globalThis.fetch;

    // The Auth0 login flow drives a browser-style redirect chain and needs a
    // full `fetch`. Node 18+ and browsers both provide one; otherwise the
    // caller must inject it.
    const loginFetch = injected ?? globalFetch;
    if (!loginFetch) {
      throw new Error(
        "No fetch available. Use Node 18+, a browser, or pass options.fetch.",
      );
    }

    // tutti's Cloudflare zone blocks Node's built-in fetch (undici) by its TLS
    // fingerprint, so on Node the API transport goes through impit instead.
    // Browsers keep their native fetch, which is not fingerprinted.
    const transportFetch: FetchLike =
      injected ?? (runningOnNode() ? impitFetch : loginFetch);

    this.session =
      options.session ??
      new Session({
        tuttiHash: options.tuttiHash,
        app: options.app,
        language: options.language,
        auth: options.auth,
      });

    const http = new HttpClient({
      baseURL: options.baseURL ?? "https://api.tutti.ch",
      apiVersion: options.apiVersion ?? "v10",
      session: this.session,
      fetch: transportFetch,
    });
    this.transport = new GraphQLTransport(http);

    const oauth: OAuthConfig = { ...DEFAULT_OAUTH, ...options.oauth };

    this.listings = new ListingsResource(this.transport, this.session);
    this.localities = new LocalitiesResource(this.transport);
    this.account = new AccountResource(http, this.session, loginFetch, oauth);
    this.messaging = new MessagingResource(http);
    this.categories = new CategoriesResource(this.transport);
    this.profiles = new ProfilesResource(this.transport, this.session);
    this.suggestions = new SuggestionsResource(this.transport, this.session);
  }

  /** Keyword/category/filter search. `search('sofa').category('furniture')...` */
  search(query?: string): SearchBuilder {
    return new SearchBuilder(this.transport, this.session, "query", query);
  }

  /** Browse a category by its opaque search token (from a prior result). */
  browse(token: string): SearchBuilder {
    return new SearchBuilder(this.transport, this.session, "token", token);
  }
}
