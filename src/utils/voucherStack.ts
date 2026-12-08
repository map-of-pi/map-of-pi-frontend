import {
  IVoucher,
  MappiCreditType,
  MembershipClassType,
  MembershipOption,
  VoucherRewardType,
} from '../constants/types';

/** Stack & Fill targets membership tiers only: no mappi (Single) and no free Casual tier. */
export const isStackTargetClass = (c: VoucherRewardType): c is MembershipClassType =>
  c !== MembershipClassType.CASUAL && c !== MappiCreditType.SINGLE;

/** Pi-equivalent value of a voucher, falling back to the membership list price. */
export const voucherPiValue = (voucher: IVoucher, membershipList: MembershipOption[]): number =>
  voucher.pi_value ?? membershipList.find((m) => m.value === voucher.membership_class)?.cost ?? 0;

const expiryTime = (voucher: IVoucher): number =>
  voucher.expiry_date ? new Date(voucher.expiry_date).getTime() : Number.POSITIVE_INFINITY;

/**
 * Stackable vouchers, highest value first; equal values soonest-expiring first.
 * Triple Gold vouchers are redeemed on their own, and zero-value vouchers add nothing.
 */
export const sortStackableVouchers = (
  vouchers: IVoucher[],
  membershipList: MembershipOption[]
): IVoucher[] => vouchers
  .filter((v) =>
    v.membership_class !== MembershipClassType.TRIPLE_GOLD && voucherPiValue(v, membershipList) > 0
  )
  .sort((a, b) =>
    voucherPiValue(b, membershipList) - voucherPiValue(a, membershipList) || expiryTime(a) - expiryTime(b)
  );

/** Pi needed by Pay with Pi to fill the gap between the tier price and the stacked value. */
export const computeFill = (tierCost: number, stackedValue: number): number =>
  Math.max(0, tierCost - stackedValue);

/** Toggles a voucher; the last selected voucher can't be deselected. */
export const toggleStackSelection = (selectedIds: string[], id: string): string[] => {
  if (!selectedIds.includes(id)) return [...selectedIds, id];
  return selectedIds.length > 1 ? selectedIds.filter((x) => x !== id) : selectedIds;
};
