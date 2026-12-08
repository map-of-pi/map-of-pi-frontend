import axios from "axios";
import axiosClient from "@/config/client";
import { IGift, IMembership, IVoucher, MembershipClassType, VoucherRewardType } from "@/constants/types";
import logger from "../../logger.config.mjs"
import { getApiError } from "@/utils/getApiError";

export interface IUserVouchersResult {
  success: boolean;
  vouchers?: IVoucher[];
  error?: string;
}

export interface IVoucherRedemptionResult {
  success: boolean;
  membership?: IMembership;
  error?: string;
}

export const fetchUserVouchers = async (): Promise<IUserVouchersResult> => {
  try {
    logger.info(`get user voucher`);
    const response = await axiosClient.get("/voucher/user-vouchers");

    logger.info(`user vouchers response received with Status ${response.status}`, {
      response
    });

    if (response.status === 204) {
      return {
        success: true,
        vouchers: []
      };
    }

    if (response.status !== 200) {
      logger.info(`Invalid user voucher successful, ${response.data.message}`);

      return {
        success: false,
        error: response.data.message
      }
    }

    return response.data;
  } catch (error) {
    logger.error('get user voucher encountered an error:', error);
    return {
      success: false,
      error: axios.isAxiosError(error)
        ? error.response?.data?.message || "Unexpected error getting user voucher. Please try again later."
        : "Unexpected error getting user voucher. Please try again later."
    };
  }
};

// Redeem the voucher and return the updated membership if successful
export const redeemVoucher = async (voucher_id: string): Promise<IVoucherRedemptionResult> => {
  try {
    logger.info(`Redeeming user voucher`);

    const response = await axiosClient.post("/voucher/redeem", { voucher_id });
    if (response.status === 400) {
      logger.info(`Invalid user voucher successful, ${response.data.message}`);

      return {
        success: false,
        error: response.data.message
      }
    }
    return response.data;
  } catch (error) {
    logger.error('Redeem user voucher encountered an error:', error);
    return {
      success: false,
      error: axios.isAxiosError(error)
        ? error.response?.data?.message || "Unexpected error redeeming voucher. Please try again later."
        : "Unexpected error redeeming voucher. Please try again later."
    };
  }
};

/**
 * Whether the Pioneer already holds an unused, unexpired voucher with the same
 * code and reward. Informational only (duplicates are allowed); throws on failure.
 */
export const checkUnusedDuplicateVoucher = async (params: {
  pi_username: string,
  voucher_code: string,
  membership_class: VoucherRewardType,
}): Promise<boolean> => {
  try {
    const response = await axiosClient.get("/voucher/unused-duplicate", { params });
    return response.data?.exists === true;
  } catch (error) {
    logger.error('Unused duplicate voucher check encountered an error:', getApiError(error));
    throw new Error(getApiError(error, "Unable to check existing vouchers."));
  }
};

export interface IAddVoucherResult {
  success: boolean;
  voucher?: IVoucher;
  error?: string;
}

// Backend validation failures return { message: 'Invalid request', errors: { field: [msg] } };
// surface the field messages instead of the generic summary.
const getAddVoucherError = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    const fieldErrors = error.response?.data?.errors;
    if (fieldErrors && typeof fieldErrors === 'object') {
      const messages = Object.values(fieldErrors as Record<string, unknown>)
        .flat()
        .filter((message): message is string => typeof message === 'string' && message.length > 0);
      if (messages.length > 0) return messages.join('\n');
    }
  }
  return getApiError(error, "Unexpected error assigning voucher. Please try again later.");
};

export const addVoucher = async (body: {
  pi_username: string,
  voucher_code: string,
  membership_class: VoucherRewardType,
  validity_period: number,
}): Promise<IAddVoucherResult> => {
  try {
    logger.info(`Assigning voucher to user`);

    const response = await axiosClient.post("/voucher/add", body);
    return response.data;
  } catch (error) {
    const message = getAddVoucherError(error);
    logger.error('Assign user voucher encountered an error:', message);
    return {
      success: false,
      error: message
    };
  }
};

export interface IVoucherStackResult {
  success: boolean;
  membership?: IMembership;
  cost?: number;
  stacked_value?: number;
  fill?: number;
  error?: string;
}

// Redeem a fully-covered voucher stack (Stack & Fill with no Pay with Pi fill)
export const redeemVoucherStack = async (
  voucher_ids: string[],
  membership_class: MembershipClassType
): Promise<IVoucherStackResult> => {
  try {
    logger.info('Redeeming voucher stack');
    const response = await axiosClient.post("/voucher/stack-redeem", { voucher_ids, membership_class });
    return response.data;
  } catch (error) {
    const message = getApiError(error, "Unexpected error redeeming vouchers. Please try again later.");
    logger.error('Redeem voucher stack encountered an error:', message);
    return { success: false, error: message };
  }
};

export interface IGiftResult {
  success: boolean;
  gift?: IGift;
  error?: string;
}

// Create a pending gift; the Gift Pi payment references the returned gift _id
export const createGift = async (body: {
  receiver_username: string,
  membership_class: VoucherRewardType,
  rating: number,
  comment: string,
  image?: File | null,
}): Promise<IGiftResult> => {
  try {
    logger.info('Creating gift');
    const formData = new FormData();
    formData.append('receiver_username', body.receiver_username);
    formData.append('membership_class', body.membership_class);
    formData.append('rating', String(body.rating));
    formData.append('comment', body.comment);
    if (body.image) formData.append('image', body.image);

    const response = await axiosClient.post("/voucher/gift", formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  } catch (error) {
    const message = getApiError(error, "Unexpected error creating gift. Please try again later.");
    logger.error('Create gift encountered an error:', message);
    return { success: false, error: message };
  }
};

// Fetch a gift created by the current user (its voucher code is set once the payment completes)
export const fetchGift = async (gift_id: string): Promise<IGiftResult> => {
  try {
    const response = await axiosClient.get(`/voucher/gift/${gift_id}`);
    return response.data;
  } catch (error) {
    const message = getApiError(error, "Unexpected error getting gift. Please try again later.");
    logger.error('Fetch gift encountered an error:', message);
    return { success: false, error: message };
  }
};
