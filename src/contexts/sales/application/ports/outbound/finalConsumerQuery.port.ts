export interface FinalConsumerQuery {
  customerId(): Promise<string | null>;
}
