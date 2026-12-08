'use client';

import { useTranslations } from "next-intl";
import { useContext, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/shared/Forms/Buttons/Buttons";
import { Input, Select } from "@/components/shared/Forms/Inputs/Inputs";
import MembershipIcon from '@/components/shared/membership/MembershipIcon';
import GiftTab from '@/components/shared/membership/GiftTab';
import StackFillTab from '@/components/shared/membership/StackFillTab';
import TabShuttle, { TabItem, useLiveTab } from "@/components/shared/tabShuttle/TabShuttle";
import { payWithPi } from "@/config/payment";
import { dummyList } from "@/constants/mock";
import {
  MappiCreditType,
  MembershipClassType,
  MembershipOption,
  PaymentDataType,
  PaymentType,
  IVoucher,
  VoucherRewardType,
} from "@/constants/types";
import { fetchMembership, fetchMembershipList } from "@/services/membershipApi";
import { fetchUserVouchers, redeemVoucher } from "@/services/voucherApi";

import { AppContext } from "../../../../../context/AppContextProvider";
import logger from "../../../../../logger.config.mjs";

// ─── Types & constants ────────────────────────────────────────────────────────
const TAB_IDS = ['existingMembership', 'payWithPi', 'voucher', 'stackFill', 'gift'] as const;
type TabId = typeof TAB_IDS[number];
// Live Tab: entering Membership (e.g. from the sidebar menu link) shows "Existing Membership"
const LIVE_TAB: TabId = 'existingMembership';

const SUBHEADER = 'font-bold mb-2';
const ICON_STYLE = {
  display: "inline-block",
  objectFit: "contain",
  verticalAlign: "middle"
} as const;
const ACTION_BUTTON_STYLE = {
  color: '#ffc153',
  height: '40px',
  padding: '10px 15px',
  marginLeft: 'auto'
};

const isSingleMappi = (c: VoucherRewardType) => c === MappiCreditType.SINGLE;

// ─── Shared row: "<class> <duration|mappi> <icon> <cost>Pi" ──────────────────
const MembershipRow = ({
  option,
  selected,
  onClick
}: {
  option: MembershipOption;
  selected: boolean;
  onClick?: () => void;
}) => {
  const t = useTranslations();
  return (
    <div
      className={`mb-1 flex gap-2 pr-7 items-center text-nowrap ${onClick ? 'cursor-pointer' : ''}`}
      onClick={onClick}
    >
      <div className={`p-1 rounded ${selected ? 'bg-green-700' : 'bg-yellow-400'}`}></div>
      {`${option.value}  ${isSingleMappi(option.value)
        ? "mappi"
        : t('SCREEN.MEMBERSHIP.PICK_MEMBERSHIP_DURATION_IN_WEEKS_LABEL', { duration: option.duration ?? '' })
      }`}
      <MembershipIcon category={option.value} className="ml-1" styleComponent={ICON_STYLE} />
      <span> {option.cost}Pi</span>
    </div>
  );
};

// ─── Tab 1: Existing membership status ───────────────────────────────────────
const ExistingMembershipTab = () => {
  const { userMembership } = useContext(AppContext);
  const t = useTranslations();

  return (
    <div className="w-full h-full">
      <div className="mb-5">
        <h2 className={SUBHEADER}>{t('SCREEN.MEMBERSHIP.CURRENT_MEMBERSHIP_CLASS_LABEL') + ': '}</h2>
        <p className="text-gray-600 text-sm mt-1">{userMembership?.membership_class}</p>
      </div>

      <div className="mb-5">
        <h2 className={SUBHEADER}>{t('SCREEN.MEMBERSHIP.CURRENT_MEMBERSHIP_END_DATE_LABEL') + ': '}</h2>
        <p className="text-gray-600 text-sm mt-1">
          {userMembership?.membership_expiry_date
            ? new Date(userMembership.membership_expiry_date).toLocaleString()
            : t('SCREEN.MEMBERSHIP.CURRENT_MEMBERSHIP_END_DATE_NO_ACTIVE_MEMBERSHIP')}
        </p>
      </div>

      <div className="mb-5">
        <h2 className={SUBHEADER}>{t('SCREEN.MEMBERSHIP.MAPPI_ALLOWANCE_REMAINING_LABEL') + ': '}</h2>
        <p className="text-gray-600 text-sm mt-1">{userMembership?.mappi_balance || 0} mappi</p>
      </div>
    </div>
  );
};

// ─── Tab 2: Pay with Pi ──────────────────────────────────────────────────────
interface PayWithPiTabProps {
  membershipList: MembershipOption[];
  onPaymentSuccess: () => void;
}

const PayWithPiTab = ({ membershipList, onPaymentSuccess }: PayWithPiTabProps) => {
  const { currentUser, showAlert, userMembership, setIsSaveLoading, isSaveLoading } = useContext(AppContext);
  const t = useTranslations();

  const [selectedMembership, setSelectedMembership] = useState<VoucherRewardType>(
    userMembership?.membership_class || MembershipClassType.CASUAL
  );
  const [totalAmount, setTotalAmount] = useState<number>(0);

  const onPaymentComplete = async (_data: any) => {
    showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.SUCCESSFUL_MEMBERSHIP_ACTIVATION_MESSAGE'));
    onPaymentSuccess();
    setIsSaveLoading(false);
  };

  const onPaymentError = (_error: Error) => {
    showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.FAILED_MEMBERSHIP_PAYMENT_MESSAGE'));
    setIsSaveLoading(false);
  };

  const handleBuy = async () => {
    if (!currentUser?.pi_uid) {
      return showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.USER_NOT_LOGGED_IN_PAYMENT_MESSAGE'));
    }
    setIsSaveLoading(true);

    const paymentData: PaymentDataType = {
      amount: totalAmount,
      memo: `Map of Pi payment for ${selectedMembership} ${isSingleMappi(selectedMembership) ? 'mappi' : 'membership'}`,
      metadata: {
        payment_type: PaymentType.Membership,
        MembershipPayment: { membership_class: selectedMembership }
      },
    };
    await payWithPi(paymentData, onPaymentComplete, onPaymentError);
  };

  return (
    <div className="w-full h-full">
      <h2 className={SUBHEADER}>{t('SCREEN.MEMBERSHIP.PICK_MEMBERSHIP_MAPPI_TO_BUY_LABEL') + ': '}</h2>

      <div>
        {membershipList.map((option) => (
          <MembershipRow
            key={option.value}
            option={option}
            selected={selectedMembership === option.value}
            onClick={() => {
              setSelectedMembership(option.value);
              setTotalAmount(option.cost);
            }}
          />
        ))}
      </div>

      <div className="mb-5 mt-3 flex justify-between">
        <Button
          label={`${t('SHARED.BUY')} (${totalAmount}Pi)`}
          disabled={isSaveLoading || totalAmount <= 0}
          styles={ACTION_BUTTON_STYLE}
          onClick={handleBuy}
        />
      </div>
    </div>
  );
};

// ─── Tab 3: Redeem voucher ───────────────────────────────────────────────────
interface RedeemVoucherTabProps {
  membershipList: MembershipOption[];
}

const RedeemVoucherTab = ({ membershipList }: RedeemVoucherTabProps) => {
  const { currentUser, showAlert, userMembership, setUserMembership, setIsSaveLoading, isSaveLoading } =
    useContext(AppContext);
  const t = useTranslations();

  const [voucherList, setVoucherList] = useState<IVoucher[]>([]);
  const [selectedVoucher, setSelectedVoucher] = useState<IVoucher | null>(null);

  // Derived, so it stays correct whichever loads first: the vouchers or the tier list.
  const voucherMembership = useMemo(
    () => membershipList.find((m) => m.value === selectedVoucher?.membership_class) ?? null,
    [membershipList, selectedVoucher]
  );

  // Loads the user's unredeemed vouchers and preselects the first one. Used when the tab
  // opens and again after a redemption, so redeemed vouchers drop out of the list.
  const loadVouchers = async () => {
    if (!currentUser?.pi_uid) return;

    try {
      const res = await fetchUserVouchers();
      if (!res.success && res.error) {
        logger.error("Error loading user vouchers", { error: res.error });
        showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.FAILED_LOAD_VOUCHERS_MESSAGE'));
      }

      // No vouchers left comes back as 204 with no body, i.e. an empty list.
      const vouchers = res.vouchers ?? [];
      setVoucherList(vouchers);
      setSelectedVoucher(vouchers[0] ?? null);
    } catch (error) {
      showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.FAILED_LOAD_VOUCHERS_MESSAGE'));
      logger.error("Error loading user vouchers", { error });
    }
  };

  useEffect(() => {
    loadVouchers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.pi_uid]);

  const handleVoucherPick = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const voucherId = e.target.value;
    if (!voucherId) return;
    setSelectedVoucher(voucherList.find((v) => v._id === voucherId) ?? null);
  };

  const handleVoucherRedemption = async () => {
    if (!currentUser || !selectedVoucher?._id) return;

    setIsSaveLoading(true);
    try {
      const result = await redeemVoucher(selectedVoucher._id);
      if (!result.success) {
        // Backend error text is English-only; show the translated message instead.
        logger.error("Voucher redemption failed", { error: result.error });
        showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.FAILED_VOUCHER_REDEMPTION_MESSAGE'));
      } else {
        showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.SUCCESSFUL_VOUCHER_REDEMPTION_MESSAGE'));
        setUserMembership(result.membership || userMembership);
        await loadVouchers();
      }
    } catch (error) {
      showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.FAILED_VOUCHER_REDEMPTION_MESSAGE'));
      logger.error("Error redeeming voucher", { error });
    } finally {
      setIsSaveLoading(false);
    }
  };

  return (
    <div className="w-full h-full">
      <h2 className={SUBHEADER}>{t('SCREEN.MEMBERSHIP.PICK_FROM_AVAILABLE_VOUCHERS') + ': '}</h2>

      {voucherList.length > 0 ? (
        <Select
          name="voucherSelector"
          value={selectedVoucher?._id}
          onChange={handleVoucherPick}
          options={voucherList.map((v) => ({ name: v.voucher_code, value: v._id }))}
        />
      ) : (
        <Input
          label={t('SCREEN.MEMBERSHIP.PICK_FROM_AVAILABLE_VOUCHERS')}
          value={t('SCREEN.MEMBERSHIP.NO_ACTIVE_MEMBERSHIP')}
          style={{ backgroundColor: '#d0d0d0', cursor: 'not-allowed' }}
          disabled
        />
      )}

      {selectedVoucher && voucherMembership && (
        <>
          <div className="mt-3">
            <MembershipRow option={voucherMembership} selected />
          </div>

          <div className="mb-5 mt-3 flex justify-between">
            <Button
              label={t('SHARED.REDEEM')}
              disabled={isSaveLoading || !selectedVoucher}
              styles={ACTION_BUTTON_STYLE}
              onClick={handleVoucherRedemption}
            />
          </div>
        </>
      )}
    </div>
  );
};

