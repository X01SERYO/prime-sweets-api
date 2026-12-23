import { ContainerBuilder, Reference } from 'node-dependency-injection';
import { TypeOrmSaleRepository } from '@/contexts/sales/adapters/outbound/persistence/repositories/typeOrmSale.repository';
import { TypeOrmInvoiceNumberAllocator } from '@/contexts/sales/adapters/outbound/persistence/repositories/typeOrmInvoiceNumberAllocator';
import { BusinessCalendarAdapter } from '@/apps/dependency-injection/acl/businessCalendar.adapter';
import { ColombianBusinessDateProvider } from '@/shared/application/services/colombianBusinessDate.provider';
import { CustomerCheckerAdapter } from '@/apps/dependency-injection/acl/customerChecker.adapter';
import { CatalogProductSnapshotAdapter } from '@/apps/dependency-injection/acl/catalogProductSnapshot.adapter';
import { CreateSaleUseCase } from '@/contexts/sales/application/use-cases/createSale/createSale.useCase';
import { AddSaleItemUseCase } from '@/contexts/sales/application/use-cases/addSaleItem/addSaleItem.useCase';
import { UpdateSaleItemQuantityUseCase } from '@/contexts/sales/application/use-cases/updateSaleItemQuantity/updateSaleItemQuantity.useCase';
import { UpdateSaleItemNameUseCase } from '@/contexts/sales/application/use-cases/updateSaleItemName/updateSaleItemName.useCase';
import { RemoveSaleItemUseCase } from '@/contexts/sales/application/use-cases/removeSaleItem/removeSaleItem.useCase';
import { ConfirmSaleUseCase } from '@/contexts/sales/application/use-cases/confirmSale/confirmSale.useCase';
import { ReopenSaleUseCase } from '@/contexts/sales/application/use-cases/reopenSale/reopenSale.useCase';
import { SetSaleDeliveryDateUseCase } from '@/contexts/sales/application/use-cases/setSaleDeliveryDate/setSaleDeliveryDate.useCase';
import { AssignSaleCustomerUseCase } from '@/contexts/sales/application/use-cases/assignSaleCustomer/assignSaleCustomer.useCase';
import { DeleteSaleUseCase } from '@/contexts/sales/application/use-cases/deleteSale/deleteSale.useCase';
import { VoidSaleUseCase } from '@/contexts/sales/application/use-cases/voidSale/voidSale.useCase';
import { GetSaleUseCase } from '@/contexts/sales/application/use-cases/getSale/getSale.useCase';
import { ListSalesUseCase } from '@/contexts/sales/application/use-cases/listSales/listSales.useCase';
import { ListPaymentMethodsUseCase } from '@/contexts/sales/application/use-cases/listPaymentMethods/listPaymentMethods.useCase';
import { TypeOrmPaymentMethodRepository } from '@/contexts/sales/adapters/outbound/persistence/repositories/typeOrmPaymentMethod.repository';
import { TypeOrmBusinessDayRepository } from '@/contexts/sales/adapters/outbound/persistence/repositories/typeOrmBusinessDay.repository';
import { TypeOrmCounterClosingRepository } from '@/contexts/sales/adapters/outbound/persistence/repositories/typeOrmCounterClosing.repository';
import { TypeOrmCounterExpenseRepository } from '@/contexts/sales/adapters/outbound/persistence/repositories/typeOrmCounterExpense.repository';
import { ExpenseSupplierAdapter } from '@/apps/dependency-injection/acl/expenseSupplier.adapter';
import { AddCounterExpenseUseCase } from '@/contexts/sales/application/use-cases/addCounterExpense/addCounterExpense.useCase';
import { ListCounterExpensesUseCase } from '@/contexts/sales/application/use-cases/listCounterExpenses/listCounterExpenses.useCase';
import { UpdateCounterExpenseUseCase } from '@/contexts/sales/application/use-cases/updateCounterExpense/updateCounterExpense.useCase';
import { DeleteCounterExpenseUseCase } from '@/contexts/sales/application/use-cases/deleteCounterExpense/deleteCounterExpense.useCase';
import { TypeOrmCounterSaleRepository } from '@/contexts/sales/adapters/outbound/persistence/repositories/typeOrmCounterSale.repository';
import { CatalogCounterProductSnapshotAdapter } from '@/apps/dependency-injection/acl/catalogCounterProductSnapshot.adapter';
import { FinalConsumerAdapter } from '@/apps/dependency-injection/acl/finalConsumer.adapter';
import { UserDisplayNameQuery } from '@/apps/dependency-injection/acl/userDisplayName.query';
import { RecordCounterSaleUseCase } from '@/contexts/sales/application/use-cases/recordCounterSale/recordCounterSale.useCase';
import { AddCounterItemUseCase } from '@/contexts/sales/application/use-cases/addCounterItem/addCounterItem.useCase';
import { SetCounterItemQuantityUseCase } from '@/contexts/sales/application/use-cases/setCounterItemQuantity/setCounterItemQuantity.useCase';
import { RemoveCounterProductUseCase } from '@/contexts/sales/application/use-cases/removeCounterProduct/removeCounterProduct.useCase';
import { GetBusinessDayUseCase } from '@/contexts/sales/application/use-cases/getBusinessDay/getBusinessDay.useCase';
import { ListBusinessDaysUseCase } from '@/contexts/sales/application/use-cases/listBusinessDays/listBusinessDays.useCase';
import { ReviewBusinessDaysUseCase } from '@/contexts/sales/application/use-cases/reviewBusinessDays/reviewBusinessDays.useCase';

