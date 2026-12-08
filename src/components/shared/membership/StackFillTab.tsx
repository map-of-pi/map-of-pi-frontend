'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/shared/Forms/Buttons/Buttons';
import { Select } from '@/components/shared/Forms/Inputs/Inputs';
import MembershipIcon from '@/components/shared/membership/MembershipIcon';
import MembershipPopup from '@/components/shared/membership/MembershipPopup';
import { payWithPi } from '@/config/payment';
import {
  IVoucher,
  MembershipClassType,
  MembershipOption,
  PaymentDataType,
  PaymentType,
} from '@/constants/types';
import { fetchUserVouchers, redeemVoucherStack } from '@/services/voucherApi';
import {
  computeFill,
  isStackTargetClass as isStackTarget,
  sortStackableVouchers,
  toggleStackSelection,
  voucherPiValue,
} from '@/utils/voucherStack';
import { AppContext } from '../../../../context/AppContextProvider';
import logger from '../../../../logger.config.mjs';

const SUBHEADER = 'font-bold mb-2';
const ICON_STYLE = { display: 'inline-block', objectFit: 'contain', verticalAlign: 'middle' } as const;
const ACTION_BUTTON_STYLE = { color: '#ffc153', height: '40px', padding: '10px 15px' };

interface StackFillTabProps {
  membershipList: MembershipOption[];
  onMembershipActivated: () => void;
}

