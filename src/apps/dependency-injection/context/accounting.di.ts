import { ContainerBuilder, Reference } from 'node-dependency-injection';
import { TypeOrmClosingCashRepository } from '@/contexts/accounting/adapters/outbound/persistence/repositories/typeOrmClosingCash.repository';
import { GetRouteAccountingUseCase } from '@/contexts/accounting/application/use-cases/getRouteAccounting/getRouteAccounting.useCase';
import { GetCounterAccountingUseCase } from '@/contexts/accounting/application/use-cases/getCounterAccounting/getCounterAccounting.useCase';
import { RecordClosingCashUseCase } from '@/contexts/accounting/application/use-cases/recordClosingCash/recordClosingCash.useCase';
import { RecordClosingTillUseCase } from '@/contexts/accounting/application/use-cases/recordClosingTill/recordClosingTill.useCase';
import { AccountingSalesAdapter } from '@/apps/dependency-injection/acl/accountingSales.adapter';
import { AccountingClosingsAdapter } from '@/apps/dependency-injection/acl/accountingClosings.adapter';
import { AccountingExpensesAdapter } from '@/apps/dependency-injection/acl/accountingExpenses.adapter';
import { CloserNameAdapter } from '@/apps/dependency-injection/acl/closerName.adapter';

export function registerAccountingDependencies(container: ContainerBuilder): void {
  const dataSourceRef = new Reference('shared.infrastructure.persistence.typeorm.data_source');

  container
    .register('accounting.domain.closing_cash_repository', TypeOrmClosingCashRepository)
    .addArgument(dataSourceRef);

  container
    .register('accounting.infrastructure.sales_query', AccountingSalesAdapter)
    .addArgument(dataSourceRef)
    .addArgument(new Reference('sales.domain.counter_sale_repository'));

  container
    .register('accounting.infrastructure.closing_query', AccountingClosingsAdapter)
    .addArgument(dataSourceRef);

  container
    .register('accounting.infrastructure.expense_query', AccountingExpensesAdapter)
    .addArgument(new Reference('sales.domain.counter_expense_repository'));

  container
    .register('accounting.infrastructure.closer_name_query', CloserNameAdapter)
    .addArgument(dataSourceRef);

  container
    .register('accounting.application.get_route_accounting_use_case', GetRouteAccountingUseCase)
    .addArgument(new Reference('accounting.infrastructure.sales_query'));

  container
    .register('accounting.application.get_counter_accounting_use_case', GetCounterAccountingUseCase)
    .addArgument(new Reference('accounting.infrastructure.closing_query'))
    .addArgument(new Reference('accounting.infrastructure.sales_query'))
    .addArgument(new Reference('accounting.infrastructure.expense_query'))
    .addArgument(new Reference('accounting.domain.closing_cash_repository'))
    .addArgument(new Reference('accounting.infrastructure.closer_name_query'));

  container
    .register('accounting.application.record_closing_cash_use_case', RecordClosingCashUseCase)
    .addArgument(new Reference('accounting.infrastructure.closing_query'))
    .addArgument(new Reference('accounting.domain.closing_cash_repository'))
    .addArgument(new Reference('accounting.infrastructure.sales_query'))
    .addArgument(new Reference('accounting.infrastructure.expense_query'))
    .addArgument(new Reference('accounting.infrastructure.closing_query'));

  container
    .register('accounting.application.record_closing_till_use_case', RecordClosingTillUseCase)
    .addArgument(new Reference('accounting.infrastructure.closing_query'))
    .addArgument(new Reference('accounting.infrastructure.closing_query'));
}