// ─── Membership page ─────────────────────────────────────────────────────────
export default function MembershipPage() {
  const { currentUser, showAlert, userMembership, setUserMembership } = useContext(AppContext);
  const [membershipList, setMembershipList] = useState<MembershipOption[]>(dummyList);
  const [selectedTab, setSelectedTab] = useLiveTab<TabId>(TAB_IDS, LIVE_TAB);
  const t = useTranslations();

  const tabs: TabItem[] = [
    { id: 'existingMembership', label: t('SCREEN.MEMBERSHIP.TABS.EXISTING_MEMBERSHIP') },
    { id: 'payWithPi',          label: t('SCREEN.MEMBERSHIP.TABS.PAY_WITH_PI') },
    { id: 'voucher',            label: t('SCREEN.MEMBERSHIP.TABS.VOUCHER') },
    { id: 'stackFill',          label: t('SCREEN.MEMBERSHIP.TABS.STACK_FILL') },
    { id: 'gift',               label: t('SCREEN.MEMBERSHIP.TABS.GIFT') },
  ];

  const loadMembership = async () => {
    if (!currentUser?.pi_uid) return;
    try {
      logger.info(`Loading membership data for: ${currentUser.pi_uid}`);
      const data = await fetchMembership();
      setUserMembership(data ? data : userMembership);
    } catch (error) {
      showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.FAILED_LOAD_MEMBERSHIP_MESSAGE'));
      logger.error("Error loading membership", { error });
    }
  };

  useEffect(() => {
    loadMembership();
  }, [currentUser?.pi_uid]);

  useEffect(() => {
    const loadMembershipList = async () => {
      try {
        const subList = await fetchMembershipList();
        if (subList) setMembershipList(subList);
      } catch (error) {
        showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.FAILED_LOAD_MEMBERSHIP_MESSAGE'));
        logger.error("Error loading membership list", { error });
      }
    };

    loadMembershipList();
  }, []);

  return (
    <div className="w-full h-screen md:w-[500px] md:mx-auto p-4">
      <h3 className="text-gray-400 text-sm flex items-center justify-center">
        {currentUser ? currentUser.user_name : ''}
        {userMembership && (
          <MembershipIcon
            category={userMembership.membership_class}
            className="ml-1"
            styleComponent={ICON_STYLE}
          />
        )}
      </h3>

      <TabShuttle
        pageTitle={t('SCREEN.MEMBERSHIP.MEMBERSHIP_HEADER')}
        tabs={tabs}
        selectedTabId={selectedTab}
        onTabChange={(id) => setSelectedTab(id as TabId)}
      />

      {selectedTab === 'existingMembership' && <ExistingMembershipTab />}

      {selectedTab === 'payWithPi' && (
        <PayWithPiTab
          membershipList={membershipList}
          onPaymentSuccess={loadMembership}
        />
      )}

      {selectedTab === 'voucher' && (
        <RedeemVoucherTab membershipList={membershipList} />
      )}

      {selectedTab === 'stackFill' && (
        <StackFillTab
          membershipList={membershipList}
          onMembershipActivated={loadMembership}
        />
      )}

      {selectedTab === 'gift' && (
        <GiftTab membershipList={membershipList} />
      )}
    </div>
  );
}
