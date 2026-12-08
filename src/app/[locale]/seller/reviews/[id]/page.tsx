'use client';
import { useTranslations, useLocale } from 'next-intl';
import {
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import SearchIcon from '@mui/icons-material/Search';
import { FormControl, TextField } from '@mui/material';
import EmojiPicker from '@/components/shared/Review/emojipicker';
import { ReviewCard } from '@/components/shared/Review/ReviewCard';
import {
  TrustProtectInsufficientMappiDialog,
} from '@/components/shared/Review/TrustProtect';
import TabShuttle, { TabItem, useLiveTab } from '@/components/shared/tabShuttle/TabShuttle';
import Skeleton from '@/components/skeleton/skeleton';
import { isTrustProtectErrorCode } from '@/constants/errors';
import { IReviewOutput, ReviewInt } from '@/constants/types';
import {
  processReviews,
  useCursorInfiniteScroll,
} from '@/hooks/useInfiniteReviews';
import { fetchReviews, activateTrustProtect } from '@/services/reviewsApi';
import logger from '../../../../../../logger.config.mjs';
import { AppContext } from '../../../../../../context/AppContextProvider';

/** Height (px) of anything fixed/stuck below the page, e.g. a bottom nav bar */
const BOTTOM_OFFSET = 0;

// ─── Types ────────────────────────────────────────────────────────────────────
const TAB_IDS = ['giveReview', 'received', 'given'] as const;
type TabId = typeof TAB_IDS[number];
// Live Tab: this screen opens on its leftmost tab
const LIVE_TAB: TabId = 'giveReview';
type ReviewDirection = 'given' | 'received';

interface SellerReviewsProps {
  params: { id: string };
  searchParams: { user_name?: string };
}

// ─── Tab panel ────────────────────────────────────────────────────────────────
// - Mounts lazily on first visit, then stays mounted (hidden) so switching back
//   is instant.
// - Each panel is its OWN scroll container, so every tab keeps its own scroll
//   position and the page header / search / tabs never move.
const TabPanel = ({
  active,
  visited,
  children,
}: {
  active: boolean;
  visited: boolean;
  children: ReactNode;
}) => {
  if (!visited) return null;
  return (
    <div
      hidden={!active}
      className="h-full overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
      {children}
    </div>
  );
};

// ─── Reviews list (shared by "given" and "received") ──────────────────────────
interface ReviewsListProps {
  direction: ReviewDirection;
  /** Ref (not state) so a resolved user never re-triggers a fetch */
  userIdRef: MutableRefObject<string>;
  searchQuery: string;
  refreshKey: number;
  currentUserId?: string;
  onResolvedUser: (id: string, userName: string) => void;
  onTrustProtect?: (reviewId: string) => void;
}

const ReviewsList = memo(function ReviewsList({
  direction,
  userIdRef,
  searchQuery,
  refreshKey,
  currentUserId,
  onResolvedUser,
  onTrustProtect,
}: ReviewsListProps) {
  const locale = useLocale();

  const { items, loading, initialLoading, hasMore, sentinelRef } =
    useCursorInfiniteScroll<IReviewOutput, ReviewInt>({
      fetchPage: async (cursor) => {
        const data = await fetchReviews(
          userIdRef.current,
          searchQuery || undefined,
          cursor,
          direction,
        );

        if (data?.resolvedUser) {
          onResolvedUser(data.resolvedUser.id, data.resolvedUser.user_name);
        }

        return {
          data: data?.reviews ?? [],
          nextCursor: data?.nextCursor ?? undefined,
        };
      },
      process: (data) => processReviews(data, locale),
      // The resolved user id is deliberately NOT a dependency: it used to cause
      // a second, redundant refetch right after every search.
      dependencies: [searchQuery, refreshKey],
    });

  return (
    <>
      {initialLoading ? (
        <Skeleton type="seller_review" />
      ) : (
        items.map((review) => (
          <ReviewCard
            key={review.reviewId}
            review={review}
            currentUserId={currentUserId}
            onTrustProtect={onTrustProtect}
          />
        ))
      )}

      {/* IntersectionObserver clips against ancestor scroll containers, so this
          sentinel fires when it scrolls into view inside the panel. */}
      {hasMore && !loading && <div ref={sentinelRef} className="h-10" />}
      {loading && <Skeleton type="seller_review" />}
    </>
  );
});

// ─── Page ─────────────────────────────────────────────────────────────────────
function SellerReviews({ params, searchParams }: SellerReviewsProps) {
  const t = useTranslations();
  const { currentUser, showAlert, refreshUserMembership } = useContext(AppContext);

  const [selectedTab, setSelectedTab] = useLiveTab<TabId>(TAB_IDS, LIVE_TAB);
  const [visitedTabs, setVisitedTabs] = useState<Set<TabId>>(
    () => new Set<TabId>([LIVE_TAB]),
  );

  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showInsufficientMappiDialog, setShowInsufficientMappiDialog] =
    useState(false);

  // Displayed user. `toUser` (state) drives the UI (EmojiPicker);
  // `toUserRef` is what list fetches read, so it never triggers refetches.
  const [toUser, setToUser] = useState(params.id);
  const [displayName, setDisplayName] = useState(searchParams.user_name ?? '');
  const toUserRef = useRef(params.id);

  const [refreshKey, setRefreshKey] = useState(0);

  // Fit the page to the space actually left under the app shell (top bar, etc.)
  // so the document itself never scrolls. Only the tab panels scroll.
  const pageRef = useRef<HTMLDivElement>(null);
  const [pageHeight, setPageHeight] = useState<number | null>(null);

  useEffect(() => {
    const fit = () => {
      const el = pageRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      setPageHeight(Math.max(window.innerHeight - top - BOTTOM_OFFSET, 0));
    };

    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);
    return () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('orientationchange', fit);
    };
  }, []);

  // Short labels for the tab shuttle
  const tabs: TabItem[] = useMemo(
    () => [
      { id: 'giveReview', label: t('SCREEN.REVIEWS.TABS.GIVE_REVIEW') },
      { id: 'received', label: t('SCREEN.REVIEWS.TABS.RECEIVED_REVIEWS') },
      { id: 'given', label: t('SCREEN.REVIEWS.TABS.GIVEN_REVIEWS') },
    ],
    [t],
  );

  // Full section headers, shown as the title under the tab shuttle
  const tabTitles: Record<TabId, string> = {
    giveReview: t('SCREEN.REVIEWS.GIVE_REVIEW_SECTION_HEADER'),
    received: t('SCREEN.REVIEWS.REVIEWS_RECEIVED_SECTION_HEADER'),
    given: t('SCREEN.REVIEWS.REVIEWS_GIVEN_SECTION_HEADER'),
  };

  const handleTabChange = useCallback((id: string) => {
    const tab = id as TabId;
    setSelectedTab(tab);
    setVisitedTabs((prev) => (prev.has(tab) ? prev : new Set(prev).add(tab)));
  }, []);

  // Search / refresh invalidate all list data: unmount the hidden tabs (they
  // fetch fresh data when next opened) and refetch only the active one.
  const resetVisitedToActive = useCallback(
    () => setVisitedTabs(new Set<TabId>([selectedTab])),
    [selectedTab],
  );

  const triggerRefresh = useCallback(() => {
    resetVisitedToActive();
    setRefreshKey((prev) => prev + 1);
  }, [resetVisitedToActive]);

  const handleSearch = () => {
    const trimmed = searchInput.trim();
    if (trimmed === searchQuery) return;
    resetVisitedToActive();
    setSearchQuery(trimmed);
  };

  const handleResolvedUser = useCallback((id: string, userName: string) => {
    toUserRef.current = id;
    setToUser(id);
    setDisplayName(userName);
  }, []);

  const handleTrustProtect = useCallback(
    async (reviewId: string) => {
      try {
        await activateTrustProtect(reviewId);

        refreshUserMembership().catch((membershipRefreshError) => {
          logger.error(
            'Failed to refresh membership after Trust Protect:',
            membershipRefreshError,
          );
        });

        showAlert(
          t('SCREEN.REVIEWS.VALIDATION.TRUST_PROTECT_ACTIVATION_SUCCESSFUL'),
        );

        triggerRefresh();
      } catch (error: any) {
        logger.error(
          'Failed to activate Trust Protect:',
          error?.response?.data || error,
        );

        const errorCode = error?.response?.data?.code;

        if (errorCode === 'TRUST_PROTECT_INSUFFICIENT_MAPPI') {
          setShowInsufficientMappiDialog(true);
        } else {
          showAlert(
            isTrustProtectErrorCode(errorCode)
              ? t(`SCREEN.REVIEWS.VALIDATION.${errorCode}`)
              : t('SCREEN.REVIEWS.VALIDATION.TRUST_PROTECT_ACTIVATION_FAILED'),
          );
        }
      }
    },
    [refreshUserMembership, showAlert, t, triggerRefresh],
  );

  const listProps = {
    userIdRef: toUserRef,
    searchQuery,
    refreshKey,
    currentUserId: currentUser?.pi_uid,
    onResolvedUser: handleResolvedUser,
  };

  // ─── Render ────────────────────────────────────────────────────────────────
  // Fixed-height column: header block never scrolls, only the tab panel does.
  // If your app shell has a top bar / bottom nav, subtract its height here.
  return (
    <div
      ref={pageRef}
      style={{ height: pageHeight ?? '100dvh' }}
      className="flex flex-col overflow-hidden px-4 pt-5 text-[#333333] sm:max-w-[520px] w-full m-auto">
      {/* Fixed header: title + search + tabs */}
      <div className="shrink-0">
        <h1 className="text-[#333333] text-lg font-semibold md:font-bold md:text-2xl mb-1 text-center">
          {t('SCREEN.REVIEWS.REVIEWS_HEADER')}
        </h1>

        <div className="flex gap-3 items-center justify-items-center py-3">
          <span>{t('SHARED.PIONEER_LABEL')}</span>
          <FormControl className="flex-grow mr-2">
            <TextField
              id="search-input"
              type="text"
              variant="outlined"
              color="success"
              className="bg-none hover:bg-gray-100 w-full rounded-lg"
              placeholder={displayName}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearch();
              }}
              autoCorrect="off"
              autoCapitalize="off"
              autoComplete="off"
              spellCheck={false}
              inputProps={{
                autoCorrect: 'off',
                autoCapitalize: 'off',
                spellCheck: 'false',
                autoComplete: 'new-password',
              }}
            />
          </FormControl>
          <button
            aria-label="search"
            onClick={handleSearch}
            className="bg-primary rounded h-full w-15 p-[15.5px] flex items-center justify-center hover:bg-gray-600">
            <SearchIcon className="text-[#ffc153]" />
          </button>
        </div>

        <TabShuttle
          tabs={tabs}
          selectedTabId={selectedTab}
          onTabChange={handleTabChange}
        />

        <h2 className="font-bold mt-3 mb-2">{tabTitles[selectedTab]}</h2>
      </div>

      {/* Scrollable region — min-h-0 lets the flex child shrink so the
          panels inside can scroll instead of growing the page */}
      <div className="flex-1 min-h-0">
        <TabPanel
          active={selectedTab === 'giveReview'}
          visited={visitedTabs.has('giveReview')}>
          <EmojiPicker
            userId={toUser}
            currentUser={currentUser}
            refresh={triggerRefresh}
            setIsSaveEnabled={() => {}}
          />
        </TabPanel>

        <TabPanel
          active={selectedTab === 'received'}
          visited={visitedTabs.has('received')}>
          <ReviewsList
            {...listProps}
            direction="received"
            onTrustProtect={handleTrustProtect}
          />
        </TabPanel>

        <TabPanel
          active={selectedTab === 'given'}
          visited={visitedTabs.has('given')}>
          <ReviewsList {...listProps} direction="given" />
        </TabPanel>
      </div>

      <TrustProtectInsufficientMappiDialog
        isOpen={showInsufficientMappiDialog}
        onClose={() => setShowInsufficientMappiDialog(false)}
      />
    </div>
  );
}

export default SellerReviews;