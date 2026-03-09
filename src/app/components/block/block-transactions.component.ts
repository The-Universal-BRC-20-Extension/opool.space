import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output,
} from '@angular/core';
import { StateService } from '@app/services/state.service';
import { Transaction, Vout } from '@interfaces/electrs.interface';
import {
  Observable,
  Subscription,
  catchError,
  combineLatest,
  map,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { ElectrsApiService } from '@app/services/electrs-api.service';
import { PriceService, Price } from '@app/services/price.service';

@Component({
    selector: 'app-block-transactions',
    templateUrl: './block-transactions.component.html',
    styleUrl: './block-transactions.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class BlockTransactionsComponent implements OnInit {
  @Input() txCount: number;
  @Input() timestamp: number;
  @Input() blockHash: string;
  @Input() previousBlockHash: string;
  @Input() block$: Observable<any>;
  @Input() paginationMaxSize: number;
  @Output() blockReward = new EventEmitter<number>();

  itemsPerPage: number;
  page = 1;

  transactions$: Observable<Transaction[]>;
  isLoadingTransactions = true;
  transactionsError: any = null;
  transactionSubscription: Subscription;
  txsLoadingStatus$: Observable<number>;
  nextBlockTxListSubscription: Subscription;
  filteredCollectionSize: number = 0;
  btcUsd?: number;

  constructor(
    private stateService: StateService,
    private route: ActivatedRoute,
    private router: Router,
    private electrsApiService: ElectrsApiService,
    private priceService: PriceService
  ) {}

  ngOnInit(): void {
    this.itemsPerPage = this.stateService.env.ITEMS_PER_PAGE;

    // fetch BTC/USD price for this block timestamp
    try {
      this.priceService
        .getBlockPrice$(this.timestamp, true, 'USD')
        .subscribe((p: any) => {
          this.btcUsd = p?.USD || p?.usd || 0;
        });
    } catch {}
    this.transactions$ = combineLatest([
      this.block$,
      this.route.queryParams,
    ]).pipe(
      tap(([_, queryParams]) => {
        this.page = +queryParams['page'] || 1;
      }),
      switchMap(([block, _]) => {
        const pageSize = this.itemsPerPage;
        const required = this.page * pageSize + 1; // +1 to detect next page
        const acc: Transaction[] = [];

        // Fix: Handle blocks with 0 transactions by fetching coinbase
        if (block.txCount === 0) {
          return this.electrsApiService.getBlockTransactions$(block.id, 0).pipe(
            map((batch: Transaction[]) => {
              const coinbaseTx = (batch || []).find(tx => tx.vin[0].is_coinbase);
              if (coinbaseTx) {
                // Mark as coinbase for display
                (coinbaseTx as any).isCoinbase = true;
                this.filteredCollectionSize = 1;
                return [coinbaseTx];
              }
              return [];
            }),
            catchError(() => of([]))
          );
        }

        const fetchBatch = (index: number) =>
          this.electrsApiService.getBlockTransactions$(block.id, index).pipe(
            map((batch: Transaction[]) => {
              const filtered = (batch || []).filter((tx: Transaction) => {
                const v0 = tx?.vout?.[0];
                const v1 = tx?.vout?.[1];
                const target = '7b2270223a226272632d323022'; // hex for {"p":
                const d0 = this.getOpReturnDataHex(v0?.scriptpubkey);
                const d1 = this.getOpReturnDataHex(v1?.scriptpubkey);
                const isUniversal =
                  (v0?.scriptpubkey_type === 'op_return' &&
                    d0?.startsWith(target)) ||
                  (v1?.scriptpubkey_type === 'op_return' &&
                    d1?.startsWith(target));

                // Add custom property to mark Universal transactions
                if (isUniversal) {
                  (tx as any).isUniversal = true;
                }

                return isUniversal;
              });
              acc.push(...filtered);
              return batch || [];
            }),
            catchError((err) => {
              // Fix: Handle 404 errors gracefully for blocks with few transactions
              if (err.status === 404 && err.error && err.error.includes('start index out of range')) {
                console.log(`[BlockTransactions] 404 error for index ${index} - likely no more transactions in block`);
                return of([]); // Return empty array instead of error
              }
              this.transactionsError = err;
              return of([]);
            })
          );

        return new Observable<Transaction[]>((subscriber) => {
          let index = 0;
          const next = () => {
            // Fix: Prevent unnecessary API calls if we already have enough data
            if (acc.length >= required) {
              const hasMoreFiltered = acc.length >= required;
              this.filteredCollectionSize = Math.max(acc.length, hasMoreFiltered ? this.page * pageSize + 1 : acc.length);
              
              const start = Math.max(0, (this.page - 1) * pageSize);
              const end = Math.min(start + pageSize, acc.length);
              
              if (start >= acc.length) {
                subscriber.next([]);
              } else {
                subscriber.next(acc.slice(start, end));
              }
              subscriber.complete();
              return;
            }

            fetchBatch(index).subscribe({
              next: (batch) => {
                const hasMoreServer = Array.isArray(batch) && batch.length > 0;
                if (acc.length >= required || !hasMoreServer) {
                  const hasMoreFiltered = acc.length >= required;
                  // Fix: Ensure filteredCollectionSize is never less than the actual filtered count
                  this.filteredCollectionSize = Math.max(acc.length, hasMoreFiltered ? this.page * pageSize + 1 : acc.length);
                  
                  // Fix: Handle case where start index is out of range
                  const start = Math.max(0, (this.page - 1) * pageSize);
                  const end = Math.min(start + pageSize, acc.length);
                  
                  // Fix: If start is beyond available data, return empty array instead of error
                  if (start >= acc.length) {
                    subscriber.next([]);
                  } else {
                    subscriber.next(acc.slice(start, end));
                  }
                  subscriber.complete();
                } else {
                  index += pageSize;
                  next();
                }
              },
              error: (e) => {
                // Fix: Handle 404 errors as normal completion for blocks with few transactions
                if (e.status === 404 && e.error && e.error.includes('start index out of range')) {
                  console.log(`[BlockTransactions] 404 error - no more transactions available, completing with current data`);
                  const hasMoreFiltered = acc.length >= required;
                  this.filteredCollectionSize = Math.max(acc.length, hasMoreFiltered ? this.page * pageSize + 1 : acc.length);
                  
                  const start = Math.max(0, (this.page - 1) * pageSize);
                  const end = Math.min(start + pageSize, acc.length);
                  
                  if (start >= acc.length) {
                    subscriber.next([]);
                  } else {
                    subscriber.next(acc.slice(start, end));
                  }
                  subscriber.complete();
                } else {
                  this.transactionsError = e;
                  subscriber.next([]);
                  subscriber.complete();
                }
              },
            });
          };
          next();
        }).pipe(startWith(null as any));
      }),
      tap((transactions: Transaction[]) => {
        // The block API doesn't contain the block rewards on Liquid
        if (
          this.stateService.isLiquid() &&
          transactions &&
          transactions[0] &&
          transactions[0].vin[0].is_coinbase
        ) {
          const blockReward =
            transactions[0].vout.reduce(
              (acc: number, curr: Vout) => acc + curr.value,
              0
            ) / 100000000;
          this.blockReward.emit(blockReward);
        }
      })
    );

    this.txsLoadingStatus$ = this.route.paramMap.pipe(
      switchMap(() => this.stateService.loadingIndicators$),
      map((indicators) =>
        indicators['blocktxs-' + this.blockHash] !== undefined
          ? indicators['blocktxs-' + this.blockHash]
          : 0
      )
    );
  }

  pageChange(page: number, target: HTMLElement): void {
    target.scrollIntoView(); // works for chrome
    this.router.navigate([], {
      queryParams: { page: page },
      queryParamsHandling: 'merge',
    });
  }

  private getOpReturnDataHex(script?: string): string | undefined {
    if (!script || script.length < 2) {
      return undefined;
    }
    // Must start with OP_RETURN (0x6a)
    if (!script.startsWith('6a')) {
      return undefined;
    }
    // Parse push opcode after 0x6a
    const opcodeHex = script.substring(2, 4);
    if (opcodeHex.length < 2) {
      return undefined;
    }
    const opcode = parseInt(opcodeHex, 16);
    let offset = 4; // start after 6a + opcode
    let dataLength = 0;
    if (opcode >= 0x01 && opcode <= 0x4b) {
      dataLength = opcode;
    } else if (opcode === 0x4c) {
      // OP_PUSHDATA1
      const lenHex = script.substring(offset, offset + 2);
      if (lenHex.length < 2) return undefined;
      dataLength = parseInt(lenHex, 16);
      offset += 2;
    } else if (opcode === 0x4d) {
      // OP_PUSHDATA2 (little-endian)
      const lenHexLe = script.substring(offset, offset + 4);
      if (lenHexLe.length < 4) return undefined;
      // convert LE to number
      const b0 = parseInt(lenHexLe.substring(0, 2), 16);
      const b1 = parseInt(lenHexLe.substring(2, 4), 16);
      dataLength = b0 + (b1 << 8);
      offset += 4;
    } else if (opcode === 0x4e) {
      // OP_PUSHDATA4 (little-endian)
      const lenHexLe = script.substring(offset, offset + 8);
      if (lenHexLe.length < 8) return undefined;
      const b0 = parseInt(lenHexLe.substring(0, 2), 16);
      const b1 = parseInt(lenHexLe.substring(2, 4), 16);
      const b2 = parseInt(lenHexLe.substring(4, 6), 16);
      const b3 = parseInt(lenHexLe.substring(6, 8), 16);
      dataLength = b0 + (b1 << 8) + (b2 << 16) + (b3 << 24);
      offset += 8;
    } else {
      // Not a push opcode we support
      return undefined;
    }
    const dataHex = script.substring(offset, offset + dataLength * 2);
    if (dataHex.length < dataLength * 2) {
      return undefined;
    }
    return dataHex.toLowerCase();
  }
}
