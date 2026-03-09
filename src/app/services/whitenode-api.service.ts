import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { StateService } from '@app/services/state.service';

/**
 * Interface pour la réponse de l'API whitenode
 */
export interface WhiteNodeUtxo {
  txid: string;
  vout: number;
  satoshi: number;
  address: string;
  scriptPk: string; // Hex-encoded scriptPubKey (CRITIQUE pour Taproot)
}

// Format réel de l'API whitenode.co
export interface WhiteNodeUtxosResponse {
  // Format 1: {"code":0,"msg":"...","data":{"availableUtxos":[],"lockedUtxos":[]}}
  code?: number;
  msg?: string;
  data?: {
    availableUtxos?: WhiteNodeUtxo[];
    lockedUtxos?: WhiteNodeUtxo[];
  };
  // Format 2 (alternatif): {"success":true,"data":[...]}
  success?: boolean;
  error?: string;
}

/**
 * Service pour interagir avec l'API whitenode.co
 * Utilise l'endpoint /market/v1/brc20/utxos qui retourne les UTXOs avec scriptPk
 * Documentation: https://sdk.txspam.lol/api-docs/#/UTXO%20Management/post_market_v1_brc20_utxos
 */
@Injectable({ providedIn: 'root' })
export class WhiteNodeApiService {
  private readonly apiBaseUrl = 'https://api.whitenode.co';
  private readonly apiSecretToken: string;

  constructor(
    private httpClient: HttpClient,
    private stateService: StateService
  ) {
    // Récupérer API_SECRET_TOKEN depuis stateService.env
    // La variable sera injectée via generate-config.js depuis process.env.API_SECRET_TOKEN
    this.apiSecretToken = (this.stateService.env as any).API_SECRET_TOKEN || '';
    
    if (!this.apiSecretToken) {
      console.warn('[WhiteNodeApi] API_SECRET_TOKEN not found in environment. API calls may fail.');
    }
  }

  /**
   * Récupère les UTXOs pour une adresse spécifique
   * @param address Adresse Bitcoin
   * @returns Observable avec les UTXOs incluant scriptPk
   */
  getAddressUtxos$(address: string): Observable<WhiteNodeUtxosResponse> {
    const headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'X-Custom-Secret': this.apiSecretToken
    });

    const body = {
      address: address
    };

    return this.httpClient.post<WhiteNodeUtxosResponse>(
      `${this.apiBaseUrl}/market/v1/brc20/utxos`,
      body,
      { headers }
    );
  }

  /**
   * Récupère les UTXOs de manière asynchrone (pour compatibilité avec les promesses)
   * @param address Adresse Bitcoin
   * @returns Promise avec les UTXOs
   */
  async getAddressUtxos(address: string): Promise<WhiteNodeUtxo[]> {
    try {
      const response = await this.getAddressUtxos$(address).toPromise();
      
      if (!response) {
        throw new Error('Empty response from whitenode API');
      }
      
      // Gérer le format avec code/msg/data
      if (response.code !== undefined) {
        if (response.code !== 0) {
          throw new Error(response.msg || `API returned error code: ${response.code}`);
        }
        
        // Extraire les UTXOs depuis availableUtxos et lockedUtxos
        const availableUtxos = response.data?.availableUtxos || [];
        const lockedUtxos = response.data?.lockedUtxos || [];
        return [...availableUtxos, ...lockedUtxos];
      }
      
      // Gérer le format alternatif avec success/data
      if (response.success !== undefined) {
        if (!response.success) {
          throw new Error(response.error || 'Failed to get UTXOs from whitenode API');
        }
        return Array.isArray(response.data) ? response.data : [];
      }
      
      // Format inattendu
      throw new Error('Unexpected response format from whitenode API');
    } catch (error: any) {
      console.error('[WhiteNodeApi] Failed to get UTXOs:', error);
      throw error;
    }
  }
}

