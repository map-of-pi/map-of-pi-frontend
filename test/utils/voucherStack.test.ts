import { IVoucher, MappiCreditType, MembershipClassType, MembershipOption, VoucherRewardType } from '../../src/constants/types';
import {
  computeFill,
  isStackTargetClass,
  sortStackableVouchers,
  toggleStackSelection,
  voucherPiValue,
} from '../../src/utils/voucherStack';

const membershipList: MembershipOption[] = [
  { value: MembershipClassType.CASUAL, cost: 0, duration: null, mappi_allowance: 0 },
  { value: MappiCreditType.SINGLE, cost: 2, duration: 0, mappi_allowance: 1 },
  { value: MembershipClassType.WHITE, cost: 10, duration: 50, mappi_allowance: 0 },
  { value: MembershipClassType.GREEN, cost: 20, duration: 4, mappi_allowance: 20 },
  { value: MembershipClassType.GOLD, cost: 50, duration: 10, mappi_allowance: 100 },
  { value: MembershipClassType.TRIPLE_GOLD, cost: 200, duration: 50, mappi_allowance: 2000 },
];

const voucher = (id: string, membership_class: VoucherRewardType, expiry: string | null, pi_value?: number): IVoucher => ({
  _id: id,
  voucher_code: id,
  membership_class,
  pi_uid: 'uid',
  expiry_date: expiry ? new Date(expiry) : null,
  redeemed_at: null,
  pi_value,
});

describe('isStackTargetClass', () => {
  it('offers membership tiers but not mappi or Casual', () => {
    expect(isStackTargetClass(MembershipClassType.GREEN)).toBe(true);
    expect(isStackTargetClass(MembershipClassType.TRIPLE_GOLD)).toBe(true);
    expect(isStackTargetClass(MappiCreditType.SINGLE)).toBe(false);
    expect(isStackTargetClass(MembershipClassType.CASUAL)).toBe(false);
  });
});

describe('voucherPiValue', () => {
  it('prefers the backend pi_value and falls back to the membership price', () => {
    expect(voucherPiValue(voucher('a', MembershipClassType.GREEN, null, 25), membershipList)).toBe(25);
    expect(voucherPiValue(voucher('a', MembershipClassType.GREEN, null), membershipList)).toBe(20);
    expect(voucherPiValue(voucher('a', MembershipClassType.DOUBLE_GOLD, null), [])).toBe(0);
  });
});

describe('sortStackableVouchers', () => {
  it('drops Triple Gold and zero-value vouchers', () => {
    const result = sortStackableVouchers([
      voucher('tg', MembershipClassType.TRIPLE_GOLD, null),
      voucher('casual', MembershipClassType.CASUAL, null),
      voucher('green', MembershipClassType.GREEN, null),
    ], membershipList);

    expect(result.map((v) => v._id)).toEqual(['green']);
  });

  it('sorts by value descending, then soonest expiry, with no-expiry vouchers last', () => {
    const result = sortStackableVouchers([
      voucher('mappi', MappiCreditType.SINGLE, '2026-12-01'),
      voucher('green-none', MembershipClassType.GREEN, null),
      voucher('green-late', MembershipClassType.GREEN, '2027-03-01'),
      voucher('gold', MembershipClassType.GOLD, '2027-06-01'),
      voucher('green-soon', MembershipClassType.GREEN, '2026-12-15'),
    ], membershipList);

    expect(result.map((v) => v._id)).toEqual(['gold', 'green-soon', 'green-late', 'green-none', 'mappi']);
  });
});

describe('computeFill', () => {
  it('returns the shortfall, or zero when vouchers cover the price', () => {
    expect(computeFill(50, 22)).toBe(28);
    expect(computeFill(20, 20)).toBe(0);
    expect(computeFill(20, 30)).toBe(0);
  });
});

describe('toggleStackSelection', () => {
  it('selects and deselects vouchers', () => {
    expect(toggleStackSelection(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleStackSelection(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('keeps the last selected voucher selected', () => {
    expect(toggleStackSelection(['a'], 'a')).toEqual(['a']);
  });
});
