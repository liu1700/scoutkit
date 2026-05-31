/** Base class for every error scoutkit throws. Catch this to catch them all. */
export class ScoutkitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/**
 * Thrown when a client is called but its credential is not configured (neither
 * in the environment / `.env` nor via `configure()`).
 */
export class MissingKeyError extends ScoutkitError {
  constructor(
    public readonly envVar: string,
    public readonly configKey: string,
  ) {
    super(
      `Missing credential. Set ${envVar} in your environment or .env file, ` +
        `or pass { ${configKey} } to configure(). ` +
        `See .env.example for all supported keys.`,
    );
  }
}

/** Thrown when an upstream API returns a non-2xx response. */
export class ApiError extends ScoutkitError {
  constructor(
    public readonly provider: string,
    public readonly status: number,
    public readonly statusText: string,
    public readonly body: string,
  ) {
    super(
      `${provider} API error: ${status} ${statusText}` +
        (body ? ` — ${body.slice(0, 300)}` : ""),
    );
  }
}
