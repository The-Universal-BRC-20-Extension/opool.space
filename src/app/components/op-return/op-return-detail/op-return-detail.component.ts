import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { switchMap, catchError, tap, shareReplay } from 'rxjs/operators';
import { OpReturnApiService } from '@app/services/op-return-api.service';
import { OpReturnMessage } from '@interfaces/op-return.interface';
import { RelativeUrlPipe } from '@app/shared/pipes/relative-url/relative-url.pipe';
import { StateService } from '@app/services/state.service';
import { detectBase64Image, Base64ImageInfo } from '@app/shared/utils/base64-image.utils';

@Component({
    selector: 'app-op-return-detail',
    templateUrl: './op-return-detail.component.html',
    styleUrls: ['./op-return-detail.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class OpReturnDetailComponent implements OnInit {
  message$: Observable<OpReturnMessage | null> = of(null);
  isLoading = true;
  error: string | null = null;
  hasPrevious$: Observable<boolean> = of(false);
  hasNext$: Observable<boolean> = of(true); // Default to true to allow navigation

  constructor(
    private route: ActivatedRoute,
    public router: Router,
    private opReturnApiService: OpReturnApiService,
    private cd: ChangeDetectorRef,
    public relativeUrlPipe: RelativeUrlPipe,
    public stateService: StateService
  ) {}

  ngOnInit(): void {
    this.message$ = this.route.params.pipe(
      switchMap((params) => {
        const id = params['id'];

        // Check if it's a txid (64 hex chars) or op_return_number
        if (/^[0-9a-fA-F]{64}$/.test(id)) {
          // It's a txid, try to get the op_return_number first
          return this.opReturnApiService.getMessageByTxid$(id).pipe(
            switchMap((message) => {
              // Redirect to the op-return-data route with op_return_number
              this.router.navigate([
                this.relativeUrlPipe.transform('/op-return-data/'),
                message.op_return_number
              ], { replaceUrl: true }).catch(() => {});
              return of(null);
            }),
            catchError(() => {
              // If txid doesn't contain an OP_RETURN, redirect to /tx/{txid}
              this.router.navigate([
                this.relativeUrlPipe.transform('/tx/'),
                id
              ], { replaceUrl: true }).catch(() => {});
              return of(null);
            })
          );
        } else {
          // It's an op_return_number
          const opReturnNumber = parseInt(id, 10);
          if (isNaN(opReturnNumber)) {
            this.error = 'Invalid OP_RETURN number';
            this.isLoading = false;
            this.cd.markForCheck();
            return of(null);
          }

          this.isLoading = true;
          this.error = null;
          this.cd.markForCheck();

          return this.opReturnApiService.getMessageByNumber$(opReturnNumber).pipe(
            tap((message) => {
              if (message) {
                this.isLoading = false;
                this.error = null;
                // Check if previous and next messages exist
                const currentNumber = Number(message.op_return_number);
                const previousNumber = currentNumber - 1;
                const nextNumber = currentNumber + 1;
                this.hasPrevious$ = this.opReturnApiService.checkMessageExists$(previousNumber).pipe(
                  shareReplay(1)
                );
                this.hasNext$ = this.opReturnApiService.checkMessageExists$(nextNumber).pipe(
                  shareReplay(1)
                );
                this.cd.markForCheck();
              }
            }),
            catchError((err) => {
              this.error = err?.message || 'Failed to load message';
              this.isLoading = false;
              this.cd.markForCheck();
              return of(null);
            })
          );
        }
      })
    );
  }

  getPreviewUrl(): string {
    // This will be called from template with async pipe
    return '';
  }

  getPreviewUrlForMessage(message: OpReturnMessage): string {
    return `/api/v1/op-return/${message.op_return_number}/preview`;
  }

  isImage(message: OpReturnMessage): boolean {
    return message.mime_type?.startsWith('image/') === true;
  }

  isText(message: OpReturnMessage): boolean {
    // Don't show as text if it's a base64 image
    if (this.isBase64Image(message)) {
      return false;
    }
    return message.is_human_readable && !this.isImage(message);
  }

  isBase64Image(message: OpReturnMessage): boolean {
    const info = this.getBase64ImageInfo(message);
    return info.isBase64Image;
  }

  getBase64ImageDataUrl(message: OpReturnMessage): string | null {
    const info = this.getBase64ImageInfo(message);
    return info.isBase64Image ? (info.dataUrl || null) : null;
  }

  isRunestone(message: OpReturnMessage): boolean {
    return message.protocol?.toLowerCase() === 'runestone';
  }

  getBase64ImageInfo(message: OpReturnMessage): Base64ImageInfo {
    if (message.decoded_text) {
      return detectBase64Image(message.decoded_text);
    }
    return { isBase64Image: false };
  }

  onImageError(_event: Event): void {
    // Silent fallback when image fails to load
  }

  navigateToTransaction(txid: string): void {
    this.router.navigate([this.relativeUrlPipe.transform('/tx/'), txid]);
  }

  copyToClipboard(text: string): void {
    navigator.clipboard.writeText(text);
  }

  copyOpReturnNumber(message: OpReturnMessage): void {
    this.copyToClipboard(message.op_return_number.toString());
  }

  getTimestampUnix(timestamp: string): number {
    return new Date(timestamp).getTime() / 1000;
  }

  navigateToPrevious(currentNumber: number): void {
    // Ensure currentNumber is a number, not a string
    const num = Number(currentNumber);
    const previousNumber = num - 1;
    if (previousNumber >= 1) {
      this.router.navigate([
        this.relativeUrlPipe.transform('/op-return-data/'),
        previousNumber
      ], { replaceUrl: false }).catch(() => {});
    }
  }

  navigateToNext(currentNumber: number): void {
    const num = Number(currentNumber);
    const nextNumber = num + 1;
    this.router.navigate([
      this.relativeUrlPipe.transform('/op-return-data/'),
      nextNumber
    ], { replaceUrl: false }).catch(() => {});
  }
}

