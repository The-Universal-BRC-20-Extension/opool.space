import { Injectable } from '@angular/core';
import { StateService } from '@app/services/state.service';
import { ElectrsApiService } from '@app/services/electrs-api.service';
import { WhiteNodeApiService } from '@app/services/whitenode-api.service';
import type { LaserEyesClient } from '@omnisat/lasereyes-core';

/**
 * Service pour gérer la connexion wallet via LaserEyes
 * Wrapper autour de LaserEyesClient pour intégration Angular
 */
@Injectable({ providedIn: 'root' })
export class LaserEyesService {
  private client: LaserEyesClient | null = null;
  private initialized = false;

  constructor(
    private stateService: StateService,
    private electrsApi: ElectrsApiService,
    private whiteNodeApi: WhiteNodeApiService
  ) {}

  /**
   * Initialise le client LaserEyes avec le réseau approprié
   */
  async initialize(): Promise<void> {
    if (this.initialized && this.client) {
      return;
    }

    try {
      // Import statique de LaserEyes
      const lasereyes = await import('@omnisat/lasereyes-core');
      const { LaserEyesClient, createStores, createConfig, MAINNET, TESTNET } = lasereyes;
      
      const stores = createStores();
      const network = this.getNetwork(MAINNET as any, TESTNET as any);
      
      const config = createConfig({
        network: network as any,
      });

      this.client = new LaserEyesClient(stores, config) as LaserEyesClient;
      // LaserEyesClient doesn't require explicit initialize() call
      this.initialized = true;
      
      console.log('[LaserEyes] Client initialized for network:', network);
    } catch (error) {
      console.error('[LaserEyes] Failed to initialize:', error);
      throw error;
    }
  }

  /**
   * Récupère le client LaserEyes initialisé
   * @throws Error si le client n'est pas initialisé
   */
  getClient(): LaserEyesClient {
    if (!this.client || !this.initialized) {
      throw new Error('LaserEyes client not initialized. Call initialize() first.');
    }
    return this.client as LaserEyesClient;
  }

  /**
   * Vérifie si le client est initialisé
   */
  isInitialized(): boolean {
    return this.initialized && this.client !== null;
  }

  /**
   * Vérifie si le wallet est connecté
   * Utilise le store LaserEyes pour vérifier la connexion
   * Documentation: https://www.lasereyes.build/docs/core-api-reference
   */
  isConnected(): boolean {
    if (!this.client) return false;
    try {
      // Utiliser le store LaserEyes pour vérifier la connexion
      const store = this.client.$store.get();
      return !!(store?.address && store?.connected);
    } catch {
      return false;
    }
  }

  /**
   * Récupère l'adresse du wallet connecté
   * Pour Xverse, utilise paymentAddress (Segwit/Nested-segwit) au lieu de address (Taproot)
   * car address est dédiée aux inscriptions, pas aux paiements
   * 
   * Utilise le store LaserEyes
   * Documentation: https://www.lasereyes.build/docs/core-api-reference
   */
  getAddress(): string | undefined {
    if (!this.client) return undefined;
    try {
      const store = this.client.$store.get();
      
      // Pour Xverse, utiliser paymentAddress (Segwit/Nested-segwit) au lieu de address (Taproot)
      // car address est dédiée aux inscriptions, pas aux transactions de paiement
      if (store?.provider === 'xverse' && store?.paymentAddress) {
        console.log('[LaserEyes] Using paymentAddress for Xverse (Segwit/Nested-segwit) instead of address (Taproot)');
        return store.paymentAddress;
      }
      
      // Pour les autres wallets ou si paymentAddress n'est pas disponible, utiliser address
      return store?.address;
    } catch {
      return undefined;
    }
  }

  /**
   * Récupère l'adresse de paiement (paymentAddress) si disponible
   * Pour Xverse, c'est l'adresse Segwit/Nested-segwit utilisée pour les paiements
   */
  getPaymentAddress(): string | undefined {
    if (!this.client) return undefined;
    try {
      const store = this.client.$store.get();
      return store?.paymentAddress;
    } catch {
      return undefined;
    }
  }

