import { Router, Request, Response } from 'express';
import { AppContainer } from '@/apps/dependency-injection/appContainer';
import { httpResponse } from '@/apps/controllers/httpResponse';
import { routeParam } from '@/apps/http/bearerToken';
import { validateRequest } from '@/apps/middlewares/validateRequest';
import {
  addCounterExpenseSchema,
  deleteCounterExpenseSchema,
  listCounterExpensesSchema,
  updateCounterExpenseSchema
} from './counterExpenses.schema';

export function createCounterExpensesRouter(container: AppContainer) {
  const router = Router();

  router.get('/', validateRequest(listCounterExpensesSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.list_counter_expenses_use_case');
    return httpResponse(res, await useCase.run({
      from: String(req.query.from),
      to: String(req.query.to),
      invoiceName: optionalText(req.query.invoiceName),
      supplierId: optionalText(req.query.supplierId),
      reportedToDian: optionalFlag(req.query.reportedToDian),
      countsInTill: optionalFlag(req.query.countsInTill)
    }));
  });

  router.post('/', validateRequest(addCounterExpenseSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.add_counter_expense_use_case');
    return httpResponse(
      res,
      await useCase.run({
        date: req.body.date,
        amount: req.body.amount,
        invoiceName: req.body.invoiceName,
        supplierId: req.body.supplierId,
        reportedToDian: req.body.reportedToDian,
        countsInTill: req.body.countsInTill,
        createdBy: res.locals.session.user.id
      }),
      201
    );
  });

  router.patch('/:id', validateRequest(updateCounterExpenseSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.update_counter_expense_use_case');
    return httpResponse(
      res,
      await useCase.run({
        id: routeParam(req.params.id),
        date: req.body.date,
        amount: req.body.amount,
        invoiceName: req.body.invoiceName,
        supplierId: req.body.supplierId,
        reportedToDian: req.body.reportedToDian,
        countsInTill: req.body.countsInTill
      })
    );
  });

  router.delete('/:id', validateRequest(deleteCounterExpenseSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.delete_counter_expense_use_case');
    return httpResponse(res, await useCase.run({ id: routeParam(req.params.id) }));
  });

  return router;
}

function optionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function optionalFlag(value: unknown): boolean | undefined {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}
