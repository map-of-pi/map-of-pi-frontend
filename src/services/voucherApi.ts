import axios from "axios";
import axiosClient from "@/config/client";
import { IMembership, IVoucher, VoucherRewardType } from "@/constants/types";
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
