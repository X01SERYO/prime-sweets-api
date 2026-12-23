export class CounterClosing {
  private constructor(
    readonly id: string,
    readonly closedAt: Date,
    readonly closedBy: string,
    readonly cashTracked: boolean
  ) {}

  static create(id: string, closedBy: string, closedAt: Date): CounterClosing {
    return new CounterClosing(id, closedAt, closedBy, true);
  }

  static rehydrate(id: string, closedAt: Date, closedBy: string, cashTracked: boolean): CounterClosing {
    return new CounterClosing(id, closedAt, closedBy, cashTracked);
  }
}
