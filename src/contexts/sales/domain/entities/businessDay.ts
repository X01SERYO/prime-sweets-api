import { BusinessDayAlreadyReviewedError } from '@/contexts/sales/domain/errors/businessDayAlreadyReviewed.error';

export type BusinessDayStatus = 'UNREVIEWED' | 'REVIEWED';

export class BusinessDay {
  private constructor(
    readonly businessDate: string,
    private _status: BusinessDayStatus,
    private _closingId: string | null,
    private _reviewedAt: Date | null,
    private _reviewedBy: string | null
  ) {}

  get status(): BusinessDayStatus {
    return this._status;
  }

  get closingId(): string | null {
    return this._closingId;
  }

  get reviewedAt(): Date | null {
    return this._reviewedAt;
  }

  get reviewedBy(): string | null {
    return this._reviewedBy;
  }

  static open(businessDate: string): BusinessDay {
    return new BusinessDay(businessDate, 'UNREVIEWED', null, null, null);
  }

  static rehydrate(
    businessDate: string,
    status: BusinessDayStatus,
    closingId: string | null,
    reviewedAt: Date | null,
    reviewedBy: string | null
  ): BusinessDay {
    return new BusinessDay(businessDate, status, closingId, reviewedAt, reviewedBy);
  }

  isEditable(today: string, latestClosingId: string | null = null): boolean {
    if (this._status === 'UNREVIEWED') {
      return this.businessDate === today;
    }
    return latestClosingId !== null && this._closingId === latestClosingId;
  }

  review(closingId: string, userId: string, now: Date): BusinessDay {
    if (this._status === 'REVIEWED') {
      throw new BusinessDayAlreadyReviewedError();
    }
    return new BusinessDay(this.businessDate, 'REVIEWED', closingId, now, userId);
  }
}
