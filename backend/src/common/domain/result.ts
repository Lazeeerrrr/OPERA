/**
 * Тип Result для возврата ошибок без throw (Railway Oriented Programming).
 */
export class Result<T, E = string> {
  private constructor(
    private readonly _ok: boolean,
    private readonly _value?: T,
    private readonly _error?: E,
  ) {}

  static ok<T, E = string>(value: T): Result<T, E> {
    return new Result<T, E>(true, value);
  }

  static fail<T, E = string>(error: E): Result<T, E> {
    return new Result<T, E>(false, undefined, error);
  }

  isOk(): boolean {
    return this._ok;
  }

  isFail(): boolean {
    return !this._ok;
  }

  getValue(): T {
    if (!this._ok || this._value === undefined) {
      throw new Error('Result is failure; cannot get value');
    }
    return this._value;
  }

  getError(): E {
    if (this._ok || this._error === undefined) {
      throw new Error('Result is success; no error');
    }
    return this._error;
  }
}
