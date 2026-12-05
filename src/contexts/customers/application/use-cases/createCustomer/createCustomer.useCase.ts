import { IdGenerator } from '@/shared/application/ports/idGenerator';
import { Result } from '@/shared/application/result/result';
import { Customer, CustomerPrimitives } from '@/contexts/customers/domain/entities/customer';
import { CustomerRepository } from '@/contexts/customers/application/ports/outbound/customer.repository';
import { CustomerAlreadyExistsError } from '@/contexts/customers/domain/errors/customerAlreadyExists.error';
import { CustomerNameExistsError } from '@/contexts/customers/domain/errors/customerNameExists.error';
import { InvalidCustomerError } from '@/contexts/customers/domain/errors/invalidCustomer.error';
import { CreateCustomerDto } from '@/contexts/customers/application/dto/createCustomer.dto';

export class CreateCustomerUseCase {
  constructor(
    private readonly customerRepository: CustomerRepository,
    private readonly ids: IdGenerator
  ) {}

  async run(dto: CreateCustomerDto): Promise<Result<CustomerPrimitives>> {
    if (!dto.documentType || !dto.documentType.trim()) {
      return Result.fail(new InvalidCustomerError('Customer document type cannot be empty'));
    }
    if (!dto.documentNumber || !dto.documentNumber.trim()) {
      return Result.fail(new InvalidCustomerError('Customer document number cannot be empty'));
    }
    if (!dto.name || !dto.name.trim()) {
      return Result.fail(new InvalidCustomerError('Customer name cannot be empty'));
    }

    const docType = dto.documentType.trim();
    const docNumber = dto.documentNumber.trim();

    const existing = await this.customerRepository.findByDocument(docType, docNumber);
    if (existing) {
      return Result.fail(new CustomerAlreadyExistsError(docNumber));
    }
    const sameName = await this.customerRepository.findByName(dto.name);
    if (sameName) {
      return Result.fail(new CustomerNameExistsError(sameName.id));
    }

    const customer = Customer.create({
      id: this.ids.next(),
      documentType: docType,
      documentNumber: docNumber,
      name: dto.name.trim(),
      phone: dto.phone,
      email: dto.email,
      address: dto.address
    });

    try {
      await this.customerRepository.save(customer);
    } catch (error) {
      if (error instanceof CustomerAlreadyExistsError) {
        return Result.fail(error);
      }
      throw error;
    }

    return Result.ok(customer.toPrimitives());
  }
}
