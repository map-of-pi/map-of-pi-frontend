'use client';

import React, { 
  useContext, 
  useEffect, 
  useRef, 
  useState 
} from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import TabShuttle, { TabItem, useLiveTab } from '@/components/shared/tabShuttle/TabShuttle';
import { 
  AdminType, 
  AppManagerRoleType,
  MappiCreditType,
  MembershipClassType,
  MembershipOption,
  VoucherRewardType,
} from '@/constants/types';
import { StatsData, SUBHEADER } from '@/constants/mock';
import MembershipIcon from '@/components/shared/membership/MembershipIcon';
import { Input } from '@/components/shared/Forms/Inputs/Inputs';
import { Button } from '@/components/shared/Forms/Buttons/Buttons';
import { AppContext } from '../../../../../context/AppContextProvider';
import { fetchMembershipList } from "@/services/membershipApi"
import { addVoucher, checkUnusedDuplicateVoucher } from '@/services/voucherApi';
import { 
  getAppManagers, 
  addAppManager, 
  authenticateAppManager,
  deleteAppManager,
  fetchSummaryStatistics,
  verifyPioneer
} from "@/services/appManagerApi";
import { ConfirmDialogX, Notification } from '@/components/shared/confirm';

// ─── Types ────────────────────────────────────────────────────────────────────
const TAB_IDS = ['statistics', 'adminregister', 'addvouchers'] as const;
type TabId = typeof TAB_IDS[number];
// Live Tab: App Management always opens on its leftmost tab
const LIVE_TAB: TabId = 'statistics';
const PERMANENT_ADMINS = new Set(['peejenn', 'swoocn']);
const ADMIN_PAGE_SIZE = 100; // backend maximum per page

// ─── Helpers ─────────────────────────────────────────────────────────────────

const fmt = (n: number) => {
  return n.toLocaleString();
}

const addDays = (date: Date, validity_period: number): Date => {
  const expiry_date = new Date(date);
  expiry_date.setUTCDate(expiry_date.getUTCDate() + validity_period);
  expiry_date.setUTCHours(23, 59, 59, 999);
  return expiry_date;
}

// Spec: show <month/day/year hh:mm:ss> in local time, i.e. the local equivalent
// of the end-of-day UTC expiry the backend stores.
const formatDateTime = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getMonth() + 1)}/${pad(date.getDate())}/${date.getFullYear()} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

