import { Router, Request, Response } from 'express';
import { AppContainer } from '@/apps/dependency-injection/appContainer';
import { httpResponse } from '@/apps/controllers/httpResponse';
import { routeParam } from '@/apps/http/bearerToken';
import { validateRequest } from '@/apps/middlewares/validateRequest';
import { accountingRangeSchema, recordClosingCashSchema } from './accounting.schema';

export function createAccountingRouter(container: AppContainer) {
  const router = Router();

  router.get('/route', validateRequest(accountingRangeSchema), async (req: Request, res: Response) => {
    const useCase = container.get('accounting.application.get_route_accounting_use_case');
    return httpResponse(res, await useCase.run({ from: String(req.query.from), to: String(req.query.to) }));
  });

  router.get('/counter', validateRequest(accountingRangeSchema), async (req: Request, res: Response) => {
    const useCase = container.get('accounting.application.get_counter_accounting_use_case');
    return httpResponse(res, await useCase.run({ from: String(req.query.from), to: String(req.query.to) }));
  });

  router.post('/closings/:id/cash', validateRequest(recordClosingCashSchema), async (req: Request, res: Response) => {
    const useCase = container.get('accounting.application.record_closing_cash_use_case');
    return httpResponse(
      res,
      await useCase.run({
        closingId: routeParam(req.params.id),
        openingBalance: req.body.openingBalance,
        countedCash: req.body.countedCash,
        savedCash: req.body.savedCash
      }),
      201
    );
  });

  return router;
}
