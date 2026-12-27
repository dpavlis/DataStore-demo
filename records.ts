/** shop.orders, schema version 1 */
export interface Orders {
  order_id: number;
  customer_id: number;
  country: string;
  status: string;
  amount: number;
  ordered_at: string;
}

/** shop.order_comments, schema version 1 */
export interface OrderComments {
  comment_id: string;
  order_id: number;
  author: string;
  text: string;
  created_at: string;
}
