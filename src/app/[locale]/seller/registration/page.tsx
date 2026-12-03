'use client';

import { useTranslations, useLocale } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useEffect, useContext, useMemo, useRef } from 'react';
import TrustMeter from '@/components/shared/Review/TrustMeter';
import { OutlineBtn, Button } from '@/components/shared/Forms/Buttons/Buttons';
import {
  FileInput,
  TextArea,
  Input,
  Select,
  TelephoneInput,
} from '@/components/shared/Forms/Inputs/Inputs';
import ConfirmDialog from '@/components/shared/confirm';
import MembershipIcon from '@/components/shared/membership/MembershipIcon';
import OnlineShopping from '@/components/shared/Seller/ShopItem';
import { ListOrder } from '@/components/shared/Seller/OrderList';
import TabShuttle, { TabItem, useLiveTab } from '@/components/shared/tabShuttle/TabShuttle';
import Skeleton from '@/components/skeleton/skeleton';
import { itemData } from '@/constants/demoAPI';
import { IUserSettings, ISeller, FulfillmentType } from '@/constants/types';
import { fetchSellerRegistration, registerSeller } from '@/services/sellerApi';
import { fetchUserSettings } from '@/services/userSettingsApi';
import { fetchToggle } from '@/services/toggleApi';
import { checkAndAutoLoginUser } from '@/utils/auth';
import {
  translateSellerCategory,
  getFulfillmentMethodOptions,
  getSellerCategoryOptions,
} from '@/utils/translate';
import {
  removeUrls,
  removeUrlsFromEmailField,
} from '../../../../utils/sanitize';

import { AppContext } from '../../../../../context/AppContextProvider';
import logger from '../../../../../logger.config.mjs';

const TAB_IDS = ['details', 'profile', 'reviews', 'contact', 'items', 'orders'] as const;
type TabId = typeof TAB_IDS[number];
// Live Tab: this screen opens on its leftmost tab
const LIVE_TAB: TabId = 'details';

// Tabs whose fields are part of the seller form and need the Save button
const FORM_TABS: TabId[] = ['details', 'profile', 'contact', 'items'];

/** Height (px) of anything fixed/stuck below the page, e.g. a bottom nav bar */
const BOTTOM_OFFSET = 0;