const StackFillTab = ({ membershipList, onMembershipActivated }: StackFillTabProps) => {
  const t = useTranslations();
  const {
    currentUser,
    userMembership,
    setUserMembership,
    showAlert,
    isSaveLoading,
    setIsSaveLoading,
  } = useContext(AppContext);

  const [allVouchers, setAllVouchers] = useState<IVoucher[] | null>(null);
  const [selectedTier, setSelectedTier] = useState<MembershipClassType>(MembershipClassType.GREEN);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showCancelledPopup, setShowCancelledPopup] = useState(false);

  const tiers = useMemo(() => membershipList.filter((m) => isStackTarget(m.value)), [membershipList]);

  const valueOf = useCallback((v: IVoucher) => voucherPiValue(v, membershipList), [membershipList]);

  // Highest value first; equal values by soonest expiry. Triple Gold is redeemed on its own.
  const stackable = useMemo(
    () => sortStackableVouchers(allVouchers ?? [], membershipList),
    [allVouchers, membershipList]
  );

  // Current or previous membership is preselected; first-time members start on Green
  const defaultTier = useCallback((): MembershipClassType => {
    const current = userMembership?.membership_class;
    return current && isStackTarget(current) ? current : MembershipClassType.GREEN;
  }, [userMembership?.membership_class]);

  const resetSelection = useCallback((vouchers: IVoucher[]) => {
    setSelectedTier(defaultTier());
    // The top voucher of the highest-value list is preselected
    const top = sortStackableVouchers(vouchers, membershipList)[0];
    setSelectedIds(top?._id ? [top._id] : []);
  }, [defaultTier, membershipList]);

  const loadVouchers = useCallback(async () => {
    if (!currentUser?.pi_uid) return;
    try {
      const res = await fetchUserVouchers();
      if (!res.success && res.error) showAlert(res.error);
      const vouchers = res.vouchers || [];
      setAllVouchers(vouchers);
      resetSelection(vouchers);
    } catch (error) {
      logger.error('Error loading vouchers for Stack & Fill', { error });
      setAllVouchers([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.pi_uid]);

  useEffect(() => {
    loadVouchers();
  }, [loadVouchers]);

  // The membership can load after the vouchers; keep the default tier in step with it
  useEffect(() => {
    setSelectedTier(defaultTier());
  }, [defaultTier]);

  const tierCost = tiers.find((m) => m.value === selectedTier)?.cost ?? 0;
  const stackedValue = stackable
    .filter((v) => v._id && selectedIds.includes(v._id))
    .reduce((sum, v) => sum + valueOf(v), 0);
  const fill = computeFill(tierCost, stackedValue);

  // At least one voucher must stay selected
  const toggleVoucher = (id: string) => setSelectedIds((prev) => toggleStackSelection(prev, id));

  const handleActivated = () => {
    showAlert(t('SCREEN.MEMBERSHIP.STACK_FILL.MEMBERSHIP_ACTIVATED_MESSAGE'));
    onMembershipActivated();
    loadVouchers();
  };

  const handleRedeem = async () => {
    if (!currentUser?.pi_uid) {
      return showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.USER_NOT_LOGGED_IN_PAYMENT_MESSAGE'));
    }
    if (selectedIds.length === 0) return;

    setIsSaveLoading(true);

    if (fill <= 0) {
      try {
        const result = await redeemVoucherStack(selectedIds, selectedTier);
        if (result.success) {
          if (result.membership) setUserMembership(result.membership);
          handleActivated();
        } else {
          showAlert(result.error || t('SCREEN.MEMBERSHIP.STACK_FILL.REDEEM_FAILED_MESSAGE'));
        }
      } finally {
        setIsSaveLoading(false);
      }
      return;
    }

    const paymentData: PaymentDataType = {
      amount: fill,
      memo: `Map of Pi Stack & Fill payment for ${selectedTier} membership`,
      metadata: {
        payment_type: PaymentType.VoucherStackFill,
        VoucherStackFillPayment: { membership_class: selectedTier, voucher_ids: selectedIds },
      },
    };

    try {
      await payWithPi(
        paymentData,
        () => {
          setIsSaveLoading(false);
          handleActivated();
        },
        (error: unknown) => {
          logger.error('Stack & Fill payment failed', { error });
          setIsSaveLoading(false);
          showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.FAILED_MEMBERSHIP_PAYMENT_MESSAGE'));
        },
        () => {
          // Back to the screen as it was, with a cancellation popup
          setIsSaveLoading(false);
          setShowCancelledPopup(true);
        }
      );
    } catch (error) {
      logger.error('Unable to start Stack & Fill payment', { error });
      setIsSaveLoading(false);
      showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.FAILED_MEMBERSHIP_PAYMENT_MESSAGE'));
    }
  };

  const renderVoucherBody = () => {
    if (allVouchers === null) return null;

    if (allVouchers.length === 0) {
      return <p className="text-gray-600 mt-3">{t('SCREEN.MEMBERSHIP.STACK_FILL.NO_VOUCHERS_MESSAGE')}</p>;
    }
    if (stackable.length === 0) {
      return <p className="text-gray-600 mt-3">{t('SCREEN.MEMBERSHIP.STACK_FILL.NO_STACKABLE_VOUCHERS_MESSAGE')}</p>;
    }

    return (
      <>
        <div className="mt-3 mb-3 grid grid-cols-2 gap-3">
          <div>
            <h2 className={SUBHEADER}>{t('SCREEN.MEMBERSHIP.STACK_FILL.STACKED_VOUCHERS_VALUE_LABEL')}</h2>
            <p className="text-gray-600" data-testid="stacked-value">{stackedValue} Pi</p>
          </div>
          <div>
            <h2 className={SUBHEADER}>{t('SCREEN.MEMBERSHIP.STACK_FILL.FILL_BY_PAY_WITH_PI_LABEL')}</h2>
            <p className="text-gray-600" data-testid="fill-value">{fill} Pi</p>
          </div>
        </div>

        <div className="mb-5 flex justify-end">
          <Button
            label={t('SHARED.REDEEM')}
            disabled={isSaveLoading || selectedIds.length === 0}
            styles={ACTION_BUTTON_STYLE}
            onClick={handleRedeem}
          />
        </div>

        <h2 className={SUBHEADER}>{t('SCREEN.MEMBERSHIP.STACK_FILL.STACKABLE_VOUCHERS_LABEL')}</h2>
        <ul className="flex flex-col gap-2 mb-5">
          {stackable.map((v) => {
            const selected = !!v._id && selectedIds.includes(v._id);
            return (
              <li key={v._id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => v._id && toggleVoucher(v._id)}
                  className={`w-full text-left rounded-lg border-2 p-3 flex items-center gap-2 ${
                    selected ? 'bg-green-700 border-green-700 text-white' : 'bg-white border-[#BDBDBD] text-[#333333]'
                  }`}
                >
                  <span className="font-bold break-all">{v.voucher_code}</span>
                  <MembershipIcon category={v.membership_class} className="ml-1" styleComponent={ICON_STYLE} />
                  <span className="ml-auto whitespace-nowrap">{valueOf(v)} Pi</span>
                </button>
                <p className="text-xs text-gray-500 mt-1">
                  {v.expiry_date
                    ? t('SCREEN.MEMBERSHIP.STACK_FILL.EXPIRES_LABEL', { date: new Date(v.expiry_date).toLocaleDateString() })
                    : t('SCREEN.MEMBERSHIP.STACK_FILL.NO_EXPIRY_LABEL')}
                </p>
              </li>
            );
          })}
        </ul>
      </>
    );
  };

  return (
    <div className="w-full h-full">
      <Select
        name="stackFillMembership"
        label={t('SCREEN.MEMBERSHIP.STACK_FILL.SELECT_MEMBERSHIP_LABEL')}
        value={selectedTier}
        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedTier(e.target.value as MembershipClassType)}
        options={tiers.map((m) => ({ name: `${m.value} (${m.cost} Pi)`, value: m.value }))}
      />

      {renderVoucherBody()}

      {showCancelledPopup && (
        <MembershipPopup
          message={t('SCREEN.MEMBERSHIP.STACK_FILL.PAYMENT_CANCELLED_MESSAGE')}
          onClose={() => setShowCancelledPopup(false)}
        />
      )}
    </div>
  );
};

export default StackFillTab;
