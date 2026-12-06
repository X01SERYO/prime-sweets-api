export type PaymentMethodRecord = {
  id: string;
  code: string;
  name: string;
};

export interface PaymentMethodRepository {
  listActive(): Promise<PaymentMethodRecord[]>;
  findActiveById(id: string): Promise<PaymentMethodRecord | null>;
  findActiveByCode(code: string): Promise<PaymentMethodRecord | null>;
}
