export class ApiError extends Error {
  status: number;
  code: string;
  headers: Record<string, string>;
  /** Extra body fields (T-PD-17: `signature`, `unmatched_fee`). Never overrides code or message. */
  details: Record<string, unknown>;
  constructor(status: number, code: string, message: string, headers: Record<string, string> = {}, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
    this.details = details;
  }
}
