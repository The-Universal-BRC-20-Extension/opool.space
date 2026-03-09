import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { OpReturnMessage, OpReturnMessagesResponse } from '@interfaces/op-return.interface';

@Injectable({ providedIn: 'root' })
export class OpReturnApiService {
  constructor(private http: HttpClient) {}

  /**
   * Get paginated list of OP_RETURN messages
   * @param limit Number of results (default: 20)
   * @param offset Pagination offset (default: 0)
   * @param sort Sort order: 'oldest' or 'newest' (default: 'newest')
   * @param search Search term (optional)
   * @param mimeType Filter by MIME type (optional)
   * @param protocol Filter by protocol (optional)
   */
  getMessages$(
    limit: number = 20,
    offset: number = 0,
    sort: 'oldest' | 'newest' = 'newest',
    search?: string,
    mimeType?: string,
    protocol?: string
  ): Observable<OpReturnMessagesResponse> {
    let params = new HttpParams()
      .set('limit', limit.toString())
      .set('offset', offset.toString())
      .set('sort', sort);

    if (search) {
      params = params.set('search', search);
    }
    if (mimeType) {
      params = params.set('mime_type', mimeType);
    }
    if (protocol) {
      params = params.set('protocol', protocol);
    }

    return this.http.get<OpReturnMessagesResponse>('/api/v1/op-return/messages', { params });
  }

  /**
   * Get a specific OP_RETURN message by number
   * @param opReturnNumber The OP_RETURN number
   */
  getMessageByNumber$(opReturnNumber: number): Observable<OpReturnMessage> {
    return this.http.get<OpReturnMessage>(`/api/v1/op-return/${opReturnNumber}`, {
      headers: { 'Cache-Control': 'no-cache' }
    }).pipe(
      catchError((error) => {
        throw error;
      })
    );
  }

  /**
   * Get OP_RETURN message by transaction ID
   * @param txid Transaction ID
   */
  getMessageByTxid$(txid: string): Observable<OpReturnMessage> {
    return this.http.get<OpReturnMessage>(`/api/v1/op-return/tx/${txid}`);
  }

  /**
   * Get preview URL for a message (image/data)
   * Returns the URL string, not the blob
   * @param opReturnNumber The OP_RETURN number
   */
  getMessagePreviewUrl(opReturnNumber: number): string {
    return `/api/v1/op-return/${opReturnNumber}/preview`;
  }

  /**
   * Get preview blob for a message (for direct blob handling)
   * @param opReturnNumber The OP_RETURN number
   */
  getMessagePreview$(opReturnNumber: number): Observable<Blob> {
    return this.http.get(`/api/v1/op-return/${opReturnNumber}/preview`, {
      responseType: 'blob'
    });
  }

  /**
   * Check if an OP_RETURN message exists by number
   * @param opReturnNumber The OP_RETURN number to check
   * @returns Observable<boolean> - true if exists, false if not
   */
  checkMessageExists$(opReturnNumber: number): Observable<boolean> {
    if (opReturnNumber < 1) {
      return of(false);
    }
    return this.http.get<OpReturnMessage>(`/api/v1/op-return/${opReturnNumber}`).pipe(
      map(() => true),
      catchError((error) => {
        if (error.status === 404) {
          return of(false);
        }
        return of(false);
      })
    );
  }
}














