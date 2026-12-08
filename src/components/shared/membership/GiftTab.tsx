'use client';

import { useTranslations } from 'next-intl';
import { useContext, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/shared/Forms/Buttons/Buttons';
import { FileInput, TextArea } from '@/components/shared/Forms/Inputs/Inputs';
import MembershipIcon from '@/components/shared/membership/MembershipIcon';
import MembershipPopup from '@/components/shared/membership/MembershipPopup';
import { payWithPi } from '@/config/payment';
import {
  MappiCreditType,
  MembershipClassType,
  MembershipOption,
  PaymentDataType,
  PaymentType,
  VoucherRewardType,
} from '@/constants/types';
import { createGift, fetchGift } from '@/services/voucherApi';
import { removeUrls } from '@/utils/sanitize';
import { AppContext } from '../../../../context/AppContextProvider';
import logger from '../../../../logger.config.mjs';

export const MAP_OF_PI_APP_URL = 'https://mapofpi7689.pinet.com';

const SUBHEADER = 'font-bold mb-2';
const ICON_STYLE = { display: 'inline-block', objectFit: 'contain', verticalAlign: 'middle' } as const;
const ACTION_BUTTON_STYLE = { color: '#ffc153', height: '40px', padding: '10px 15px' };
const DELIGHT = 5;

interface GiftTabProps {
  membershipList: MembershipOption[];
}

const GiftTab = ({ membershipList }: GiftTabProps) => {
  const t = useTranslations();
  const { currentUser, showAlert, isSaveLoading, setIsSaveLoading } = useContext(AppContext);

  const emojis = [
    { name: t('SHARED.REACTION_RATING.EMOTIONS.DESPAIR'), unicode: '😠', value: 0 },
    { name: t('SHARED.REACTION_RATING.EMOTIONS.SAD'), unicode: '🙁', value: 2 },
    { name: t('SHARED.REACTION_RATING.EMOTIONS.OKAY'), unicode: '🙂', value: 3 },
    { name: t('SHARED.REACTION_RATING.EMOTIONS.HAPPY'), unicode: '😃', value: 4 },
    { name: t('SHARED.REACTION_RATING.EMOTIONS.DELIGHT'), unicode: '😍', value: DELIGHT },
  ];

  const [receiver, setReceiver] = useState('');
  const [receiverFocused, setReceiverFocused] = useState(false);
  const [selectedClass, setSelectedClass] = useState<VoucherRewardType>(MembershipClassType.GREEN);
  const [rating, setRating] = useState<number>(DELIGHT);
  const [comment, setComment] = useState<string>(t('SCREEN.MEMBERSHIP.GIFT.DEFAULT_REVIEW_COMMENT'));
  const [image, setImage] = useState<File | null>(null);
  const [previewImage, setPreviewImage] = useState('');
  const [popupMessage, setPopupMessage] = useState<string | null>(null);
  const [popupAllowsCopy, setPopupAllowsCopy] = useState(false);

  // Every paid membership tier plus mappi can be gifted
  const giftOptions = useMemo(
    () => membershipList.filter((m) => m.value !== MembershipClassType.CASUAL),
    [membershipList]
  );
  const giftCost = giftOptions.find((m) => m.value === selectedClass)?.cost ?? 0;

  useEffect(() => {
    if (!image) return;
    const url = URL.createObjectURL(image);
    setPreviewImage(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  const handleAddImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setImage(file);
  };

  const showPopup = (message: string, allowCopy = false) => {
    setPopupAllowsCopy(allowCopy);
    setPopupMessage(message);
  };

  const handleGiftCompleted = async (giftId: string) => {
    const result = await fetchGift(giftId);
    const voucherCode = result.gift?.voucher_code ?? '';
    setIsSaveLoading(false);
    showPopup(
      t('SCREEN.MEMBERSHIP.GIFT.SUCCESS_MESSAGE', { voucher_code: voucherCode, url: MAP_OF_PI_APP_URL }),
      true
    );
  };

  const handleSend = async () => {
    if (!currentUser?.pi_uid) {
      return showAlert(t('SCREEN.MEMBERSHIP.VALIDATION.USER_NOT_LOGGED_IN_PAYMENT_MESSAGE'));
    }
    const receiverUsername = receiver.trim();
    if (!receiverUsername) {
      return showAlert(t('SCREEN.MEMBERSHIP.GIFT.RECEIVER_REQUIRED_MESSAGE'));
    }
    if (receiverUsername.toLowerCase() === currentUser.pi_username?.toLowerCase()) {
      return showAlert(t('SCREEN.MEMBERSHIP.GIFT.SELF_GIFT_MESSAGE'));
    }

    setIsSaveLoading(true);

    const created = await createGift({
      receiver_username: receiverUsername,
      membership_class: selectedClass,
      rating,
      comment: removeUrls(comment),
      image,
    });

    if (!created.success || !created.gift) {
      setIsSaveLoading(false);
      return showAlert(created.error || t('SCREEN.MEMBERSHIP.GIFT.FAILED_MESSAGE'));
    }

    const gift = created.gift;
    const paymentData: PaymentDataType = {
      amount: gift.amount,
      memo: `Map of Pi Gift of ${selectedClass} ${selectedClass === MappiCreditType.SINGLE ? 'mappi' : 'membership'} to ${receiverUsername}`,
      metadata: {
        payment_type: PaymentType.Gift,
        GiftPayment: { gift_id: gift._id },
      },
    };

    try {
      await payWithPi(
        paymentData,
        () => handleGiftCompleted(gift._id),
        (error: unknown) => {
          logger.error('Gift payment failed', { error });
          setIsSaveLoading(false);
          showAlert(t('SCREEN.MEMBERSHIP.GIFT.FAILED_MESSAGE'));
        },
        () => {
          // The screen keeps its state so the gift can be retried
          setIsSaveLoading(false);
          showPopup(t('SCREEN.MEMBERSHIP.GIFT.PAYMENT_CANCELLED_MESSAGE'));
        }
      );
    } catch (error) {
      logger.error('Unable to start gift payment', { error });
      setIsSaveLoading(false);
      showAlert(t('SCREEN.MEMBERSHIP.GIFT.FAILED_MESSAGE'));
    }
  };

  return (
    <div className="w-full h-full">
      <div className="mb-4">
        <label htmlFor="gift-receiver" className={`block ${SUBHEADER}`}>
          {t('SCREEN.MEMBERSHIP.GIFT.RECEIVER_LABEL')}
        </label>
        <input
          id="gift-receiver"
          type="text"
          value={receiver}
          // The prompt disappears as soon as the field is selected
          placeholder={receiverFocused ? '' : t('SCREEN.MEMBERSHIP.GIFT.RECEIVER_PLACEHOLDER')}
          onFocus={() => setReceiverFocused(true)}
          onBlur={() => setReceiverFocused(false)}
          onChange={(e) => setReceiver(e.target.value)}
          autoComplete="off"
          className="p-[10px] block w-full rounded-xl border-[#BDBDBD] text-[#333333] outline-0 bg-transparent border-[2px] focus:border-[#1d724b]"
        />
      </div>

      <h2 className={SUBHEADER}>{t('SCREEN.MEMBERSHIP.GIFT.PICK_GIFT_LABEL')}</h2>
      <div role="radiogroup" className="mb-3">
        {giftOptions.map((option) => (
          <label key={option.value} className="mb-1 flex gap-2 items-center cursor-pointer text-nowrap">
            <input
              type="radio"
              name="giftMembership"
              value={option.value}
              checked={selectedClass === option.value}
              onChange={() => setSelectedClass(option.value)}
              className="accent-green-700"
            />
            {option.value === MappiCreditType.SINGLE
              ? `${option.value} mappi`
              : `${option.value} ${t('SCREEN.MEMBERSHIP.PICK_MEMBERSHIP_DURATION_IN_WEEKS_LABEL', { duration: option.duration ?? '' })}`}
            <MembershipIcon category={option.value} className="ml-1" styleComponent={ICON_STYLE} />
            <span>{option.cost}Pi</span>
          </label>
        ))}
      </div>

      <div className="mb-5 flex justify-end">
        <Button
          label={`${t('SCREEN.MEMBERSHIP.GIFT.SEND')} (${giftCost}Pi)`}
          disabled={isSaveLoading || giftCost <= 0}
          styles={ACTION_BUTTON_STYLE}
          onClick={handleSend}
        />
      </div>

      <h2 className={SUBHEADER}>{t('SCREEN.MEMBERSHIP.GIFT.REVIEW_LABEL')}</h2>
      <div className="flex flex-wrap justify-between gap-2 mb-3" role="radiogroup">
        {emojis.map((emoji) => (
          <button
            key={emoji.value}
            type="button"
            role="radio"
            aria-checked={rating === emoji.value}
            onClick={() => setRating(emoji.value)}
            className={`flex flex-col items-center rounded-md px-2 py-1 border-2 ${
              rating === emoji.value ? 'border-green-700 bg-green-50' : 'border-transparent'
            }`}
          >
            <span className="text-3xl">{emoji.unicode}</span>
            <span className="text-xs">{emoji.name}</span>
          </button>
        ))}
      </div>

      <div className="mb-3">
        <TextArea
          value={comment}
          maxLength={1024}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setComment(e.target.value)}
        />
      </div>

      <div className="mb-5">
        <FileInput imageUrl={previewImage} handleAddImage={handleAddImage} />
      </div>

      {popupMessage && (
        <MembershipPopup
          message={popupMessage}
          allowCopy={popupAllowsCopy}
          onClose={() => setPopupMessage(null)}
        />
      )}
    </div>
  );
};

export default GiftTab;
