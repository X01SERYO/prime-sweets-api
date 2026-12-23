export type MethodTotal = {
  code: string;
  name: string;
  total: number;
};

export type RouteAccountingDay = {
  date: string;
  sold: number;
  profit: number;
};

export type CounterAccountingDay = {
  date: string;
  sold: number;
  profit: number;
  cashSold: number;
  byMethod: MethodTotal[];
};

export interface AccountingSalesQuery {
  routeDays(from: string, to: string): Promise<RouteAccountingDay[]>;
  counterDays(dates: string[]): Promise<CounterAccountingDay[]>;
}