  /**
   * Récupère la clé publique du wallet connecté
   * Pour Xverse, utilise paymentPublicKey au lieu de publicKey
   * car elle correspond à paymentAddress (Segwit/Nested-segwit)
   * 
   * Utilise le store LaserEyes
   * Documentation: https://www.lasereyes.build/docs/core-api-reference
   */
  getPublicKey(): string | undefined {
    if (!this.client) return undefined;
    try {
      const store = this.client.$store.get();
      
      // Pour Xverse, utiliser paymentPublicKey qui correspond à paymentAddress
      if (store?.provider === 'xverse' && store?.paymentPublicKey) {
        console.log('[LaserEyes] Using paymentPublicKey for Xverse (corresponds to paymentAddress)');
        return store.paymentPublicKey;
      }
      
      // Pour les autres wallets ou si paymentPublicKey n'est pas disponible, utiliser publicKey
      return store?.publicKey;
    } catch {
      return undefined;
    }
  }

  /**
   * Récupère la clé publique de paiement du wallet connecté
   * Utilise le store LaserEyes
   * Documentation: https://www.lasereyes.build/docs/core-api-reference
   */
  getPaymentPublicKey(): string | undefined {
    if (!this.client) return undefined;
    try {
      const store = this.client.$store.get();
      return store?.paymentPublicKey;
    } catch {
      return undefined;
    }
  }

  /**
   * Récupère les UTXOs du wallet
   * 
   * Méthode principale: Utilise l'API whitenode.co qui retourne directement les UTXOs avec scriptPk.
   * C'est plus efficace et résout le problème Taproot car scriptPk est inclus directement.
   * 
   * Fallback: Utilise l'API backend locale (ElectrsApiService) si whitenode.co échoue.
   */
  async getUtxos(): Promise<any[]> {
    if (!this.client) {
      throw new Error('LaserEyes client not initialized');
    }
    
    const address = this.getAddress();
    if (!address) {
      throw new Error('No wallet address found. Please connect your wallet first.');
    }
    
    console.log('[LaserEyes] Fetching UTXOs for address:', address);
    
    // Méthode principale: Utiliser l'API whitenode.co
    // Avantage: scriptPk est inclus directement, pas besoin de requête supplémentaire
    try {
      const whiteNodeUtxos = await this.whiteNodeApi.getAddressUtxos(address);
      
      if (whiteNodeUtxos && whiteNodeUtxos.length > 0) {
        console.log('[LaserEyes] ✅ UTXOs retrieved from whitenode.co:', whiteNodeUtxos.length);
        
        // Convertir le format whitenode vers notre format interne
        const convertedUtxos = whiteNodeUtxos.map((utxo) => {
          // Vérifier que scriptPk est présent (critique pour Taproot)
          if (!utxo.scriptPk || utxo.scriptPk.length === 0) {
            console.warn('[LaserEyes] ⚠️  UTXO missing scriptPk:', utxo.txid, utxo.vout);
          }
          
          return {
            txid: utxo.txid,
            vout: utxo.vout,
            value: utxo.satoshi, // whitenode utilise "satoshi" au lieu de "value"
            address: utxo.address,
            scriptPubKey: utxo.scriptPk || '' // scriptPk est inclus directement!
          };
        });
        
        console.log('[LaserEyes] Converted UTXOs from whitenode:', convertedUtxos.length);
        
        // Valider que les UTXOs Taproot ont bien leur scriptPk
        const taprootUtxos = convertedUtxos.filter(utxo => 
          utxo.address.startsWith('bc1p') || utxo.address.startsWith('tb1p')
        );
        if (taprootUtxos.length > 0) {
          const taprootWithoutScriptPk = taprootUtxos.filter(utxo => !utxo.scriptPubKey);
          if (taprootWithoutScriptPk.length > 0) {
            console.error('[LaserEyes] ❌ Taproot UTXOs missing scriptPk:', taprootWithoutScriptPk);
            throw new Error(`Missing scriptPk for ${taprootWithoutScriptPk.length} Taproot UTXO(s). This is required for signing.`);
          }
          console.log('[LaserEyes] ✅ All Taproot UTXOs have scriptPk');
        }
        
        return convertedUtxos;
      } else {
        console.log('[LaserEyes] No UTXOs returned from whitenode.co (address may be empty)');
        return [];
      }
    } catch (whiteNodeError: any) {
      console.warn('[LaserEyes] ⚠️  whitenode.co API failed, falling back to local API:', whiteNodeError.message || whiteNodeError);
      
      // Fallback: Utiliser l'API backend locale (méthode précédente)
      try {
        const apiUtxos = await this.electrsApi.getAddressUtxos$(address).toPromise();
        
        if (!apiUtxos || apiUtxos.length === 0) {
          console.warn('[LaserEyes] No UTXOs returned from local API');
          return [];
        }
        
        console.log('[LaserEyes] UTXOs retrieved from local API (fallback):', apiUtxos.length);
        
        // Convertir le format API vers notre format et enrichir avec scriptPubKey
        // CRITIQUE: Pour Taproot, le scriptPubKey doit être exact (depuis la transaction)
        // car dériver depuis publicKey ne fonctionne pas
        const convertedUtxos = await Promise.all(
          apiUtxos.map(async (utxo: any) => {
            // Vérifier d'abord si scriptpubkey existe (même non typé dans l'interface)
            let scriptPubKey = (utxo as any).scriptpubkey || utxo.scriptpubkey || utxo.scriptPubKey || '';
            
            // Si scriptPubKey manquant, le récupérer depuis la transaction
            // C'est CRITIQUE pour Taproot car le scriptPubKey dérivé ne correspond pas
            if (!scriptPubKey && utxo.txid) {
              try {
                console.log('[LaserEyes] Fetching scriptPubKey from transaction:', utxo.txid, 'vout:', utxo.vout || utxo.index);
                const tx = await this.electrsApi.getTransaction$(utxo.txid).toPromise();
                if (tx && tx.vout) {
                  const voutIndex = utxo.vout || utxo.index || 0;
                  const vout = tx.vout[voutIndex];
                  if (vout && vout.scriptpubkey) {
                    scriptPubKey = vout.scriptpubkey;
                    console.log('[LaserEyes] Retrieved scriptPubKey from transaction:', {
                      txid: utxo.txid,
                      vout: voutIndex,
                      scriptPubKey: scriptPubKey.substring(0, 20) + '...'
                    });
                  }
                }
              } catch (error) {
                // Pour Taproot, échouer immédiatement si scriptPubKey manquant
                // car dériver depuis publicKey ne fonctionne pas
                if (address.startsWith('bc1p') || address.startsWith('tb1p')) {
                  throw new Error(`Cannot get scriptPubKey for Taproot UTXO ${utxo.txid}:${utxo.vout || utxo.index}. This is required for signing.`);
                }
                console.warn('[LaserEyes] Failed to get scriptPubKey from transaction:', utxo.txid, error);
                // Pour non-Taproot, continuer sans scriptPubKey (sera dérivé)
              }
            }
            
            return {
              txid: utxo.txid,
              vout: utxo.vout || utxo.index || 0,
              value: Number(utxo.value || 0),
              address: address,
              scriptPubKey: scriptPubKey
            };
          })
        );
        
        console.log('[LaserEyes] Converted UTXOs from local API:', convertedUtxos.length);
        return convertedUtxos;
      } catch (fallbackError: any) {
        console.error('[LaserEyes] ❌ Both whitenode.co and local API failed:', fallbackError);
        throw new Error(`Failed to get UTXOs: ${fallbackError.message || fallbackError}`);
      }
    }
  }

