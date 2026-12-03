import axiosClient from "./client";
import { PaymentDataType, PaymentDTO } from "@/constants/types";
import logger from '../../logger.config.mjs';

const config = {headers: {'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'}};

export const onIncompletePaymentFound = (payment: PaymentDTO) => {
  return axiosClient.post('/payments/incomplete', {payment}, config);
}

/**
 * Starts a Pi payment.
 * @param onComplete  called when the payment completes
 * @param onFail      called when a server call fails
 * @param onCancelled optional; called when the user or Pi Network cancels the payment.
 *                    When omitted, cancellations keep the legacy behaviour of calling onComplete.
 */
export const payWithPi = async (
  paymentData: PaymentDataType,
  onComplete: any,
  onFail: any,
  onCancelled?: (data?: any) => void
) => {
  const onReadyForServerApproval = (paymentId: string) => {
    axiosClient.post('/payments/approve', {paymentId}, config);
  }

  const onReadyForServerCompletion = (paymentId: string, txid: string) => {
    axiosClient.post('/payments/complete', { paymentId, txid }, config).then((res) => {
      logger.info('Payment completed successfully: ', res.data);
      onComplete(res.data);
    }).catch((error) => {
      logger.error('Error completing payment: ', error);
      onFail(error);
    });
  }

  const onCancel = (paymentId: string) => {
    axiosClient.post('/payments/cancelled-payment', { paymentId }, config).then((res)=>{
      (onCancelled ?? onComplete)(res.data);
    }).catch((error) => {
      logger.error('Error completing payment: ', error);
      onFail(error);
    });

    return
  }

  const onError = (error: Error, paymentDTO?: PaymentDTO) => {
    if (paymentDTO) {
      return axiosClient.post('/payments/error', { paymentDTO, error }, config).then((res)=>{
        // With a blockchain transaction the backend completes the payment; otherwise it cancels it
        if (paymentDTO.transaction) {
          onComplete(res.data);
        } else {
          (onCancelled ?? onComplete)(res.data);
        }
      }).catch((error) => {
        logger.error('Error completing payment: ', error);
        onFail(error);
      });
    }
    // No payment was created (e.g. the payment dialog failed to open)
    logger.error('Pi payment error without payment details: ', error);
    (onCancelled ?? onFail)(error);
  }

  const callbacks = {
    onReadyForServerApproval,
    onReadyForServerCompletion,
    onIncompletePaymentFound,
    onCancel,
    onError
  };

  const paymentId = await window.Pi.createPayment(
    paymentData,
    {...callbacks}
  );

  logger.info('created new payment Id: ', paymentId);

  return paymentId;
}
