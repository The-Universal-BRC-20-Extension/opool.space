import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class whitenodeService {
  constructor(private http: HttpClient) {}

  // Fetch BRC-20 tickers balance for an address
  getAddressTickersBalance$(address: string): Observable<{
    address: string;
    tickers: { ticker: string; balance: string }[];
    total_tickers: number;
  }> {
    // Local dev uses /whitenode proxy to avoid CORS
    return this.http.get<{
      address: string;
      tickers: { ticker: string; balance: string }[];
      total_tickers: number;
    }>(`/whitenode/api/brc20/addresses/${address}/tickers-balance`);
  }

  // Fetch last N trades for a ticker
  getTickerTrades$(
    ticker: string,
    limit = 21
  ): Observable<{
    code: number;
    data?: { trades: { pricePerTokenSatoshis: string }[] };
  }> {
    return this.http.get<{
      code: number;
      data?: { trades: { pricePerTokenSatoshis: string }[] };
    }>(
      `/whitenode/api/market/v1/brc20/tickers/${encodeURIComponent(
        ticker
      )}/trades?limit=${limit}`
    );
  }

  // Fetch all BRC-20 tickers
  getAllTickers$(): Observable<{
    ticker: string;
    deploy_tx_id: string;
    max_supply: string;
    current_supply: string;
    holders: number;
  }[]> {
    return this.http.get<{
      ticker: string;
      deploy_tx_id: string;
      max_supply: string;
      current_supply: string;
      holders: number;
    }[]>('/whitenode/api/brc20/tickers');
  }

  // Fetch ticker information
  getTickerInfo$(ticker: string): Observable<{
    ticker: string;
    deploy_tx_id: string;
    error?: string;
  }> {
    return this.http.get<{
      ticker: string;
      deploy_tx_id: string;
      error?: string;
    }>(`/whitenode/api/brc20/tickers/${encodeURIComponent(ticker)}`);
  }
}
