import type { BranchId } from "@/data/company";

export const feedbackStatuses = {
  new: "Mới tiếp nhận",
  in_progress: "Đang xử lý",
  resolved: "Đã xử lý",
} as const;

export type FeedbackStatus = keyof typeof feedbackStatuses;
export type FeedbackTicket = {
  id: string;
  ticket_number: number;
  branch_id: BranchId;
  dining_at: string;
  customer_phone: string;
  staff_name: string;
  content: string;
  status: FeedbackStatus;
  created_at: string;
};
export type FeedbackResult = { error?: string; ticketNumber?: number };
export type FeedbackUpdateResult = { error?: string; success?: string };

export function feedbackReference(number: number) {
  return `FB-${String(number).padStart(6, "0")}`;
}
