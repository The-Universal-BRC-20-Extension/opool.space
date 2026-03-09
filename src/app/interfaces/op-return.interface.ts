export interface OpReturnMessage {
  op_return_number: number;
  txid: string;
  vout_index: number;
  block_height: number;
  block_hash: string;
  tx_index: number;
  timestamp: string;
  raw_data_hex: string;
  data_size: number;
  decoded_text?: string;
  is_human_readable: boolean;
  mime_type?: string;
  encoding?: string;
  protocol?: string;
  creator_address?: string;
  owner_address?: string;
  created_at: string;
}

export interface OpReturnMessagesResponse {
  messages: OpReturnMessage[];
  total: number;
  limit: number;
  offset: number;
  sort: 'oldest' | 'newest';
}