  /**
   * Connecte un wallet spécifique
   */
  async connectWallet(providerType: string): Promise<string> {
    if (!this.client) {
      throw new Error('LaserEyes client not initialized');
    }
    try {
      await this.client.connect(providerType as any);
      
      // Attendre que le store se mette à jour complètement
      // Pour Xverse, le store peut prendre un peu plus de temps pour remplir paymentAddress
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Pour Xverse, utiliser paymentAddress au lieu de address
      // car address est Taproot (inscriptions) et paymentAddress est Segwit/Nested-segwit (paiements)
      const store = this.client.$store.get();
      
      if (providerType === 'xverse' && store?.paymentAddress) {
        console.log('[LaserEyes] Xverse detected: using paymentAddress (Segwit/Nested-segwit) for payments');
        return store.paymentAddress;
      }
      
      // Pour les autres wallets, utiliser requestAccounts ou address du store
      const accounts = await this.client.requestAccounts();
      if (accounts && accounts.length > 0) {
        return accounts[0];
      }
      
      // Fallback: utiliser address du store
      if (store?.address) {
        return store.address;
      }
      
      throw new Error('Failed to get wallet address');
    } catch (error: any) {
      console.error('[LaserEyes] Failed to connect wallet:', error);
      throw new Error(`Failed to connect ${providerType}: ${error.message || error.toString()}`);
    }
  }

