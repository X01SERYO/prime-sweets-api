import { Router, Request, Response } from 'express';
import { AppContainer } from '@/apps/dependency-injection/appContainer';
import { httpResponse } from '@/apps/controllers/httpResponse';

export function createPaymentMethodsRouter(container: AppContainer) {
  const router = Router();
  router.get('/', async (_req: Request, res: Response) => {
    const useCase = container.get('sales.application.list_payment_methods_use_case');
    return httpResponse(res, await useCase.run());
  });
  return router;
}