export function registerSalesDependencies(container: ContainerBuilder): void {
  const dataSourceRef = new Reference('shared.infrastructure.persistence.typeorm.data_source');
  const customerRepoRef = new Reference('customers.domain.customer_repository');
  const productRepoRef = new Reference('catalog.domain.product_repository');

  container
    .register('sales.domain.sale_repository', TypeOrmSaleRepository)
    .addArgument(dataSourceRef);

  container
    .register('sales.domain.invoice_number_allocator', TypeOrmInvoiceNumberAllocator)
    .addArgument(dataSourceRef);

  container
    .register('sales.domain.payment_method_repository', TypeOrmPaymentMethodRepository)
    .addArgument(dataSourceRef);

  container
    .register('sales.application.list_payment_methods_use_case', ListPaymentMethodsUseCase)
    .addArgument(new Reference('sales.domain.payment_method_repository'));

  container
    .register('shared.application.date_provider', ColombianBusinessDateProvider);

  container
    .register('sales.infrastructure.business_calendar_adapter', BusinessCalendarAdapter)
    .addArgument(new Reference('shared.application.date_provider'));

  container
    .register('sales.infrastructure.customer_checker_adapter', CustomerCheckerAdapter)
    .addArgument(customerRepoRef);

  container
    .register('sales.infrastructure.catalog_product_snapshot_adapter', CatalogProductSnapshotAdapter)
    .addArgument(productRepoRef);

  const saleRepoRef = new Reference('sales.domain.sale_repository');
  const invoiceAllocatorRef = new Reference('sales.domain.invoice_number_allocator');
  const calendarRef = new Reference('sales.infrastructure.business_calendar_adapter');
  const customerCheckerRef = new Reference('sales.infrastructure.customer_checker_adapter');
  const productSnapshotRef = new Reference('sales.infrastructure.catalog_product_snapshot_adapter');
  const idsRef = new Reference('shared.application.id_generator');

  container
    .register('sales.application.create_sale_use_case', CreateSaleUseCase)
    .addArgument(saleRepoRef)
    .addArgument(customerCheckerRef)
    .addArgument(productSnapshotRef)
    .addArgument(calendarRef)
    .addArgument(idsRef);

  container
    .register('sales.application.add_sale_item_use_case', AddSaleItemUseCase)
    .addArgument(saleRepoRef)
    .addArgument(productSnapshotRef)
    .addArgument(idsRef);

  container
    .register('sales.application.update_sale_item_quantity_use_case', UpdateSaleItemQuantityUseCase)
    .addArgument(saleRepoRef);

  container
    .register('sales.application.update_sale_item_name_use_case', UpdateSaleItemNameUseCase)
    .addArgument(saleRepoRef);

  container
    .register('sales.application.remove_sale_item_use_case', RemoveSaleItemUseCase)
    .addArgument(saleRepoRef);

  container
    .register('sales.application.assign_sale_customer_use_case', AssignSaleCustomerUseCase)
    .addArgument(saleRepoRef)
    .addArgument(customerCheckerRef);

  container
    .register('sales.application.set_sale_delivery_date_use_case', SetSaleDeliveryDateUseCase)
    .addArgument(saleRepoRef)
    .addArgument(saleRepoRef)
    .addArgument(calendarRef)
    .addArgument(invoiceAllocatorRef)
    .addArgument(idsRef);

  container
    .register('sales.application.reopen_sale_use_case', ReopenSaleUseCase)
    .addArgument(saleRepoRef);

  container
    .register('sales.application.confirm_sale_use_case', ConfirmSaleUseCase)
    .addArgument(saleRepoRef)
    .addArgument(calendarRef)
    .addArgument(invoiceAllocatorRef);

  container
    .register('sales.application.void_sale_use_case', VoidSaleUseCase)
    .addArgument(saleRepoRef);

  container
    .register('sales.application.delete_sale_use_case', DeleteSaleUseCase)
    .addArgument(saleRepoRef)
    .addArgument(saleRepoRef);

  container
    .register('sales.application.get_sale_use_case', GetSaleUseCase)
    .addArgument(saleRepoRef);

  container
    .register('sales.application.list_sales_use_case', ListSalesUseCase)
    .addArgument(saleRepoRef);

  container
    .register('sales.domain.business_day_repository', TypeOrmBusinessDayRepository)
    .addArgument(dataSourceRef);

  container
    .register('sales.domain.counter_closing_repository', TypeOrmCounterClosingRepository)
    .addArgument(dataSourceRef);

  container
    .register('sales.domain.counter_expense_repository', TypeOrmCounterExpenseRepository)
    .addArgument(dataSourceRef);

  container
    .register('sales.domain.counter_sale_repository', TypeOrmCounterSaleRepository)
    .addArgument(dataSourceRef);

  container
    .register('sales.infrastructure.counter_product_snapshot', CatalogCounterProductSnapshotAdapter)
    .addArgument(productRepoRef);

  container
    .register('sales.infrastructure.final_consumer_query', FinalConsumerAdapter)
    .addArgument(customerRepoRef);

  container
    .register('sales.infrastructure.reviewer_name_query', UserDisplayNameQuery)
    .addArgument(dataSourceRef);

  const businessDaysRef = new Reference('sales.domain.business_day_repository');
  const closingsRef = new Reference('sales.domain.counter_closing_repository');
  const counterSalesRef = new Reference('sales.domain.counter_sale_repository');
  const counterSnapshotRef = new Reference('sales.infrastructure.counter_product_snapshot');
  const methodsRef = new Reference('sales.domain.payment_method_repository');
  const consumerRef = new Reference('sales.infrastructure.final_consumer_query');
  const reviewerRef = new Reference('sales.infrastructure.reviewer_name_query');

  container
    .register('sales.application.record_counter_sale_use_case', RecordCounterSaleUseCase)
    .addArgument(businessDaysRef)
    .addArgument(counterSalesRef)
    .addArgument(counterSnapshotRef)
    .addArgument(methodsRef)
    .addArgument(consumerRef)
    .addArgument(calendarRef)
    .addArgument(idsRef)
    .addArgument(new Reference('fulfillment.infrastructure.company_profile_query'));

  container
    .register('sales.application.add_counter_item_use_case', AddCounterItemUseCase)
    .addArgument(businessDaysRef)
    .addArgument(counterSalesRef)
    .addArgument(counterSnapshotRef)
    .addArgument(methodsRef)
    .addArgument(consumerRef)
    .addArgument(calendarRef)
    .addArgument(idsRef);

  container
    .register('sales.application.set_counter_item_quantity_use_case', SetCounterItemQuantityUseCase)
    .addArgument(businessDaysRef)
    .addArgument(counterSalesRef)
    .addArgument(methodsRef)
    .addArgument(consumerRef)
    .addArgument(calendarRef)
    .addArgument(idsRef);

  container
    .register('sales.application.remove_counter_product_use_case', RemoveCounterProductUseCase)
    .addArgument(businessDaysRef)
    .addArgument(counterSalesRef)
    .addArgument(methodsRef)
    .addArgument(consumerRef)
    .addArgument(calendarRef)
    .addArgument(idsRef);

  container
    .register('sales.application.get_business_day_use_case', GetBusinessDayUseCase)
    .addArgument(businessDaysRef)
    .addArgument(counterSalesRef)
    .addArgument(reviewerRef)
    .addArgument(calendarRef);

  container
    .register('sales.application.list_business_days_use_case', ListBusinessDaysUseCase)
    .addArgument(businessDaysRef)
    .addArgument(counterSalesRef)
    .addArgument(reviewerRef)
    .addArgument(calendarRef);

  container
    .register('sales.application.review_business_days_use_case', ReviewBusinessDaysUseCase)
    .addArgument(businessDaysRef)
    .addArgument(counterSalesRef)
    .addArgument(closingsRef)
    .addArgument(idsRef);

  container
    .register('sales.infrastructure.expense_supplier_query', ExpenseSupplierAdapter)
    .addArgument(new Reference('purchasing.domain.supplier_repository'));

  const expenseSuppliersRef = new Reference('sales.infrastructure.expense_supplier_query');

  container
    .register('sales.application.add_counter_expense_use_case', AddCounterExpenseUseCase)
    .addArgument(new Reference('sales.domain.counter_expense_repository'))
    .addArgument(expenseSuppliersRef)
    .addArgument(calendarRef)
    .addArgument(idsRef);

  container
    .register('sales.application.list_counter_expenses_use_case', ListCounterExpensesUseCase)
    .addArgument(new Reference('sales.domain.counter_expense_repository'));

  container
    .register('sales.application.update_counter_expense_use_case', UpdateCounterExpenseUseCase)
    .addArgument(new Reference('sales.domain.counter_expense_repository'))
    .addArgument(expenseSuppliersRef)
    .addArgument(calendarRef);

  container
    .register('sales.application.delete_counter_expense_use_case', DeleteCounterExpenseUseCase)
    .addArgument(new Reference('sales.domain.counter_expense_repository'));
}
