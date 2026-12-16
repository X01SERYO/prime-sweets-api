export const FINAL_CONSUMER = {
  documentType: 'CC',
  documentNumber: '222222222222',
  name: 'CONSUMIDOR FINAL'
} as const;

export function isFinalConsumer(documentType: string, documentNumber: string): boolean {
  return documentType === FINAL_CONSUMER.documentType && documentNumber === FINAL_CONSUMER.documentNumber;
}
