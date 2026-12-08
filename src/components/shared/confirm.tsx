import { useTranslations } from "next-intl";
import { useRouter } from 'next/navigation';
import React, { SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import { IoMdClose } from 'react-icons/io';

const ConfirmDialog = ({ show, onClose, message, url } : any) => {
  const t = useTranslations();
  const router = useRouter();
    
  const handleClicked = () => {
    router.push(url);
  }

  if (!show) return null;

  return createPortal(
    <div className="fixed inset-0 flex items-end justify-center bg-black bg-opacity-50 z-50 pb-[18vh] sm:pb-[14vh]">
      <div className="bg-white rounded-lg p-6 w-full max-w-md mx-6 sm:mx-auto relative shadow-lg">
        <button
          onClick={onClose}
          className="absolute top-3 right-3"
        >
          <IoMdClose size={24} className="text-gray-600 hover:text-gray-800" />
        </button>
        <div className="text-center mt-5">
          <p className="text-lg mb-4">{message}</p>
          <div className="flex justify-center space-x-4">
            <button
              onClick={handleClicked}
              className="px-4 py-2 bg-primary text-secondary text-xl rounded-md"
            >
              {t('SHARED.CONFIRM')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

// showCancel / centered are opt-in so existing callers keep their current layout.
export const ConfirmDialogX = ({ toggle, handleClicked, message, showCancel = false, centered = false }:any) => {
  const t = useTranslations();

  return createPortal(
    <div className={`fixed inset-0 flex justify-center bg-black bg-opacity-50 z-50 ${centered ? 'items-center' : 'items-end pb-[18vh] sm:pb-[14vh]'}`}>
      <div className="bg-white rounded-lg p-6 w-full max-w-md mx-6 sm:mx-auto relative shadow-lg">
        <button
          onClick={toggle}
          className="absolute top-3 right-3"
        >
          <IoMdClose size={24} className="text-gray-600 hover:text-gray-800" />
        </button>
        <div className="text-center mt-5">
          <p className="text-lg mb-4 whitespace-pre-line">{message}</p>
          <div className="flex justify-center space-x-4">
            <button
              onClick={handleClicked}
              className="px-4 py-2 bg-primary text-secondary text-xl rounded-md"
            >
              {t('SHARED.CONFIRM')}
            </button>
            {showCancel && (
              <button
                onClick={toggle}
                className="px-4 py-2 border border-primary text-primary text-xl rounded-md"
              >
                {t('SHARED.CANCEL')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export const Notification:React.FC<{
  message: string;
  showDialog: boolean;
  setShowDialog: React.Dispatch<SetStateAction<boolean>>;
  showCancel?: boolean;
}> = ({ message, showDialog, setShowDialog, showCancel = false }) => {
  const t = useTranslations();

  const onClose = () => {
    setShowDialog(false);
  }

  return (
    <div className={`absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 z-20 ${!showDialog? 'hidden': ''}`}>
      <div className="bg-white rounded-lg p-6 w-full max-w-md mx-6 sm:mx-auto relative shadow-lg">
        <button
          onClick={onClose}
          className="absolute top-3 right-3"
        >
          <IoMdClose size={24} className="text-gray-600 hover:text-gray-800" />
        </button>
        <div className="text-center mt-5">
          <p className="text-lg mb-4 whitespace-pre-line">{message}</p>
          {showCancel && (
            <button
              onClick={onClose}
              className="px-4 py-2 border border-primary text-primary text-xl rounded-md"
            >
              {t('SHARED.CANCEL')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default ConfirmDialog;