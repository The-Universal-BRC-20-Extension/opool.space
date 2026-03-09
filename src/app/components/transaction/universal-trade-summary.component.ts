import {
  Component,
  Input,
  OnDestroy,
  OnInit,
  OnChanges,
  SimpleChanges,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { Transaction } from '@interfaces/electrs.interface';
import { getUniversalOp, UniversalOpInfo } from '@app/shared/universal.utils';
import { StateService } from '@app/services/state.service';

@Component({
    selector: 'app-universal-trade-summary',
    templateUrl: './universal-trade-summary.component.html',
    styleUrls: ['./universal-trade-summary.component.scss'],
    standalone: false
})
export class UniversalTradeSummaryComponent
  implements OnInit, OnDestroy, OnChanges
{
  @Input() tx?: Transaction;

  op?: UniversalOpInfo | null;
  btcUsd = 0;
  private priceSub?: Subscription;
  private conversionsSub?: Subscription;
  imgFailed = false;

  constructor(
    private http: HttpClient,
    private stateService: StateService
  ) {}

  ngOnInit(): void {
    this.op = this.tx ? getUniversalOp(this.tx as any) : null;
    
    this.conversionsSub = this.stateService.conversions$.subscribe((conversions) => {
      this.btcUsd = conversions?.USD || 0;
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['tx'] && this.tx) {
      this.op = getUniversalOp(this.tx as any);
    }
  }

  ngOnDestroy(): void {
    this.priceSub?.unsubscribe();
    this.conversionsSub?.unsubscribe();
  }

  get isTrade(): boolean {
    return !!this.op && this.op.kind === 'trade';
  }

  get ticker(): string {
    return this.op?.tick || '';
  }

  get tickerLower(): string {
    return (this.ticker || '').toLowerCase();
  }

  get logoUrl(): string {
    // PNG files named as name_tickerlowercase.png in repo root path /brc-20
    return `https://raw.githubusercontent.com/The-Universal-BRC-20-Extension/universal-logo/refs/heads/main/brc-20/${this.tickerLower}_logo.png`;
  }

  get vin0Address(): string | undefined {
    const vin = this.tx?.vin?.[0] as any;
    return (
      vin?.prevout?.scriptpubkey_address ||
      vin?.prevout?.scriptpubkey_address_confidential
    );
  }

  get outputAfterOpReturnAddress(): string | undefined {
    const vouts = this.tx?.vout || [];
    if (vouts.length > 2) {
      return vouts[2].scriptpubkey_address;
    }
    return undefined;
  }

  get tokenAmount(): string {
    return this.op?.amt != null ? (this.op.amt as bigint).toString() : '0';
  }

  get usdVolume(): number {
    const vouts = this.tx?.vout || [];
    const outputValue = vouts.length > 0 ? (vouts[0].value || 0) : 0;
    const usd = (Number(outputValue) / 1e8) * (this.btcUsd || 0);
    return usd;
  }

  private truncate(addr?: string): string {
    if (!addr) return '';
    if (addr.length <= 14) return addr;
    return `${addr.slice(0, 7)}…${addr.slice(-7)}`;
  }

  get buyerShort(): string {
    return this.truncate(this.vin0Address);
  }

  get sellerShort(): string {
    return this.truncate(this.outputAfterOpReturnAddress);
  }
}