const SellerRegistrationForm = () => {
  const HEADER = 'font-bold text-lg md:text-2xl';
  const SUBHEADER = 'font-bold mb-2';
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations();
  const placeholderSeller = itemData.seller;

  const { currentUser, authenticateUser, showAlert, userMembership } =
    useContext(AppContext);

  type IFormData = {
    sellerName: string;
    sellerType: string;
    sellerDescription: string;
    sellerAddress: string;
    email: string | null;
    phone_number: string | null;
    image: string;
    fulfillment_method: string;
    fulfillment_description: string;
  };

  // Initialize state with appropriate types
  const [formData, setFormData] = useState<IFormData>({
    sellerName: '',
    sellerType: 'testSeller',
    sellerDescription: '',
    sellerAddress: '',
    email: null,
    phone_number: null,
    image: '',
    fulfillment_method: FulfillmentType.CollectionByBuyer,
    fulfillment_description: '',
  });

  const [dbSeller, setDbSeller] = useState<ISeller | null>(null);
  const [dbUserSettings, setDbUserSettings] = useState<IUserSettings | null>(
    null,
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewImage, setPreviewImage] = useState<string>(
    dbSeller?.image || dbUserSettings?.image || '',
  );
  const [isFormValid, setIsFormValid] = useState(false);
  const [isSaveEnabled, setIsSaveEnabled] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [isOnlineShoppingEnabled, setOnlineShoppingEnabled] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [selectedTab, setSelectedTab] = useLiveTab<TabId>(TAB_IDS, LIVE_TAB);

  // Fit the page to the space actually left under the app shell so the
  // document itself never scrolls; only the tab body scrolls.
  // Depends on `loading` because the page div only mounts after loading ends.
  const pageRef = useRef<HTMLDivElement>(null);
  const [pageHeight, setPageHeight] = useState<number | null>(null);

  useEffect(() => {
    if (loading) return;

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
  }, [loading]);

  // ─── Tabs ───────────────────────────────────────────────────────────────────
  // Short labels for the shuttle; full section headers are shown as the title
  const tabs: TabItem[] = useMemo(
    () => [
      { id: 'details', label: t('SCREEN.SELLER_REGISTRATION.TABS.DETAILS') },
      ...(isOnlineShoppingEnabled
        ? [
            { id: 'items', label: t('SCREEN.SELLER_REGISTRATION.TABS.ITEMS') },
            { id: 'orders', label: t('SCREEN.SELLER_REGISTRATION.TABS.ORDERS') },
          ]
        : []),
    ],
    [t, isOnlineShoppingEnabled],
  );

  const tabTitles: Record<TabId, string> = {
    details: t('SCREEN.SELLER_REGISTRATION.SELLER_DETAILS_LABEL'),
    profile: t('SCREEN.SELLER_REGISTRATION.SELLER_ADVANCED_SETTINGS_LABEL'),
    reviews: t('SCREEN.SELLER_REGISTRATION.REVIEWS_SUMMARY_LABEL'),
    contact: t('SCREEN.BUY_FROM_SELLER.SELLER_CONTACT_DETAILS_LABEL'),
    items: t(
      'SCREEN.SELLER_REGISTRATION.SELLER_ONLINE_SHOPPING_ITEMS_LIST_LABEL',
    ),
    orders: t(
      'SCREEN.SELLER_REGISTRATION.SELLER_ONLINE_SHOPPING_ORDER_FULFILLMENT_LABEL',
    ),
  };

  // Fetch seller data and user settings on component mount
  useEffect(() => {
    checkAndAutoLoginUser(currentUser, authenticateUser);

    const getSellerData = async () => {
      try {
        const data = await fetchSellerRegistration();
        if (data) {
          setDbSeller(data);
        } else {
          setDbSeller(null);
        }
      } catch (error) {
        logger.error('Error fetching seller data:', error);
        setError('Error fetching seller data.');
      } finally {
        setLoading(false);
      }
    };

    const getUserSettingsData = async () => {
      try {
        const settings = await fetchUserSettings();
        if (settings) {
          logger.info('Fetched user settings data successfully:', { settings });
          setDbUserSettings(settings);
        } else {
          logger.info('User settings not found.');
          setDbUserSettings(null);
        }
      } catch (error) {
        logger.error('Error fetching user settings data:', error);
      }
    };

    const getToggleData = async () => {
      try {
        const toggle = await fetchToggle('onlineShoppingFeature');
        setOnlineShoppingEnabled(toggle.enabled);
      } catch (error) {
        logger.error('Error fetching toggle:', error);
      }
    };

    getSellerData();
    getUserSettingsData();
    getToggleData();
  }, [currentUser]);

  // Initialize formData with dbSeller values if available
  useEffect(() => {
    if (dbSeller) {
      setFormData({
        sellerName: dbSeller.name || currentUser?.user_name || '',
        sellerType:
          dbSeller.seller_type || getSellerCategoryOptions(t)[2].value,
        sellerDescription: dbSeller.description || '',
        sellerAddress: dbSeller.address || '',
        email: dbUserSettings?.email || '',
        phone_number: dbUserSettings?.phone_number || '',
        image: dbSeller.image || '',
        fulfillment_method:
          dbSeller.fulfillment_method || FulfillmentType.CollectionByBuyer,
        fulfillment_description: dbSeller.fulfillment_description || '',
      });
    } else {
      setFormData({
        sellerName: currentUser?.pi_username || '',
        sellerType: getSellerCategoryOptions(t)[2].value,
        sellerDescription: translatedPreFilledText['seller-description'],
        sellerAddress: translatedPreFilledText['seller-address'],
        email: '',
        phone_number: dbUserSettings?.phone_number || '',
        image: '',
        fulfillment_method: FulfillmentType.CollectionByBuyer,
        fulfillment_description: '',
      });
    }
  }, [dbSeller, dbUserSettings]);

  // Handle form changes
  useEffect(() => {
    const { sellerName, sellerType, sellerDescription, sellerAddress } =
      formData;
    setIsFormValid(
      !!(sellerName && sellerType && sellerDescription && sellerAddress),
    );
  }, [formData]);

  // function preview image upload
  useEffect(() => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setPreviewImage(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  // set preview image from seller or fallback to user preferences
  useEffect(() => {
    if (dbSeller?.image) {
      setPreviewImage(dbSeller.image);
    } else if (dbUserSettings?.image) {
      setPreviewImage(dbUserSettings.image);
    }
  }, [dbSeller, dbUserSettings]);

  const handleChange = (
    e:
      | React.ChangeEvent<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >
      | { name: string; value: string },
  ) => {
    // handle such scenarios where the event might not have the typical e.target structure i.e., PhoneInput.
    const name = 'target' in e ? e.target.name : e.name;
    const value = 'target' in e ? e.target.value : e.value;

    // Create a new object with the updated form data
    const updatedFormData = {
      ...formData,
      [name]: value,
    };
    setFormData(updatedFormData);

    // enable or disable save button based on form inputs
    const isFormFilled = Object.values(updatedFormData).some((v) => v !== '');
    setIsSaveEnabled(isFormFilled && isFormValid);
  };

  // Handle image upload
  const handleAddImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]; // only take the first file
    if (selectedFile) {
      setFile(selectedFile);

      const objectUrl = URL.createObjectURL(selectedFile);
      setPreviewImage(objectUrl);
      logger.info('Image selected for upload:', { selectedFile });

      setIsSaveEnabled(true);
    }
  };

  const handleNavigation = (nextLink: string) => {
    setLinkUrl(nextLink);

    if (isSaveEnabled) {
      setShowConfirmDialog(true); // Show confirm dialog when save is enabled
    } else {
      router.push(nextLink); // Direct navigation if save is not enabled
    }
  };

  const handleSave = async () => {
    // Check if user is authenticated and form is valid
    if (!currentUser) {
      logger.warn('Form submission failed: User not authenticated.');
      showAlert(
        t('SHARED.VALIDATION.SUBMISSION_FAILED_USER_NOT_AUTHENTICATED'),
      );
      return;
    }

    preFilledFields.forEach(({ fieldName, preFilledTextKey }) => {
      removePrefilledText(formData, fieldName, preFilledTextKey);
    });

    const formDataToSend = new FormData();
    formDataToSend.append('name', removeUrls(formData.sellerName));
    formDataToSend.append('seller_type', formData.sellerType);
    formDataToSend.append(
      'description',
      removeUrls(formData.sellerDescription),
    );
    formDataToSend.append('address', removeUrls(formData.sellerAddress));
    formDataToSend.append(
      'email',
      removeUrlsFromEmailField(formData.email ?? ''),
    );
    formDataToSend.append(
      'phone_number',
      formData.phone_number?.toString() ?? '',
    );
    formDataToSend.append('fulfillment_method', formData.fulfillment_method);
    formDataToSend.append(
      'fulfillment_description',
      removeUrls(formData.fulfillment_description),
    );
    // hardcode the value until the form element is built
    formDataToSend.append('order_online_enabled_pref', 'false');

    const mapCenter =
      dbSeller?.sell_map_center || dbUserSettings?.search_map_center;
    formDataToSend.append('sell_map_center', JSON.stringify(mapCenter));
    // Add the image if it exists
    if (file) {
      formDataToSend.append('image', file);
    }
    try {
      const data = await registerSeller(formDataToSend);
      if (data.seller) {
        setDbSeller(data.seller);
        setIsSaveEnabled(false);
        logger.info('Seller registration saved successfully:', { data });
        showAlert(
          t(
            'SCREEN.SELLER_REGISTRATION.VALIDATION.SUCCESSFUL_REGISTRATION_SUBMISSION',
          ),
        );

        // Fetch updated user settings
        const updatedUserSettings = await fetchUserSettings();
        setDbUserSettings(updatedUserSettings);
      }
    } catch (error) {
      logger.error('Error saving seller registration:', error);
      showAlert(
        t(
          'SCREEN.SELLER_REGISTRATION.VALIDATION.FAILED_REGISTRATION_SUBMISSION',
        ),
      );
    }
  };

  const translatedPreFilledText = {
    'seller-description': t(
      'SCREEN.SELLER_REGISTRATION.SELLER_DETAILS_PLACEHOLDER',
    ),
    'seller-address': t(
      'SCREEN.SELLER_REGISTRATION.SELLER_ADDRESS_LOCATION_PLACEHOLDER',
    ),
  };

  const preFilledFields: {
    fieldName: keyof IFormData;
    preFilledTextKey: keyof typeof translatedPreFilledText;
  }[] = [
    { fieldName: 'sellerDescription', preFilledTextKey: 'seller-description' },
    { fieldName: 'sellerAddress', preFilledTextKey: 'seller-address' },
  ];

  const removePrefilledText = (
    formData: IFormData,
    fieldName: keyof IFormData,
    prefilledTextKey: keyof typeof translatedPreFilledText,
  ) => {
    const currentValue = formData[fieldName];
    const preFilledText = translatedPreFilledText[prefilledTextKey];

    if (currentValue) {
      const updatedValue = currentValue.replace(preFilledText, '').trim();
      formData[fieldName] = updatedValue;
    }
  };

  if (loading) {
    logger.info('Loading Seller Registration Form.');
    return <Skeleton type="seller_registration" />;
  }

  const reviewsHref = dbSeller
    ? `/${locale}/seller/reviews/${dbSeller.seller_id}?user_name=${currentUser?.pi_username}`
    : '#';

  // ─── Render ──────────────────────────────────────────────────────────────────
  // Fixed-height column: the header block (page header, tab shuttle, tab title)
  // never scrolls; only the body region below it does.
  return (
    <>
      <div
        ref={pageRef}
        style={{ height: pageHeight ?? '100dvh' }}
        className="flex flex-col overflow-hidden w-full md:w-[500px] md:mx-auto p-4">
        {/* Fixed header: page header + tab shuttle + active tab title */}
        <div className="shrink-0">
          <div className="w-full flex flex-col items-center">
            <h3 className="text-gray-400 text-sm flex items-center">
              {dbSeller ? dbSeller.name : ''}
              {userMembership && (
                <MembershipIcon
                  category={userMembership?.membership_class}
                  className="ml-1"
                  styleComponent={{
                    display: 'inline-block',
                    objectFit: 'contain',
                    verticalAlign: 'middle',
                  }}
                />
              )}
            </h3>
            <h1 className={HEADER}>
              {t('SCREEN.SELLER_REGISTRATION.SELLER_REGISTRATION_HEADER')}
            </h1>
            <p className="text-gray-400 text-sm text-center">
              {dbSeller
                ? dbSeller.isRestricted
                  ? t('SCREEN.SELLER_REGISTRATION.SELLER_RESTRICTION_MESSAGE')
                  : translateSellerCategory(dbSeller.seller_type, t)
                : ''}
            </p>
          </div>

          <TabShuttle
            tabs={tabs}
            selectedTabId={selectedTab}
            onTabChange={(id) => setSelectedTab(id as TabId)}
          />

          <h2 className={`${SUBHEADER} mt-4`}>{tabTitles[selectedTab]}</h2>
        </div>

        {/* Scrollable body. min-h-0 lets this flex child shrink so it scrolls
            instead of growing the page; key resets scroll when switching tabs. */}
        <div
          key={selectedTab}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {/* ── Details ── */}
          {selectedTab === 'details' && (
            <>
              <div className="mb-2">
                <TextArea
                  placeholder={t(
                    'SCREEN.SELLER_REGISTRATION.SELLER_DETAILS_PLACEHOLDER',
                  )}
                  name="sellerDescription"
                  value={formData.sellerDescription}
                  onChange={handleChange}
                  styles={{ height: '200px' }}
                />
              </div>

              <Link
                href={{
                  pathname: `/${locale}/map-center`, // Path to MapCenter component
                  query: { entryType: 'sell' }, // Passing 'sell' as entryType
                }}>
                <Button
                  label={t('SCREEN.SELLER_REGISTRATION.SELLER_SELL_CENTER')}
                  styles={{
                    color: '#ffc153',
                    height: '40px',
                    padding: '10px',
                    marginLeft: 'auto',
                  }}
                />
              </Link>

              <div className="mb-4">
                <Input
                  label={t(
                    'SCREEN.SELLER_REGISTRATION.SELLER_RETAIL_OUTLET_NAME',
                  )}
                  name="sellerName"
                  type="text"
                  value={formData.sellerName}
                  onChange={handleChange}
                />

                {formData.sellerType !== 'restrictedSeller' ? (
                  <Select
                    label={t(
                      'SCREEN.SELLER_REGISTRATION.SELLER_TYPE.SELLER_TYPE_LABEL',
                    )}
                    name="sellerType"
                    value={formData.sellerType}
                    onChange={handleChange}
                    options={getSellerCategoryOptions(t)}
                  />
                ) : (
                  <Input
                    label={t(
                      'SCREEN.SELLER_REGISTRATION.SELLER_TYPE.SELLER_TYPE_LABEL',
                    )}
                    name="sellerType"
                    value={t(
                      'SCREEN.SELLER_REGISTRATION.SELLER_TYPE.SELLER_TYPE_OPTIONS.RESTRICTED_SELLER',
                    )}
                    style={{
                      backgroundColor: '#d0d0d0',
                      cursor: 'not-allowed',
                    }}
                    disabled
                  />
                )}
                <TextArea
                  label={t(
                    'SCREEN.SELLER_REGISTRATION.SELLER_ADDRESS_LOCATION_LABEL',
                  )}
                  placeholder={t(
                    'SCREEN.SELLER_REGISTRATION.SELLER_ADDRESS_LOCATION_PLACEHOLDER',
                  )}
                  name="sellerAddress"
                  value={formData.sellerAddress}
                  onChange={handleChange}
                />
              </div>
              <div className="mb-4">
                <FileInput
                  label={t('SHARED.PHOTO.MISC_LABELS.SELLER_IMAGE_LABEL')}
                  imageUrl={previewImage}
                  handleAddImage={handleAddImage}
                />
              </div>

              <TrustMeter
                ratings={
                  dbUserSettings
                    ? dbUserSettings.trust_meter_rating
                    : placeholderSeller.trust_meter_rating
                }
              />
              <div className="flex items-center justify-between mt-3 mb-5">
                <p className="text-sm">
                  {t('SCREEN.BUY_FROM_SELLER.REVIEWS_SCORE_MESSAGE', {
                    seller_review_rating: dbSeller
                      ? dbSeller.average_rating.$numberDecimal
                      : placeholderSeller.average_rating,
                  })}
                </p>
                {!isSaveEnabled ? (
                  <Link href={reviewsHref}>
                    <OutlineBtn
                      disabled={!currentUser}
                      label={t('SHARED.CHECK_REVIEWS')}
                    />
                  </Link>
                ) : (
                  <OutlineBtn
                    disabled={!currentUser}
                    label={t('SHARED.CHECK_REVIEWS')}
                    onClick={() => handleNavigation(reviewsHref)}
                  />
                )}
              </div>

              <div className="text-sm mb-3">
                <span className="font-bold">
                  {t('SHARED.USER_INFORMATION.PI_USERNAME_LABEL') + ': '}
                </span>
                <span>{currentUser ? currentUser.pi_username : ''}</span>
              </div>
              <div className="text-sm mb-3">
                <span className="font-bold">
                  {t('SHARED.USER_INFORMATION.NAME_LABEL') + ': '}
                </span>
                <span>
                  {dbUserSettings
                    ? dbUserSettings.user_name
                    : currentUser?.user_name}
                </span>
              </div>
              <div className="mb-4">
                <TelephoneInput
                  label={t('SCREEN.SELLER_REGISTRATION.PHONE_NUMBER_LABEL')}
                  value={formData.phone_number}
                  name="phone_number"
                  onChange={(value: any) =>
                    handleChange({ name: 'phone_number', value })
                  }
                  smartCaret={false}
                />
              </div>
              <div className="mb-4">
                <Input
                  label={t('SCREEN.SELLER_REGISTRATION.EMAIL_LABEL')}
                  placeholder=""
                  type="email"
                  name="email"
                  value={formData.email ? formData.email : ''}
                  onChange={handleChange}
                />
              </div>
              <p className="text-gray-400 text-sm -mt-3 mb-5">
                {t('SCREEN.SELLER_REGISTRATION.CONTACT_PUBLIC_NOTE')}
              </p>
            </>
          )}

          {/* ── Online shopping: items & fulfillment ── */}
          {selectedTab === 'items' && isOnlineShoppingEnabled && (
            <div className="rounded-md">
              {dbSeller && <OnlineShopping dbSeller={dbSeller} />}
              <Select
                label={t(
                  'SCREEN.SELLER_REGISTRATION.FULFILLMENT_METHOD_TYPE.FULFILLMENT_METHOD_TYPE_LABEL',
                )}
                name="fulfillment_method"
                options={getFulfillmentMethodOptions(t)}
                value={formData.fulfillment_method}
                onChange={handleChange}
              />
              <h2 className={SUBHEADER}>
                {t(
                  'SCREEN.SELLER_REGISTRATION.FULFILLMENT_METHOD_TYPE.FULFILLMENT_METHOD_TYPE_LABEL',
                )}
              </h2>
              <TextArea
                label={t(
                  'SCREEN.SELLER_REGISTRATION.SELLER_TO_BUYER_FULFILLMENT_INSTRUCTIONS_LABEL',
                )}
                placeholder={t(
                  'SCREEN.SELLER_REGISTRATION.SELLER_TO_BUYER_FULFILLMENT_INSTRUCTIONS_PLACEHOLDER',
                )}
                name="fulfillment_description"
                type="text"
                value={formData.fulfillment_description}
                onChange={handleChange}
              />
            </div>
          )}

          {/* ── Online shopping: order fulfillment ── */}
          {selectedTab === 'orders' && isOnlineShoppingEnabled && dbSeller && (
            <ListOrder
              user_id={dbSeller.seller_id}
              user_name={dbSeller.name}
              seller_type={dbSeller.seller_type}
            />
          )}

          {/* One shared Save button for every tab that edits the seller form */}
          {FORM_TABS.includes(selectedTab) && (
            <div className="mb-4 mt-3 ml-auto w-min">
              <Button
                label={t('SHARED.SAVE')}
                disabled={!isSaveEnabled}
                styles={{
                  color: '#ffc153',
                  height: '40px',
                  padding: '10px 15px',
                }}
                onClick={handleSave}
              />
            </div>
          )}
        </div>

        <ConfirmDialog
          show={showConfirmDialog}
          onClose={() => setShowConfirmDialog(false)}
          onConfirm={setShowConfirmDialog}
          message={t('SHARED.CONFIRM_DIALOG')}
          url={linkUrl}
        />
      </div>
    </>
  );
};

export default SellerRegistrationForm;