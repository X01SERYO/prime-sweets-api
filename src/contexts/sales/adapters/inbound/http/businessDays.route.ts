import { Router, Request, Response } from 'express';
import { AppContainer } from '@/apps/dependency-injection/appContainer';
import { httpResponse } from '@/apps/controllers/httpResponse';
import { routeParam } from '@/apps/http/bearerToken';
import { validateRequest } from '@/apps/middlewares/validateRequest';
import { BusinessDayStatus } from '@/contexts/sales/domain/entities/businessDay';
import {
  getBusinessDaySchema,
  getTodayBusinessDaySchema,
  listBusinessDaysSchema,
  reviewBusinessDaysSchema
} from './businessDays.schema';

export function createBusinessDaysRouter(container: AppContainer) {
  const router = Router();

  router.get('/', validateRequest(listBusinessDaysSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.list_business_days_use_case');
    return httpResponse(
      res,
      await useCase.run({
        status: req.query.status as BusinessDayStatus,
        page: req.query.page as unknown as number | undefined,
        pageSize: req.query.pageSize as unknown as number | undefined
      })
    );
  });

  router.post('/review', validateRequest(reviewBusinessDaysSchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.review_business_days_use_case');
    return httpResponse(res, await useCase.run({ dates: req.body.dates, reviewerId: res.locals.session.user.id }));
  });

  router.get('/today', validateRequest(getTodayBusinessDaySchema), async (_req: Request, res: Response) => {
    const useCase = container.get('sales.application.get_business_day_use_case');
    return httpResponse(res, await useCase.run());
  });

  router.get('/:date', validateRequest(getBusinessDaySchema), async (req: Request, res: Response) => {
    const useCase = container.get('sales.application.get_business_day_use_case');
    return httpResponse(res, await useCase.run(routeParam(req.params.date)));
  });

  return router;
}
