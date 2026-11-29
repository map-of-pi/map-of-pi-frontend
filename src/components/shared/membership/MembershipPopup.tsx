'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { IoMdClose } from 'react-icons/io';
import logger from '../../../../logger.config.mjs';

interface MembershipPopupProps {
  message: string;
  onClose: () => void;
  /** Shows a Copy button that copies the message text to the clipboard. */
  allowCopy?: boolean;
}

/**
 * Message popup overlaying a membership tab (payment cancelled, gift successful, ...).
 */
export default function MembershipPopup({ message, onClose, allowCopy }: MembershipPopupProps) {
  const t = useTranslations();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
    } catch (error) {
      logger.error('Failed to copy popup message', { error });
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 flex items-end justify-center bg-black bg-opacity-50 z-50 pb-[18vh] sm:pb-[14vh]"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-lg p-6 w-full max-w-md mx-6 sm:mx-auto relative shadow-lg">
        <button onClick={onClose} className="absolute top-3 right-3" aria-label={t('SCREEN.MEMBERSHIP.POPUP.CLOSE')}>
          <IoMdClose size={24} className="text-gray-600 hover:text-gray-800" />
        </button>
        <div className="text-center mt-5">
          {/* select-text so the message can also be highlighted and copied manually */}
          <p className="text-lg mb-4 select-text break-words">{message}</p>
          <div className="flex justify-center space-x-4">
            {allowCopy && (
              <button onClick={handleCopy} className="px-4 py-2 bg-primary text-secondary text-xl rounded-md">
                {copied ? t('SCREEN.MEMBERSHIP.POPUP.COPIED') : t('SCREEN.MEMBERSHIP.POPUP.COPY')}
              </button>
            )}
            <button onClick={onClose} className="px-4 py-2 bg-primary text-secondary text-xl rounded-md">
              {t('SCREEN.MEMBERSHIP.POPUP.CLOSE')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
