export type ClosingRecord = {
  id: string;
  closedAt: Date;
  closedBy: string;
  cashTracked: boolean;
  dates: string[];
};

export interface ClosingQuery {
  touching(from: string, to: string): Promise<ClosingRecord[]>;
  findById(id: string): Promise<ClosingRecord | null>;
  previousTracked(closing: ClosingRecord): Promise<ClosingRecord | null>;
  oldestUnrecordedTracked(): Promise<ClosingRecord | null>;
  latest(): Promise<ClosingRecord | null>;
}