  /**
   * Signe un PSBT
   * LaserEyes gère tous les wallets de la même façon
   * 
   * Documentation: signPsbt retourne un objet avec signedPsbtHex
   * @see https://www.lasereyes.build/docs
   */
  async signPsbt(psbtHex: string): Promise<string> {
    if (!this.client) {
      throw new Error('LaserEyes client not initialized');
    }
    
    const store = this.client.$store.get();
    const provider = store?.provider;
    const isPhantom = provider === 'phantom';
    
    try {
      // Pour Phantom, vérifier si tapBip32Derivation est manquant pour les inputs Taproot
      if (isPhantom) {
        try {
          const bitcoin = await import('bitcoinjs-lib');
          const psbt = bitcoin.Psbt.fromHex(psbtHex);
          
          const taprootInputs = psbt.data.inputs.filter(input => !!input.tapInternalKey);
          const missingTapBip32Derivation = taprootInputs.filter(input => 
            !input.tapBip32Derivation || input.tapBip32Derivation.length === 0
          );
          
          if (taprootInputs.length > 0 && missingTapBip32Derivation.length > 0) {
            throw new Error('Phantom Wallet requires tapBip32Derivation for Taproot transactions, but this information is not available. This is a known compatibility issue between LaserEyes and Phantom for Taproot transactions. Please use another wallet (UniSat, Xverse, Leather, etc.) for Taproot transactions, or wait for a LaserEyes/Phantom update.');
          }
        } catch (checkError: any) {
          if (checkError.message && checkError.message.includes('Phantom Wallet requires')) {
            throw checkError;
          }
          // Ignorer les erreurs de décodage PSBT, continuer avec la signature
        }
      }
      
      // signPsbt(tx: string, finalize?: boolean, broadcast?: boolean)
      // Retourne: { signedPsbtHex: string, signedPsbtBase64: string, txId?: string } | undefined
      const result = await this.client.signPsbt(psbtHex, false, false);
      
      if (!result) {
        throw new Error('signPsbt returned undefined');
      }
      
      // Extraire signedPsbtHex depuis l'objet retourné
      if (result.signedPsbtHex) {
        console.log('[LaserEyes] ✅ PSBT signed successfully');
        return result.signedPsbtHex;
      }
      
      // Fallback: essayer signedPsbtBase64 et convertir si nécessaire
      if (result.signedPsbtBase64) {
        console.log('[LaserEyes] ✅ PSBT signed successfully (base64 format, converting to hex)');
        // Convertir base64 en hex si nécessaire
        const buffer = Buffer.from(result.signedPsbtBase64, 'base64');
        return buffer.toString('hex');
      }
      
      throw new Error('signPsbt returned empty result (no signedPsbtHex or signedPsbtBase64)');
    } catch (error: any) {
      // Si c'est déjà notre message d'erreur personnalisé pour Phantom, le relancer tel quel
      if (error.message && error.message.includes('Phantom Wallet requires')) {
        throw error;
      }
      
      // Améliorer le message d'erreur pour les problèmes courants
      if (error.message && error.message.includes('signTransaction')) {
        throw new Error(
          'LaserEyes signPsbt failed: Wallet compatibility issue. ' +
          'This may indicate an outdated LaserEyes version or wallet API changes. ' +
          'Please ensure you are using the latest version of @omnisat/lasereyes-core. ' +
          `Original error: ${error.message}`
        );
      }
      
      throw error;
    }
  }

  /**
   * Récupère la liste des wallets détectés (installés)
   * @returns Record avec les wallets disponibles (true = détecté, false/undefined = non détecté)
   */
  getDetectedWallets(): Record<string, boolean | undefined> {
    if (!this.client) {
      return {};
    }
    try {
      const store = this.client.$store.get();
      return store?.hasProvider || {};
    } catch {
      return {};
    }
  }

  /**
   * Vérifie si un wallet spécifique est détecté
   * @param walletId ID du wallet (ex: 'unisat', 'xverse', etc.)
   * @returns true si le wallet est détecté
   */
  isWalletDetected(walletId: string): boolean {
    const detectedWallets = this.getDetectedWallets();
    // Normaliser l'ID (magic-eden -> magic_eden pour la correspondance)
    const normalizedId = walletId.replace('-', '_');
    return detectedWallets[normalizedId] === true;
  }

  /**
   * Convertit le réseau StateService en réseau LaserEyes
   */
  private getNetwork(MAINNET: any, TESTNET: any): any {
    const network = this.stateService.network;
    
    // Mainnet (vide ou 'mainnet')
    if (!network || network === '' || network === 'mainnet') {
      return MAINNET;
    }
    
    // Testnet (testnet, testnet4, signet)
    if (network === 'testnet' || network === 'testnet4' || network === 'signet') {
      return TESTNET;
    }
    
    // Par défaut, utiliser mainnet
    console.warn('[LaserEyes] Unknown network:', network, ', defaulting to MAINNET');
    return MAINNET;
  }
}

