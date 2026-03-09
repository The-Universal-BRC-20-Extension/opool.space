import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

/**
 * Service pour interagir avec l'API backend pour diffuser les transactions
 */
@Injectable({ providedIn: 'root' })
export class TransactionApiService {
  constructor(private http: HttpClient) {}

  /**
   * Diffuse une transaction Bitcoin sur le réseau
   * @param txHex Transaction en format hex
   * @returns Observable avec le TXID
   */
  broadcastTransaction(txHex: string): Observable<{ txid: string }> {
    console.log('[TransactionApi] Broadcasting transaction:', {
      endpoint: '/api/v1/tx/push',
      txHexLength: txHex.length,
      txHex: txHex
    });
    
    // L'API attend le hex directement comme string, pas comme objet JSON
    return this.http.post<string>('/api/v1/tx/push', txHex, {
      headers: { 'Content-Type': 'text/plain' },
      responseType: 'text' as 'json'
    }).pipe(
      map((response: string) => {
        // L'API retourne directement le TXID comme string
        console.log('[TransactionApi] Broadcast response:', response);
        return { txid: response.trim() };
      })
    );
  }
}

