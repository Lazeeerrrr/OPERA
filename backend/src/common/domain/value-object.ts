/**
 * Базовый класс value-object (DDD).
 * Сравнение по структуре, неизменяемость гарантируется на уровне ts.
 */
export abstract class ValueObject<TProps extends Record<string, unknown>> {
  protected readonly props: Readonly<TProps>;

  protected constructor(props: TProps) {
    this.props = Object.freeze({ ...props });
  }

  equals(other?: ValueObject<TProps>): boolean {
    if (!other) return false;
    if (this === other) return true;
    return JSON.stringify(this.props) === JSON.stringify(other.props);
  }

  toJSON(): TProps {
    return this.props;
  }
}
