export class ServiceError extends Error {
  constructor(readonly status: 403 | 404 | 409 | 422 | 429 | 502 | 503, message: string) {
    super(message);
  }
}
