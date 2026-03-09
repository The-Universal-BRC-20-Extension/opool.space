import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { OpReturnMessage } from '@interfaces/op-return.interface';
import { RelativeUrlPipe } from '@app/shared/pipes/relative-url/relative-url.pipe';
import { StateService } from '@app/services/state.service';
import { detectBase64Image, Base64ImageInfo } from '@app/shared/utils/base64-image.utils';

@Component({
    selector: 'app-op-return-card',
    templateUrl: './op-return-card.component.html',
    styleUrls: ['./op-return-card.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class OpReturnCardComponent {
  @Input() message!: OpReturnMessage;

  constructor(
    private router: Router,
    private relativeUrlPipe: RelativeUrlPipe,
    public stateService: StateService
  ) {}

  getPreviewUrl(): string {
    return `/api/v1/op-return/${this.message.op_return_number}/preview`;
  }

  isImage(): boolean {
    return this.message.mime_type?.startsWith('image/') === true;
  }

  isText(): boolean {
    return this.message.is_human_readable && !this.isImage();
  }

  isBinary(): boolean {
    return !this.isImage() && !this.isText() && !this.getBase64ImageInfo().isBase64Image;
  }

  getBase64ImageInfo(): Base64ImageInfo {
    if (this.message.decoded_text) {
      return detectBase64Image(this.message.decoded_text);
    }
    return { isBase64Image: false };
  }

  getDisplayText(): string {
    if (this.message.decoded_text) {
      // Clean text: remove control chars and HTML tags
      let cleaned = this.message.decoded_text
        .replace(/[\x00-\x1F\x7F-\x9F]/g, '')
        .replace(/<[^>]*>/g, '')
        .trim();
      
      // Truncate to 150 chars to avoid overflow
      if (cleaned.length > 150) {
        cleaned = cleaned.substring(0, 150) + '...';
      }
      
      return cleaned || 'Binary data';
    }
    return '';
  }

  navigateToDetail(event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const basePath = this.relativeUrlPipe.transform('/op-return-data/');
    const cleanPath = basePath.endsWith('/') ? basePath.slice(0, -1) : basePath;
    this.router.navigate([cleanPath, this.message.op_return_number.toString()], {
      replaceUrl: false
    }).catch(() => {});
  }

  getProtocolBadge(): string {
    return this.message.protocol || this.message.mime_type || 'Data';
  }

  getTimestampUnix(timestamp: string): number {
    return new Date(timestamp).getTime() / 1000;
  }

  hideImageOnError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img) {
      img.style.display = 'none';
    }
  }
}