// ---- Reusable stats table ----
const StatsTable = ({ rows }: { rows: [string, number][] }) => {
  
  return (
    <section className="relative rounded-lg border border-primary mb-7 p-4">
      <table className="w-full">
        <tbody>
          {rows.map(([label, val]) => (
            <tr
              key={label}
            >
              <td className="py-2 pr-6 text-sm whitespace-nowrap">
                {label}
              </td>
              <td className="py-2 text-sm font-semibold text-right tabular-nums">
                {fmt(val)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// ---- Load state shared by tabs that depend on backend data ----
type LoadStatus = 'loading' | 'error' | 'ready';

const LoadStateMessage = ({ message, onRetry }: { message: string; onRetry?: () => void }) => {
  const t = useTranslations();

  return (
    <section className="rounded-lg border border-primary mb-7 p-4 text-sm text-center">
      <p role={onRetry ? 'alert' : 'status'}>{message}</p>
      {onRetry && (
        <Button
          label={t('SCREEN.APP_MANAGEMENT.RETRY')}
          styles={{
            color: '#ffc153',
            height: '40px',
            padding: '10px 15px',
            margin: '12px auto 0',
          }}
          onClick={onRetry}
        />
      )}
    </section>
  );
}

// ---- Statistics Tab ----
const StatisticsTab = () => {
  const { currentUser, isSigningInUser } = useContext(AppContext);
  // Never show placeholder numbers: stats stay null until the backend returns real data.
  const [stats, setStats] = useState<StatsData | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [reloadKey, setReloadKey] = useState(0);
  const t = useTranslations();

  // Load statistics on mount (and on retry)
  useEffect(() => {
    if (!currentUser || isSigningInUser) return;

    let isCurrentRequest = true;

    const loadStats = async () => {
      setStatus('loading');
      try {
        const result = await fetchSummaryStatistics();
        if (!isCurrentRequest) return;

        if (result.success && result.usageStats && result.membershipStats) {
          setStats({
            registeredUsers: result.usageStats.totalUsers,
            sellers: result.usageStats.totalSellers,
            reviews: result.usageStats.totalReviews,

            itemsListed: result.usageStats.totalSellerItems,
            ordersCreated: result.usageStats.totalOrders,
            ordersFulfilled: result.usageStats.fulfilledOrders,
            orderedItems: result.usageStats.totalOrderItems,

            membershipTotals: {
              'White': result.membershipStats.totalActiveWhiteMembers,
              'Green': result.membershipStats.totalActiveGreenMembers,
              'Gold': result.membershipStats.totalActiveGoldMembers,
              'Double Gold': result.membershipStats.totalActiveDoubleGoldMembers,
              'Triple Gold': result.membershipStats.totalActiveTripleGoldMembers,
            },

            totalMembers: result.membershipStats.totalActiveMembers,
            individualMappi: result.membershipStats.totalActiveMappiBalance,
          });
          setStatus('ready');
        } else {
          setStatus('error');
        }
      } catch {
        if (isCurrentRequest) setStatus('error');
      }
    };

    loadStats();

    return () => {
      isCurrentRequest = false;
    };
  }, [currentUser, isSigningInUser, reloadKey]);

  if (status === 'loading') {
    return <LoadStateMessage message={t('SHARED.LOADING_SCREEN_MESSAGE')} />;
  }

  if (status === 'error' || !stats) {
    return (
      <LoadStateMessage
        message={t('SCREEN.APP_MANAGEMENT.STATISTICS.LOAD_ERROR')}
        onRetry={() => setReloadKey((key) => key + 1)}
      />
    );
  }

  const rows: [string, number][] = [
    [t('SCREEN.APP_MANAGEMENT.STATISTICS.REGISTERED_USERS'), stats.registeredUsers],
    [t('SCREEN.APP_MANAGEMENT.STATISTICS.SELLERS'),          stats.sellers],
    [t('SCREEN.APP_MANAGEMENT.STATISTICS.REVIEWS'),          stats.reviews],
    [t('SCREEN.APP_MANAGEMENT.STATISTICS.ITEMS_LISTED'),     stats.itemsListed],
    [t('SCREEN.APP_MANAGEMENT.STATISTICS.ORDERS_CREATED'),   stats.ordersCreated],
    [t('SCREEN.APP_MANAGEMENT.STATISTICS.ORDERS_FULFILLED'), stats.ordersFulfilled],
    [t('SCREEN.APP_MANAGEMENT.STATISTICS.ORDERED_ITEMS'),    stats.orderedItems],
  ];

  const membershipRows: [string, number][] = [
    ...Object.entries(stats.membershipTotals) as [string, number][],
    [t('SCREEN.APP_MANAGEMENT.STATISTICS.TOTAL_MEMBERS'),    stats.totalMembers],
    [t('SCREEN.APP_MANAGEMENT.STATISTICS.INDIVIDUAL_MAPPI'), stats.individualMappi],
  ];

  return (
    <div className="w-full h-full">

      <h2 className={SUBHEADER}>{t('SCREEN.APP_MANAGEMENT.STATISTICS.USAGE_NUMBERS')}</h2>
      <StatsTable rows={rows} />

      <h2 className={SUBHEADER}>{t('SCREEN.APP_MANAGEMENT.STATISTICS.CURRENT_MEMBERSHIP_TOTALS')}</h2>
      <StatsTable rows={membershipRows} />

    </div>
  );
}

interface TabProps {
  notificationMessage: string;
  setNotificationMessage: (message: string) => void;
  showNotification: boolean;
  setShowNotification: (show: boolean) => void;
}

const AdminRegisterTab = ({
  notificationMessage,
  setNotificationMessage,
  showNotification,
  setShowNotification
}: TabProps
) => {
  const { showAlert, setIsSaveLoading, currentUser, isSigningInUser } = useContext(AppContext);

  const [admins, setAdmins] = useState<AdminType[]>([]);
  const [isPermanentAdmin, setIsPermanentAdmin] = useState<boolean>(false)
  const [piUsernameInput, setPiUsernameInput] = useState("");

  const t = useTranslations();

  useEffect(() => {
    if (!currentUser || isSigningInUser) return;

    loadManagers();
  }, [currentUser, isSigningInUser]);

  // The spec requires the list to show every admin record, so fetch all pages
  // (the backend caps each page at 100 and sorts newest first).
  const fetchAllAppManagers = async (): Promise<AdminType[]> => {
    const all: AdminType[] = [];
    let page = 1;
    let totalPages = 1;

    do {
      const result = await getAppManagers({ page, limit: ADMIN_PAGE_SIZE });
      if (!result?.success) {
        throw new Error(t('SCREEN.APP_MANAGEMENT.ADMIN_REGISTER.FETCH_ADMINS_ERROR'));
      }
      all.push(...((result.data ?? []) as AdminType[]));
      totalPages = result.pagination?.totalPages ?? 1;
      page += 1;
    } while (page <= totalPages);

    return all;
  };

  const loadManagers = async () => {
    setIsSaveLoading(true);

    try {
      // Take the current user's role from /app-managers/me, not from the list,
      // so it never depends on which records a list page happens to contain.
      const [allAdmins, me] = await Promise.all([
        fetchAllAppManagers(),
        authenticateAppManager(),
      ]);

      setAdmins(allAdmins);

      const myRecord = me?.data as AdminType | undefined;
      setIsPermanentAdmin(
        myRecord?.role === AppManagerRoleType.permanentAdmin ||
        (!!myRecord?.username && PERMANENT_ADMINS.has(myRecord.username))
      );
    } catch (error: any) {

      setNotificationMessage(
        error?.message ?? t('SCREEN.APP_MANAGEMENT.ADMIN_REGISTER.FETCH_ADMINS_ERROR')
      );
      setShowNotification(true);
    } finally {
      setIsSaveLoading(false);
    }
  };

  const handleAdd = async () => {
    const username = piUsernameInput.trim();
    if (!username || !currentUser) return;
    
    setIsSaveLoading(true)

    try {
      const result = await addAppManager({ username });

      if (result.success) {
        setAdmins((prev) => {
          const exists = prev.some(
            (admin) => admin.username === result.data.username
          );
          return exists ? prev : [...prev, result.data];
        });
        setPiUsernameInput("");
        showAlert(t('SCREEN.APP_MANAGEMENT.ADMIN_REGISTER.ADMIN_TABLE_UPDATED'));
      }
    } catch (error: any) {
      setNotificationMessage(
        error.message ??
          t('SCREEN.APP_MANAGEMENT.ADMIN_REGISTER.ADD_ADMIN_ERROR')
      );
      setShowNotification(true)
    } finally {
      setIsSaveLoading(false)
    }
  };

  const handleRemove = async () => {
    const username = piUsernameInput.trim();

    if (!username || !currentUser) return;

    const admin = admins.find(
      (a) => a.username === username
    );

    if (!admin) {
      // Validation failures go in the popup (per spec), not the navbar alert.
      setNotificationMessage(t('SCREEN.APP_MANAGEMENT.ADMIN_REGISTER.PIONEER_NOT_ADMIN'));
      setShowNotification(true);
      return;
    }

    setIsSaveLoading(true)
    try {
      const result = await deleteAppManager(admin._id);

      if (result.success) {
        setAdmins((prev) =>
          prev.filter((a) => a._id !== admin._id)
        );

        setPiUsernameInput("");
        // Spec: both Add and Remove show "Admin table updated" in the navbar for 5s.
        showAlert(t('SCREEN.APP_MANAGEMENT.ADMIN_REGISTER.ADMIN_TABLE_UPDATED'));
      }
    } catch (error: any) {
      setNotificationMessage(
        error.message ?? t('SCREEN.APP_MANAGEMENT.ADMIN_REGISTER.REMOVE_ADMIN_ERROR')
      );
      setShowNotification(true)
    } finally {
      setIsSaveLoading(false)
    }
  };

  return (
    <div className="w-full h-full">
      <div className="w-full gap-2 mb-5">
        <h1 className="font-bold mb-2">{t('SCREEN.APP_MANAGEMENT.ADMIN_REGISTER.PIONEER_USERNAME_LABEL')}</h1>

        <Input
          placeholder={t('SCREEN.APP_MANAGEMENT.ADMIN_REGISTER.PIONEER_USERNAME_PLACEHOLDER')}
          type="text"
          value={piUsernameInput}
          name="piUsername"
          disabled={!isPermanentAdmin}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            setPiUsernameInput(e.target.value)
          }
        />
      </div>

      <div className="flex items-center justify-between mb-7">
        <Button
          label={t('SCREEN.APP_MANAGEMENT.ADMIN_REGISTER.ADD')}
          disabled={!isPermanentAdmin || !piUsernameInput.trim()}
          styles={{
            color: "#ffc153",
            height: "40px",
            padding: "10px 15px",
          }}
          onClick={handleAdd}
        />

        <Button
          label={t('SCREEN.APP_MANAGEMENT.ADMIN_REGISTER.REMOVE')}
          disabled={!isPermanentAdmin || !piUsernameInput.trim()}
          styles={{
            color: "#ffc153",
            height: "40px",
            padding: "10px 15px",
          }}
          onClick={handleRemove}
        />
      </div>

      <h1 className="font-bold mb-2">{t('SCREEN.APP_MANAGEMENT.ADMIN_REGISTER.LIST_OF_ADMINS')}</h1>

      <div className="relative border border-primary rounded-lg mb-7 p-4 max-h-[40vh] overflow-y-auto">
        <ul className="amp-admin-list">
          {admins.map((admin) => (
            <li
              key={admin._id}
              className={`amp-admin-list__item${
                PERMANENT_ADMINS.has(admin.username)
                  ? " amp-admin-list__item--permanent"
                  : ""
              }`}
            >
              {admin.username}
            </li>
          ))}
        </ul>
      </div>

      
    </div>
  );
}

const AddVouchersTab = ({
  notificationMessage,
  setNotificationMessage,
  showNotification,
  setShowNotification
}: TabProps
) => {
  const { showAlert, setIsSaveLoading, currentUser, isSaveLoading } = useContext(AppContext);
  const t = useTranslations();

  // Tiers come only from the backend; controls stay disabled until they load.
  const [membershipList, setMembershipList] = useState<MembershipOption[]>([]);
  const [membershipStatus, setMembershipStatus] = useState<LoadStatus>('loading');
  const [membershipReloadKey, setMembershipReloadKey] = useState(0);
  const [selectedMembership, setSelectedMembership] = useState<VoucherRewardType>(MembershipClassType.GREEN);
  const isFormReady = membershipStatus === 'ready';
  const [recipient, setRecipient] = useState('');
  // Username confirmed by the backend; the voucher is created for exactly this user.
  const [verifiedRecipient, setVerifiedRecipient] = useState('');

  const [voucherCode, setVoucherCode] = useState('GreenForFree');
  const [validityDays, setValidityDays] = useState<string>('20');
  const [showConfirmDialog, setShowConfirmDialog] = useState<boolean>(false);
  const [dialogueMessage, setDialogueMessage] = useState<string>('');

  const isSingleMappi = (newClass: VoucherRewardType) => {
    return newClass === MappiCreditType.SINGLE
  };

  const handleSave = async () => {
    if (!isFormReady || isSaveLoading) return;

    const errors: string[] = [];

    if (!recipient.trim())       errors.push(t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.PIONEER_REQUIRED'));
    if (!voucherCode.trim())     errors.push(t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.VOUCHER_CODE_REQUIRED'));
    if (/\s/.test(voucherCode))  errors.push(t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.VOUCHER_CODE_NO_SPACES'));
    if (!currentUser)            errors.push(t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.UNAUTHORIZED_USER'));

    const normalizedValidityDays = validityDays.trim();
    const days = Number(normalizedValidityDays);
    if (!normalizedValidityDays || !Number.isInteger(days) || days < 1 || days > 20)
      errors.push(t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.VALIDITY_PERIOD_INVALID'));

    if (errors.length > 0) {
      setNotificationMessage( errors.join('\n') );
      setShowNotification(true);
      return;
    }

    // Every check must pass before confirming, including that the Pioneer exists.
    const pioneerUsername = recipient.trim();
    let hasUnusedDuplicate = false;
    setIsSaveLoading(true);
    try {
      const pioneer = await verifyPioneer(pioneerUsername);
      if (!pioneer) {
        setNotificationMessage(t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.PIONEER_NOT_FOUND', { pioneer: pioneerUsername }));
        setShowNotification(true);
        return;
      }
      setVerifiedRecipient(pioneer.pi_username);

      // Spec: warn (without blocking) if the same unused, unexpired voucher already exists.
      try {
        hasUnusedDuplicate = await checkUnusedDuplicateVoucher({
          pi_username: pioneer.pi_username,
          voucher_code: voucherCode.trim(),
          membership_class: selectedMembership,
        });
      } catch {
        setNotificationMessage(t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.DUPLICATE_CHECK_ERROR'));
        setShowNotification(true);
        return;
      }
    } catch {
      setNotificationMessage(t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.VERIFY_PIONEER_ERROR'));
      setShowNotification(true);
      return;
    } finally {
      setIsSaveLoading(false);
    }

    const validUntil = addDays(new Date(), days);
    const tierLabel = membershipList.find(t => t.value === selectedMembership)?.value ?? selectedMembership;

    const confirmMessage = t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.CONFIRM_MESSAGE', {
      tier: tierLabel,
      voucherCode,
      pioneer: pioneerUsername,
      validUntil: formatDateTime(validUntil),
      days,
      daysLabel: t(`SCREEN.APP_MANAGEMENT.ADD_VOUCHER.${days === 1 ? 'DAY' : 'DAYS'}`),
    });

    setDialogueMessage(
      hasUnusedDuplicate
        ? `${confirmMessage}\n\n${t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.DUPLICATE_UNUSED_VOUCHER')}`
        : confirmMessage
    );
    setShowConfirmDialog(true);
  };

  const handleConfirm = async () => {
    setIsSaveLoading(true);
    try {
      const days = Number(validityDays.trim());
      const result = await addVoucher({
        pi_username: verifiedRecipient,
        voucher_code: voucherCode,
        membership_class: selectedMembership,
        validity_period: days
      });

      if (!result.success) {
        setNotificationMessage(result.error || t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.ASSIGN_VOUCHER_ERROR'));
        setShowNotification(true);
      } else {
        showAlert(t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.VOUCHER_SAVED'));
      }
      
    } catch (error) {
      setNotificationMessage(t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.ADD_VOUCHER_ERROR'));
      setShowNotification(true);
    } finally {
      setIsSaveLoading(false);
      setShowConfirmDialog(false);
    }
  };

  useEffect(() => {
    let isCurrentRequest = true;

    const loadMembershipList = async () => {
      setMembershipStatus('loading');
      try {
        const subList = await fetchMembershipList();
        if (!isCurrentRequest) return;

        if (!subList || subList.length === 0) {
          setMembershipList([]);
          setMembershipStatus('error');
          return;
        }

        setMembershipList(subList);
        // Keep Green as the default only if the backend offers it.
        setSelectedMembership((current) =>
          subList.some((option) => option.value === current)
            ? current
            : subList.some((option) => option.value === MembershipClassType.GREEN)
              ? MembershipClassType.GREEN
              : subList[0].value
        );
        setMembershipStatus('ready');
      } catch {
        if (!isCurrentRequest) return;
        setMembershipList([]);
        setMembershipStatus('error');
      }
    };

    loadMembershipList();

    return () => {
      isCurrentRequest = false;
    };
  }, [membershipReloadKey]);

  return (
    <div className="w-full h-full">
      <div className='w-full h-full'>
        {membershipStatus === 'loading' && (
          <LoadStateMessage message={t('SHARED.LOADING_SCREEN_MESSAGE')} />
        )}

        {membershipStatus === 'error' && (
          <LoadStateMessage
            message={t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.LOAD_MEMBERSHIP_ERROR')}
            onRetry={() => setMembershipReloadKey((key) => key + 1)}
          />
        )}

        <div className="mb-5">
          <Input
            label={t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.PIONEER_USERNAME_LABEL')}
            placeholder={t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.VOUCHER_RECIPIENT_PLACEHOLDER')}
            type="text"
            value={recipient}
            name="piUsername"
            disabled={!isFormReady}
            onChange={(e: React.ChangeEvent<HTMLInputElement>)=>setRecipient(e.target.value)}
          />
        </div>

        <div className="mb-5">
          <Input
            label={t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.VOUCHER_CODE_LABEL')}
            placeholder={t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.VOUCHER_CODE_LABEL')}
            type="text"
            value={voucherCode}
            name="voucherCode"
            disabled={!isFormReady}
            onChange={(e: React.ChangeEvent<HTMLInputElement>)=>setVoucherCode(e.target.value)}
          />
        </div>

        {isFormReady && (
          <fieldset>
            <legend className="sr-only">
              {`${t('SHARED.MEMBERSHIP')} / mappi`}
            </legend>
            {membershipList.map((option) => {
              const inputId = `voucher-reward-${option.value.toLowerCase().replace(/\s+/g, '-')}`;

              return (
                <div
                  key={option.value}
                  className="mb-1 flex gap-2 pr-7 items-center text-nowrap"
                >
                  <input
                    id={inputId}
                    type="radio"
                    name="voucherReward"
                    value={option.value}
                    checked={selectedMembership === option.value}
                    onChange={() => setSelectedMembership(option.value)}
                    className="h-4 w-4 shrink-0 cursor-pointer accent-[#1d724b]"
                  />
                  <label htmlFor={inputId} className="cursor-pointer">
                    {`${option.value} ${isSingleMappi(option.value) ? "mappi" : t('SHARED.MEMBERSHIP')}`}
                  </label>
                  <MembershipIcon
                    category={option.value}
                    className="ml-1"
                    styleComponent={{
                      display: "inline-block",
                      objectFit: "contain",
                      verticalAlign: "middle"
                    }}
                  />
                  <span>{option.cost}Pi</span>
                </div>
              );
            })}
          </fieldset>
        )}

        <div className="mt-5">
          <Input
            label={t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.VALIDITY_PERIOD_LABEL')}
            placeholder={t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.VALIDITY_PERIOD_PLACEHOLDER')}
            type="text"
            value={validityDays}
            name="validityPeriod"
            disabled={!isFormReady}
            onChange={(e: React.ChangeEvent<HTMLInputElement>)=>setValidityDays(e.target.value)}
          />
        </div>

        <div className="mb-5 mt-3 flex justify-between">
          <Button
            label={t('SCREEN.APP_MANAGEMENT.ADD_VOUCHER.SAVE')}
            disabled={isSaveLoading || !isFormReady}
            styles={{
              color: '#ffc153',
              height: '40px',
              padding: '10px 15px',
              marginLeft: 'auto'
            }}
            onClick={handleSave}
          />
        </div> 
      </div>

      {/* Confirm popup */}
      {showConfirmDialog && (
        <ConfirmDialogX
          toggle={() => setShowConfirmDialog(false)}
          handleClicked={handleConfirm}
          message={dialogueMessage}
          showCancel
          centered
        />
      )}
    </div>
  );
}

// ─── App Management Page ──────────────────────────────────────────────────────

export default function AppManagementPage() {
  const { isAppManager } = useContext(AppContext);
  const [selectedTab, setSelectedTab] = useLiveTab<TabId>(TAB_IDS, LIVE_TAB);
  const [showNotification, setShowNotification]  =  useState<boolean>(false);
  const [notificationMessage, setNotificationMessage] = useState<string> ("");
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();

  const tabs: TabItem[] = [
    { id: 'statistics',    label: t('SCREEN.APP_MANAGEMENT.TABS.STATISTICS') },
    { id: 'adminregister', label: t('SCREEN.APP_MANAGEMENT.TABS.ADMIN_REGISTER') },
    { id: 'addvouchers',   label: t('SCREEN.APP_MANAGEMENT.TABS.ADD_VOUCHERS') },
  ];

  useEffect(() => () => {
    if (navTimerRef.current) clearTimeout(navTimerRef.current);
  }, []);

  useEffect(() => {
    if (isAppManager === false) {
      router.replace(`/${locale}`);
    }
  }, [isAppManager, locale, router]);

  if (isAppManager !== true) return null;

  return (
    <div className="w-full h-full h-min-screen md:w-[500px] md:mx-auto p-4">
      <h1 className='font-bold text-lg md:text-2xl text-center mb-4'>
        {t('SCREEN.APP_MANAGEMENT.HEADER')}
      </h1>

      {/* Tab shuttle */}
      <TabShuttle
        tabs={tabs}
        selectedTabId={selectedTab}
        onTabChange={id => setSelectedTab(id as TabId)}
      />

      {/* Tab panels */}
      {selectedTab === 'statistics' && (
        <StatisticsTab />
      )}

      {selectedTab === 'adminregister' && (
        <AdminRegisterTab
          notificationMessage={notificationMessage}
          setNotificationMessage={setNotificationMessage}
          showNotification={showNotification}
          setShowNotification={setShowNotification}
        />
      )}

      {selectedTab === 'addvouchers' && (
        <AddVouchersTab 
          notificationMessage={notificationMessage}
          setNotificationMessage={setNotificationMessage}
          showNotification={showNotification}
          setShowNotification={setShowNotification}        
        />
      )}

      <Notification
        message={notificationMessage}
        showDialog={showNotification}
        setShowDialog={setShowNotification}
        showCancel
      />
    </div>
  );
}
