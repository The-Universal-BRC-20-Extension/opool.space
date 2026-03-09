import { Component, Input, OnChanges, OnInit } from '@angular/core';
import { TransactionStripped } from '@interfaces/node-api.interface';
import { getUniversalOp, UniversalOpInfo } from '@app/shared/universal.utils';
import { HttpClient } from '@angular/common/http';
import { ElectrsApiService } from '@app/services/electrs-api.service';

interface TokenStats {
  tick: string;
  mintedCount: number; // number of mint txs
  tradedTokens: bigint; // total token amount traded
  tradedSats: bigint; // total sats paid
  txCount: number; // all universal txs for this tick
}

interface TradeAgg {
  amountTokens: bigint;
  paidSats: bigint;
  txs: number;
}

@Component({
    selector: 'app-universal-block-stats',
    templateUrl: './universal-block-stats.component.html',
    styleUrls: ['./universal-block-stats.component.scss'],
    standalone: false
})
export class UniversalBlockStatsComponent implements OnChanges, OnInit {
  private _transactions: (TransactionStripped | any)[] = [];
  @Input() set transactions(value: (TransactionStripped | any)[] | undefined) {
    this._transactions = value || [];
    this.recompute();
  }
  get transactions(): (TransactionStripped | any)[] {
    return this._transactions;
  }

  // If provided, component will fetch full block txs independently (ignores pagination)
  @Input() blockHash?: string;

  totalMint = 0n;
  totalTradeTokens = 0n;
  totalTradeSats = 0n;
  tokens: TokenStats[] = [];
  // simple price store if available
  @Input() btcUsd?: number;

  toUsdSats(sats: any): number {
    const n = typeof sats === 'bigint' ? Number(sats) : Number(sats || 0);
    const price = this.btcUsd || 0;
    return (n / 1e8) * price;
  }

  tradesByTicker: { [tick: string]: TradeAgg } = {};
  allTrades: TradeAgg = { amountTokens: 0n, paidSats: 0n, txs: 0 };

  constructor(
    private http: HttpClient,
    private electrs: ElectrsApiService
  ) {}

  ngOnInit(): void {
    if (this.btcUsd == null) {
      try {
        this.http.get<any>('https://mempool.space/api/v1/prices').subscribe(
          (p) => (this.btcUsd = p?.USD || 0),
          () => (this.btcUsd = 0)
        );
      } catch {
        this.btcUsd = 0;
      }
    }

    // If blockHash provided, fetch all pages and build stats independently of the list pagination
    if (this.blockHash) {
      this.fetchAllBlockTxs(this.blockHash);
    }
  }

  ngOnChanges(): void {
    // If block hash changes, refetch everything
    if (this.blockHash) {
      this.fetchAllBlockTxs(this.blockHash);
    } else {
      // otherwise recompute from provided transactions
      this.recompute();
    }
  }

  private fetchAllBlockTxs(hash: string): void {
    const acc: any[] = [];
    let index = 0;
    const next = () => {
      this.electrs.getBlockTransactions$(hash, index).subscribe({
        next: (batch: any[]) => {
          if (Array.isArray(batch) && batch.length) {
            // filter to Universal only for memory efficiency
            const filtered = batch.filter((tx) => !!getUniversalOp(tx));
            acc.push(...filtered);
            index += batch.length;
            next();
          } else {
            this._transactions = acc;
            this.recompute();
          }
        },
        error: () => {
          this._transactions = acc;
          this.recompute();
        },
      });
    };
    next();
  }

  private recompute(): void {
    console.debug(
      '[UniversalStats] recompute for',
      this._transactions?.length,
      'txs'
    );
    const byTick: { [tick: string]: TokenStats } = {};
    const tradeByTick: { [tick: string]: TradeAgg } = {};
    this.totalMint = 0n;
    this.totalTradeTokens = 0n;
    this.totalTradeSats = 0n;
    this.allTrades = { amountTokens: 0n, paidSats: 0n, txs: 0 };

    for (const tx of this._transactions || []) {
      if (!tx || !Array.isArray((tx as any).vout)) {
        console.debug('[UniversalStats] skip tx without vout', {
          txid: (tx as any)?.txid,
        });
        continue;
      }
      const op = getUniversalOp(tx as any);
      if (!op) continue;
      const key = op.tick;
      if (!byTick[key]) {
        byTick[key] = {
          tick: key,
          mintedCount: 0,
          tradedTokens: 0n,
          tradedSats: 0n,
          txCount: 0,
        };
      }
      if (!tradeByTick[key]) {
        tradeByTick[key] = { amountTokens: 0n, paidSats: 0n, txs: 0 };
      }
      byTick[key].txCount++;
      console.debug('[UniversalStats] op', {
        txid: (tx as any).txid,
        kind: op.kind,
        tick: op.tick,
        amt: op.amt.toString(),
      });
      switch (op.kind) {
        case 'mint':
          byTick[key].mintedCount += 1;
          this.totalMint += 1n;
          break;
        case 'transfer':
          // ignore in new summary spec
          break;
        case 'trade':
          console.debug('[UniversalStats] trade agg', {
            txid: (tx as any).txid,
            amt: op.amt.toString(),
            paidSats: (op.paidSats || 0n).toString(),
            vout0: (tx as any).vout?.[0]?.value,
          });
          byTick[key].tradedTokens += op.amt;
          byTick[key].tradedSats += op.paidSats || 0n;
          this.totalTradeTokens += op.amt;
          this.totalTradeSats += op.paidSats || 0n;
          tradeByTick[key].amountTokens += op.amt;
          tradeByTick[key].paidSats += op.paidSats || 0n;
          tradeByTick[key].txs += 1;
          this.allTrades.amountTokens += op.amt;
          this.allTrades.paidSats += op.paidSats || 0n;
          this.allTrades.txs += 1;
          break;
      }
    }
    this.tokens = Object.values(byTick).sort((a, b) =>
      b.tradedSats > a.tradedSats ? 1 : -1
    );
    this.tradesByTicker = tradeByTick;
    console.debug('[UniversalStats] totals', {
      totalMint: this.totalMint.toString(),
      totalTradeTokens: this.totalTradeTokens.toString(),
      totalTradeSats: this.totalTradeSats.toString(),
      allTrades: {
        amountTokens: this.allTrades.amountTokens.toString(),
        paidSats: this.allTrades.paidSats.toString(),
        txs: this.allTrades.txs,
      },
      tokens: this.tokens.map((t) => ({
        tick: t.tick,
        mintedCount: t.mintedCount,
        tradedTokens: t.tradedTokens.toString(),
        tradedSats: t.tradedSats.toString(),
        txs: t.txCount,
      })),
    });
  }

  trackByTick = (_: number, item: any) => item?.tick;

  hasAnyMint(): boolean {
    return (this.tokens || []).some((t) => t.mintedCount > 0);
  }

  hasAnyTrade(): boolean {
    return (this.tokens || []).some((t) => !this.isZeroSats(t.tradedSats));
  }

  isZeroSats(sats: any): boolean {
    try {
      if (typeof sats === 'bigint') {
        return sats === 0n;
      }
      const n = Number(sats || 0);
      return !isFinite(n) ? false : n === 0;
    } catch {
      return false;
    }
  }
}
