import {
  Component,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Subscription, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { whitenodeService } from '@app/services/whitenode.service';

interface AddressTickersResponse {
  address: string;
  tickers: { ticker: string; balance: string }[];
  total_tickers: number;
}

interface TradesResponse {
  code: number;
  data?: { trades: { pricePerTokenSatoshis: string }[] };
}

interface Row {
  ticker: string;
  balance: string; // as string to keep precision
  avgPriceSats: number; // average price per token in sats
  priceBtc: number; // avg sats / 1e8
  valueBtc: number; // balance * priceBtc
  priceUsd: number; // priceBtc * usdPerBtc
  valueUsd: number; // valueBtc * usdPerBtc
}

@Component({
    selector: 'app-address-brc20-balances',
    templateUrl: './address-brc20-balances.component.html',
    styleUrls: ['./address-brc20-balances.component.scss'],
    standalone: false
})
export class AddressBrc20BalancesComponent
  implements OnInit, OnChanges, OnDestroy
{
  @Input() address = '';

  rows: Row[] = [];
  loading = false;
  error?: string;
  private sub?: Subscription;
  private usdPerBtc = 0;

  constructor(
    private http: HttpClient,
    private whitenode: whitenodeService
  ) {}

  ngOnInit(): void {
    if (this.address) this.fetch();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['address'] && this.address) this.fetch();
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  trackByTicker(index: number, row: Row): string {
    return row?.ticker;
  }

  // Format numbers with dynamic precision:
  // >= 1 -> 2 decimals; >= 0.01 -> 4 decimals; else 8 decimals
  formatSmart(value: number | string): string {
    const num = typeof value === 'string' ? Number(value) : value;
    const abs = Math.abs(num);
    const maxFrac = abs >= 1 ? 2 : abs >= 0.01 ? 4 : 8;
    return num.toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxFrac,
    });
  }

  getMarketUrl(ticker: string): string {
    const tick = encodeURIComponent(ticker);
    return `https://www.whitenode.co/marketplace/${tick}`;
  }

  private fetch(): void {
    this.sub?.unsubscribe();
    this.loading = true;
    this.error = undefined;
    this.rows = [];

    // Fetch USD price first from mempool.space proxied endpoint
    this.sub = this.http
      .get<any>(`/api/v1/prices`)
      .pipe(
        map((resp) => {
          // mempool.space returns a flat object with USD, EUR, ...
          this.usdPerBtc = Number(resp?.USD || 0);
          return this.usdPerBtc;
        }),
        switchMap(() => this.whitenode.getAddressTickersBalance$(this.address)),
        catchError((err) => {
          this.error = 'Failed to load ticker balances';
          return of({
            address: this.address,
            tickers: [],
            total_tickers: 0,
          } as AddressTickersResponse);
        }),
        switchMap((resp) => {
          const tickers = resp.tickers?.map((t) => t.ticker) || [];
          if (!tickers.length) return of([] as Row[]);
          const calls = tickers.map((tick) =>
            this.whitenode.getTickerTrades$(tick, 21).pipe(
              catchError(() => of({ code: -1 } as TradesResponse)),
              map((tradesResp) => {
                const prices =
                  tradesResp.data?.trades?.map((tr) =>
                    Number(tr.pricePerTokenSatoshis)
                  ) || [];
                const avg = prices.length
                  ? prices.reduce((a, b) => a + b, 0) / prices.length
                  : 0;
                const balanceStr =
                  resp.tickers.find((x) => x.ticker === tick)?.balance || '0';
                const balanceNum = Number(balanceStr);
                const priceBtc = avg / 1e8;
                const valueBtc = balanceNum * priceBtc;
                const priceUsd = priceBtc * this.usdPerBtc;
                const valueUsd = valueBtc * this.usdPerBtc;
                return {
                  ticker: tick,
                  balance: balanceStr,
                  avgPriceSats: avg,
                  priceBtc,
                  valueBtc,
                  priceUsd,
                  valueUsd,
                } as Row;
              })
            )
          );
          return forkJoin(calls);
        })
      )
      .subscribe({
        next: (rows) => {
          this.rows = rows.sort((a, b) => b.valueBtc - a.valueBtc);
          this.loading = false;
        },
        error: () => {
          this.loading = false;
          this.error = 'Failed to load ticker trades';
        },
      });
  }
}
