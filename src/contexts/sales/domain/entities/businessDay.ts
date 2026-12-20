import { BusinessDayAlreadyReviewedError } from '@/contexts/sales/domain/errors/businessDayAlreadyReviewed.error';

export type BusinessDayStatus = 'UNREVIEWED' | 'REVIEWED';

export class BusinessDay {
  private constructor(
    readonly businessDate: string,
    private _status: BusinessDayStatus,
    private _reviewedAt: Date | null,
    private _reviewedBy: string | null
  ) {}

  get status(): BusinessDayStatus {
    return this._status;
  }

  get reviewedAt(): Date | null {
    return this._reviewedAt;
  }

  get reviewedBy(): string | null {
    return this._reviewedBy;
  }

  static open(businessDate: string): BusinessDay {
    return new BusinessDay(businessDate, 'UNREVIEWED', null, null);
  }

  static rehydrate(
    businessDate: string,
    status: BusinessDayStatus,
    reviewedAt: Date | null,
    reviewedBy: string | null
  ): BusinessDay {
    return new BusinessDay(businessDate, status, reviewedAt, reviewedBy);
  }

  isEditable(today: string): boolean {
    return this.businessDate === today && this._status === 'UNREVIEWED';
  }

  review(userId: string, now: Date): BusinessDay {
    if (this._status === 'REVIEWED') {
      throw new BusinessDayAlreadyReviewedError();
    }
    return new BusinessDay(this.businessDate, 'REVIEWED', now, userId);
  }
}
